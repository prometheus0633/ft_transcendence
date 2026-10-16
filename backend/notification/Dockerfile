FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY notification ./notification
RUN npm run build:notification

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8084

COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/notification ./notification

EXPOSE 8084
CMD ["npm", "run", "start:notification"]