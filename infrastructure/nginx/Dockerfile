FROM nginx:alpine

RUN apk add --no-cache openssl 

COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 443

ENTRYPOINT ["nginx", "-g", "daemon off;"]