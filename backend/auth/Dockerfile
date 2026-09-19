FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY auth ./auth
RUN npm run build:auth

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8081

COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/auth ./auth

EXPOSE 8081
CMD ["npm", "run", "start:auth"]