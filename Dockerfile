# syntax=docker/dockerfile:1

ARG NODE_VERSION=24

###############################################################################
# deps: full dependency tree + generated Prisma client
###############################################################################
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
ENV CI=true
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# `postinstall` runs `prisma generate`, which only needs the schema.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

###############################################################################
# build: compile TypeScript (the generated Prisma client compiles into dist/)
###############################################################################
FROM deps AS build
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

###############################################################################
# prod-deps: runtime dependencies only. --legacy-peer-deps keeps npm from
# auto-installing @prisma/client's optional peers (the Prisma CLI and
# TypeScript, ~280 MB that the running service never uses).
###############################################################################
FROM node:${NODE_VERSION}-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --legacy-peer-deps --ignore-scripts --no-audit --no-fund

###############################################################################
# migrate: one-shot job that applies prisma/migrations.
# Contains only the Prisma CLI (pinned to the lockfile version) and dotenv,
# which prisma.config.ts imports; no application code.
###############################################################################
FROM node:${NODE_VERSION}-alpine AS migrate
WORKDIR /app
# The Prisma schema engine is a native binary linked against OpenSSL.
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    node -e ' \
      const pkg = require("./package.json"); \
      const lock = require("./package-lock.json").packages; \
      const pin = (name) => lock["node_modules/" + name].version; \
      require("fs").writeFileSync("package.json", JSON.stringify({ \
        name: pkg.name + "-migrate", private: true, type: "module", \
        dependencies: { prisma: pin("prisma"), dotenv: pin("dotenv") }, \
        allowScripts: pkg.allowScripts, \
      }, null, 2)); \
    ' \
    && rm package-lock.json \
    && npm install --no-audit --no-fund
COPY prisma.config.ts ./
COPY prisma ./prisma
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

###############################################################################
# runtime: compiled app + production node_modules only, runs as non-root
###############################################################################
FROM node:${NODE_VERSION}-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
