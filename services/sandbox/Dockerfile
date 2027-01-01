FROM python:3.11-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential pkg-config libcairo2-dev libpango1.0-dev ffmpeg fontconfig curl \
      texlive-latex-base texlive-latex-extra texlive-xetex texlive-fonts-recommended dvisvgm cm-super \
  && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir manim==0.20.1
RUN mkdir -p /usr/share/fonts/vazirmatn && for w in Regular Bold; do \
      curl -fsSL -o /usr/share/fonts/vazirmatn/Vazirmatn-$w.ttf \
      https://cdn.jsdelivr.net/npm/vazirmatn@33.0.3/fonts/ttf/Vazirmatn-$w.ttf; done
# "Farsi Digits" build: numbers in videos are drawn with Persian digits
COPY apps/mobile/assets/fonts/Vazirmatn-FD-Regular.ttf apps/mobile/assets/fonts/Vazirmatn-FD-Bold.ttf /usr/share/fonts/vazirmatn/
RUN fc-cache -f
COPY python/scene3d /opt/lib/scene3d
COPY python/persian_manim.py /opt/lib/persian_manim.py
COPY services/sandbox/run_job.py /opt/run_job.py
ENV PYTHONPATH=/opt/lib HOME=/tmp XDG_CACHE_HOME=/tmp/.cache PYTHONDONTWRITEBYTECODE=1
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT ["python", "/opt/run_job.py"]
