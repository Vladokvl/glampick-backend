# ── Stage 1: Build stage ──
FROM node:22-alpine AS builder

RUN apk add --no-cache libc6-compat openssl

WORKDIR /usr/src/app

ENV NODE_ENV=development

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci --include=dev

COPY . .

RUN npx prisma generate
RUN npm run build
RUN npm prune --omit=dev

# ── Stage 2: Production runner stage ──
FROM node:22-alpine AS runner

RUN apk add --no-cache libc6-compat openssl curl

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=4000

RUN mkdir -p /usr/src/app/uploads && chown -R node:node /usr/src/app

COPY --chown=node:node --from=builder /usr/src/app/node_modules ./node_modules
COPY --chown=node:node --from=builder /usr/src/app/dist ./dist
COPY --chown=node:node --from=builder /usr/src/app/prisma ./prisma
COPY --chown=node:node --from=builder /usr/src/app/package*.json ./
COPY --chown=node:node --from=builder /usr/src/app/prisma*config* ./

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:4000/api/health || exit 1

CMD ["npm", "run", "start:prod"]
