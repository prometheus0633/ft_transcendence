FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY chat ./chat
RUN npm run build:chat

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8083

COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/chat ./chat

EXPOSE 8083
CMD ["npm", "run", "start:chat"]