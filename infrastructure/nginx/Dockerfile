FROM nginx:bookworm

RUN apt-get update && apt-get install -y openssl

COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 4430

ENTRYPOINT ["nginx", "-g", "daemon off;"]