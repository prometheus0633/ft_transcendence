FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY booking ./booking
RUN npm run build:booking

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8082

COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/booking ./booking

EXPOSE 8082
CMD ["npm", "run", "start:booking"]