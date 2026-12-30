FROM mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5 AS desktop
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    xdotool x11-utils x11-xserver-utils xauth openbox python3-gi python3-pyatspi dbus-x11 at-spi2-core \
    gstreamer1.0-tools gstreamer1.0-x gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
    gstreamer1.0-plugins-ugly gir1.2-gstreamer-1.0 ffmpeg fonts-dejavu-core adwaita-icon-theme \
    && rm -r /var/lib/apt/lists/*
RUN dpkg-query -W > /usr/share/demogen-packages.tsv
ENV LANG=C.UTF-8 TZ=UTC GDK_BACKEND=x11 GTK_USE_PORTAL=0 XCURSOR_THEME=Adwaita XCURSOR_SIZE=24
FROM desktop AS runtime
WORKDIR /app
COPY apps/capture-runtime/dist/ ./
COPY containers/*.py containers/*.sh ./
LABEL org.opencontainers.image.version=0.1.7
LABEL org.opencontainers.image.demogen.narration=1
ENTRYPOINT ["/bin/bash","/app/start.sh"]
