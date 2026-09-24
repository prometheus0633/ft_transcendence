FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package*.json ./
RUN npm install

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8081

COPY package*.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist

USER node
EXPOSE 8081
CMD ["npm", "run", "start"]
