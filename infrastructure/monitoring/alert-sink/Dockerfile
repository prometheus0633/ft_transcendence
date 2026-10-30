FROM python:3.12-alpine

WORKDIR /app
COPY app.py /app/app.py

# Unprivileged user; the sink only needs to read its script and bind 8080.
USER 65534:65534

EXPOSE 8080
ENTRYPOINT ["python", "-u", "/app/app.py"]
CMD ["8080"]
