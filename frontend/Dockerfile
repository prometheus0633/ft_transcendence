# Builds the Vite SPA and serves its dist/ output on port 3000 (the port the
# root nginx gateway proxies "location /" to).
FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
# Same-origin API: requests hit the nginx gateway (/api/v1/...), which proxies
# to the auth and chat services, so no build-time API base URL is needed.
RUN mkdir -p public && npm run build

FROM nginx:1.27-alpine AS runner
COPY default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 3000
CMD ["nginx", "-g", "daemon off;"]
