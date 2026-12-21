# Atom Certs — production image (multi-stage, standalone Next.js output)
# Build:  docker build -t atom-certs .
# Run:    docker run -p 3000:3000 --env-file .env atom-certs
# See DEPLOY.md for the full guide.

# ---- deps ----
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- build ----
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# DATABASE_URL is only needed at runtime; a placeholder keeps the build hermetic.
ENV DATABASE_URL=postgresql://build:placeholder@localhost:5432/build?sslmode=disable
ENV DIRECT_DATABASE_URL=postgresql://build:placeholder@localhost:5432/build?sslmode=disable
ENV SESSION_SECRET=build-placeholder-secret-not-used-at-runtime
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- runtime ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# non-root user
RUN groupadd -r nodejs && useradd -r -g nodejs nextjs

# standalone server + static assets + public files
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public

# prisma migrations + seed for one-off `docker run ... npx prisma migrate deploy`
COPY --from=build --chown=nextjs:nodejs /app/prisma ./prisma

USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
