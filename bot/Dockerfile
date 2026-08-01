# Roadmap V2 A7 — baseline Dockerfile (a working build + run image only;
# health checks and restart-policy tuning are C9's own explicitly scoped
# follow-up, not attempted here). node:20-slim (Debian), same reasoning
# as api/Dockerfile.

# ---- deps: install + build --------------------------------------
FROM node:20-slim AS deps
WORKDIR /app
# Card/charter rasterization (puppeteer) uses the system Chromium
# installed in the runtime stage below, not puppeteer's own bundled
# download — skipped here too so this stage's `npm ci` never depends on
# a network fetch to Google's chrome-for-testing storage succeeding (the
# exact flaky download A6's CI pipeline already worked around the same
# way, for the same reason).
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package*.json ./
RUN npm ci
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build

# ---- runtime -----------------------------------------------------
FROM node:20-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Chromium via apt, not puppeteer's own bundled download — the standard,
# more reliable pattern for headless Chrome in a container (avoids the
# same flaky chrome-for-testing download this repo's CI already hit) and
# guarantees the OS-level libraries headless Chromium actually needs
# (nss, atk, fonts, …) are present, since the `chromium` Debian package
# pulls those in as real dependencies rather than this Dockerfile having
# to enumerate them by hand.
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# `--create-home` (not the bare `--system` user api/Dockerfile uses) —
# confirmed with a real container run this genuinely matters here:
# without a writable $HOME, headless Chromium fails with "Failed to
# create headless user data directory container" (it needs somewhere to
# put its own profile dir), which in turn was the actual root cause
# behind a separate-looking crashpad/socket error puppeteer.launch()
# was surfacing — both symptoms of the same missing-writable-HOME issue,
# not two different problems needing two different fixes.
RUN groupadd --system rally && useradd --system --create-home --gid rally rally

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/dist ./dist
COPY package*.json ./

RUN chown -R rally:rally /app
USER rally
ENV HOME=/home/rally

# No HTTP server of its own (long-polling Telegram bot) — nothing to
# HEALTHCHECK against yet; a real health/liveness signal for this
# service is exactly C9's own scoped follow-up work, not duplicated here.
CMD ["node", "dist/index.js"]
