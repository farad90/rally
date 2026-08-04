# Roadmap V2 A7 — baseline Dockerfile (a working build + run image only;
# health checks and restart-policy tuning are C9's own explicitly scoped
# follow-up, not attempted here). node:20-slim (Debian), same reasoning
# as api/Dockerfile.
# Roadmap V2 C9 — that follow-up: a real HEALTHCHECK against the internal
# health-server.ts (health-server.ts's own header comment explains what
# it actually checks) and `tini` as PID 1.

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
#
# `tini` is also installed here (Debian packages it) rather than relying
# on the caller passing `docker run --init` / compose's `init: true` —
# this process genuinely needs a real init at PID 1 regardless of how
# it's launched: Puppeteer spawns a real Chromium child process (not a
# library call), and plain Node as PID 1 neither reaps that child if it
# becomes a zombie nor correctly forwards SIGTERM to it, both standard,
# well-documented gaps for any containerized Node process with real
# subprocesses.
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    ca-certificates \
    tini \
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

# A real `npm ci --omit=dev` here rather than copying the deps stage's
# full node_modules (incl. jest/eslint/typescript/tsx/ts-jest) — see
# api/Dockerfile's own doc comment for the full story: reusing the full
# tree was slow enough on Liara's build infra to hit their build timeout.
# Every one of bot/'s real runtime dependencies was already correctly
# categorized under "dependencies" in package.json (confirmed by reading
# it, not assumed), so this needed no package.json change, unlike api's.
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=deps /app/dist ./dist

# No chown here at all (unlike a naive `chown -R rally:rally /app`,
# which api/Dockerfile's own doc comment explains was slow enough on
# Liara's build infra to blow their build timeout by itself) — bot/ has
# no writable-directory need inside /app the way api/'s uploads/ fallback
# does; Puppeteer's own writable need is $HOME (Chromium's profile dir),
# already correctly owned by `useradd --create-home` above. Everything
# under /app only needs to be readable, which Docker's default file
# modes already are for any user.
USER rally
ENV HOME=/home/rally

# Internal-only (not part of the Telegram/Mini-App-facing surface at
# all) — see health-server.ts and bot/src/config.ts's `healthPort`.
EXPOSE 3100

# Node's own `http` module again, same reasoning as api/Dockerfile's
# HEALTHCHECK (no curl/wget on node:20-slim by default).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3100/health', (res) => process.exit(res.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

ENTRYPOINT ["tini", "--"]
CMD ["node", "dist/index.js"]
