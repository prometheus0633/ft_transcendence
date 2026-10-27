FROM nginx:bookworm

RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Generate a self-signed TLS certificate for local HTTPS testing.
# The nginx.conf expects cert.pem/key.pem under /etc/nginx/ssl. For a real
# deployment these would be provided by a trusted CA / mounted secret instead.
RUN mkdir -p /etc/nginx/ssl && \
    openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
        -keyout /etc/nginx/ssl/key.pem \
        -out /etc/nginx/ssl/cert.pem \
        -subj "/C=FR/ST=Local/L=Local/O=ft_transcendence/CN=localhost"

COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 4430

ENTRYPOINT ["nginx", "-g", "daemon off;"]
