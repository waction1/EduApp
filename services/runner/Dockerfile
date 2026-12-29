FROM python:3.11-slim-bookworm
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker
WORKDIR /srv
COPY services/runner/runner.py services/runner/seccomp.json ./
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
CMD ["python", "runner.py"]
