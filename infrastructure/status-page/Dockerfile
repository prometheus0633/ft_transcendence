FROM python:3.12-alpine

WORKDIR /app
COPY targets.json /app/targets.json
COPY app.py /app/app.py

# Standard library only: no pip install, no extra packages. Runs unprivileged;
# the container serves on 8080 and writes nothing to disk.
USER 65534:65534

EXPOSE 8080
ENTRYPOINT ["python", "-u", "/app/app.py"]
