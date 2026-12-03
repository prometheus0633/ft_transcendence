FROM python:3.12-alpine

WORKDIR /app
COPY targets.json /app/targets.json
COPY app.py /app/app.py

USER 65534:65534

EXPOSE 8080
ENTRYPOINT ["python", "-u", "/app/app.py"]
