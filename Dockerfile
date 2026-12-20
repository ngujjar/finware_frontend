# Runtime secrets (AUTH_*, FINTECH_API_BASE_URL) are env, not build args.
FROM node:22.14.0-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.3.4 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:22.14.0-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
RUN addgroup -S finfront && adduser -S finfront -G finfront
COPY --from=build /app/public ./public
COPY --from=build --chown=finfront:finfront /app/.next/standalone ./
COPY --from=build --chown=finfront:finfront /app/.next/static ./.next/static
USER finfront
EXPOSE 3000
CMD ["node", "server.js"]
