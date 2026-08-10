# Roadmap V2 A7 — multi-stage build. node:20-slim (Debian), not
# node:20-alpine: Prisma's native query engine has a well-documented
# history of OpenSSL/musl-libc compatibility issues on Alpine that
# Debian-based images don't hit — not worth the smaller base image for
# a dependency this load-bearing.

# ---- deps: full install (incl. devDependencies) + build -------------
FROM node:20-slim AS deps
WORKDIR /app
# node:20-slim has no OpenSSL preinstalled — confirmed by a real build:
# without this, `prisma generate` below logs "Prisma failed to detect
# the libssl/openssl version to use... Defaulting to openssl-1.1.x" and
# silently guesses, which can generate the wrong query-engine binary for
# whatever OpenSSL actually ends up on the runtime image. Installing it
# explicitly here (and again in the runtime stage, since these are
# separate base-image layers) removes the guess entirely.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npx prisma generate
RUN npm run build

# ---- runtime -----------------------------------------------------
# A real, previously-undiscovered problem found live on Liara: reusing the
# deps stage's FULL node_modules (968 packages incl. every devDependency —
# jest, eslint, typescript, ts-node, the Nest CLI, etc.) meant copying a
# genuinely huge tree into this stage, which was slow enough on Liara's
# build infra to blow their ~20-minute build timeout outright (confirmed
# via a real attached `liara deploy` run that showed the build hanging
# exactly at that COPY step, plus Liara's own build history showing every
# prior deploy failing the same way). Fixed with a real `npm ci --omit=dev`
# here instead — genuinely smaller, not just cached differently. `prisma`
# (needed for this container's own `prisma migrate deploy` startup step,
# below) was moved from devDependencies to a real dependency in
# package.json specifically so it survives an --omit=dev install — it
# reflects reality more accurately anyway, since it's a real runtime need,
# not just a dev-time one.
FROM node:20-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Same OpenSSL install as the deps stage, and for the same reason — the
# generated Prisma query engine binary needs a matching OpenSSL actually
# present at runtime, not just at generate-time.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

# A non-root user, per standard container-hardening practice — nothing
# in this app needs root, and running as root inside a container is a
# real, avoidable privilege-escalation surface if the process is ever
# compromised.
RUN groupadd --system rally && useradd --system --gid rally rally

COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=deps /app/dist ./dist
COPY --from=deps /app/prisma ./prisma
COPY --from=deps /app/prisma.config.ts ./
# A real bug chased through THREE attempts on Liara (2026-08-10), folded
# into one comment rather than left as separate superseded layers.
# `prisma generate` (deps stage) writes generated, schema-specific client
# code to node_modules/.prisma/client (the real bulk — query-engine WASM,
# full generated types, several MB) — node_modules/@prisma/client is just
# the published npm package's static shim files (default.js etc., each
# just `require('.prisma/client/default')`, resolved via Node's normal
# upward node_modules lookup). Both must exist together at runtime.
# Attempt 1 (this line used to be the original, already-correct
# `COPY --from=deps .../node_modules/.prisma ./node_modules/.prisma`):
# still crash-looped on boot with "Cannot find module
# '.prisma/client/default'" — root-caused NOT to this copy being wrong,
# but to genuinely stale `liara logs` output being misread as current
# (its "18 migrations found, applying migration 1 of 18..." was this
# app's very first-ever deploy history, not the live release) — chasing
# that misdiagnosis wasted attempt 2 rewriting this to a mistaken
# Prisma-7-changed-its-output-location theory, which replaced this line
# with a plain `RUN npx prisma generate` in this stage. THAT verified
# clean in a real local `docker build`/`docker run` against this
# session's own Postgres/Redis, but failed live on Liara's own build
# infra with "Build timed out. It took about 20 minutes" at that exact
# step (its generator engine very likely re-fetching a query-engine
# artifact over the network there — something the deps stage's own
# `prisma generate` a few steps earlier in the SAME build already paid
# for once). Real, final fix: copy BOTH directories from the deps stage
# — self-contained, no second network-dependent generate, and (unlike
# either single-directory attempt above) actually complete.
COPY --from=deps /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=deps /app/node_modules/@prisma/client ./node_modules/@prisma/client

# A second real build-timeout bottleneck found live on Liara, right after
# the node_modules-copy one above was fixed: `chown -R rally:rally /app`
# recursively walks the ENTIRE tree (467MB, tens of thousands of files
# across node_modules/dist/prisma) — confirmed via a real attached
# `liara deploy` run that showed the build reaching this exact step and
# then still hanging past the 20-minute timeout, one step further than
# before but not fixed. `rally` only ever needs WRITE access to `uploads/`
# (the local-disk media fallback, empty at build time) — everything else
# only needs to be readable, which Docker's default COPY/RUN file modes
# already are for any user, no chown needed. Scoping the chown to just
# `uploads` turns an O(entire tree) operation into an O(1) one.
RUN mkdir -p uploads && chown rally:rally uploads
USER rally

EXPOSE 3000

# No curl/wget in node:20-slim by default — Node's own http module avoids
# adding a package just for this. Polls A5's readiness endpoint (real DB/
# Redis checks), not the bare liveness one, since "the process answered"
# isn't the same as "this instance should actually receive traffic."
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health/ready',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

# `prisma migrate deploy` is safe to run from every replica on every
# start — Prisma's own documented guarantee, not an assumption made
# here — so this stays a single self-contained CMD rather than a
# separate migration job/init-container this app's current scale
# doesn't need yet.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
