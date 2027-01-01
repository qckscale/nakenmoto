# NakenMoto web, for the test environment. Production runs on Vercel (docs/ENVIRONMENTS.md).
#
# The build context is the repository root, because apps/web is one of several npm workspaces.
# NEXT_PUBLIC_* values are written into the code at build time: change one and rebuild.
# Secrets are read at runtime and must never be build arguments.

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# --- dependencies -----------------------------------------------------------
# Only the manifests are copied so this layer is cached until a dependency changes.
# `npm ci` validates the lockfile against every workspace listed in the root
# package.json ("apps/*", "scripts"), so all three manifests must be present even
# though --workspace=apps/web narrows what actually gets installed.
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
COPY apps/studio/package.json ./apps/studio/
COPY scripts/package.json ./scripts/
RUN npm ci --workspace=apps/web --include-workspace-root

# --- build ------------------------------------------------------------------
FROM base AS builder

# Inlined into the bundles by `next build`; see the note at the top of this file.
ARG NEXT_PUBLIC_SANITY_PROJECT_ID
ARG NEXT_PUBLIC_SANITY_DATASET=production
ARG NEXT_PUBLIC_SANITY_API_VERSION
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_GA_ID
ENV NEXT_PUBLIC_SANITY_PROJECT_ID=$NEXT_PUBLIC_SANITY_PROJECT_ID \
    NEXT_PUBLIC_SANITY_DATASET=$NEXT_PUBLIC_SANITY_DATASET \
    NEXT_PUBLIC_SANITY_API_VERSION=$NEXT_PUBLIC_SANITY_API_VERSION \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_OUTPUT=standalone \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID

# npm decides per package whether a dependency is hoisted to /app/node_modules or nested
# under /app/apps/web/node_modules, so the whole installed tree is carried over rather than
# named directories. The source copy that follows cannot clobber it: node_modules is in
# .dockerignore and therefore never part of the context.
COPY --from=deps /app ./
COPY . .
RUN npm run build --workspace=apps/web

# --- runtime ----------------------------------------------------------------
FROM node:22-alpine AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app

RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs

# `output: "standalone"` emits server.js plus only the node_modules it needs. With
# outputFileTracingRoot set to the repo root the tree keeps its monorepo shape, so the
# entrypoint is apps/web/server.js and everything below is laid out relative to /app.
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
# Neither of these is traced, so both are copied by hand.
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node", "server.js"]
