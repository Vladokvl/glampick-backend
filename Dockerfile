# ── Stage 1: Build stage ──
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

# Install build dependencies
COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci

# Generate Prisma Client
RUN npx prisma generate

# Copy source and build
COPY . .
RUN npm run build

# Remove development dependencies
RUN npm prune --omit=dev

# ── Stage 2: Production runner stage ──
FROM node:22-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=4000

# Create uploads directory and set permissions
RUN mkdir -p /usr/src/app/uploads && chown -R node:node /usr/src/app

# Copy built application and production dependencies from builder
COPY --chown=node:node --from=builder /usr/src/app/node_modules ./node_modules
COPY --chown=node:node --from=builder /usr/src/app/dist ./dist
COPY --chown=node:node --from=builder /usr/src/app/prisma ./prisma
COPY --chown=node:node --from=builder /usr/src/app/package*.json ./

USER node

EXPOSE 4000

CMD ["node", "dist/main.js"]
