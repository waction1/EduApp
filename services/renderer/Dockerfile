FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 \
      libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 libpango-1.0-0 libcairo2 libcups2 \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY package.json package-lock.json ./
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY services/renderer/package.json services/renderer/
RUN npm ci --workspace @danesh/renderer --workspace @danesh/shared
COPY packages/shared packages/shared
COPY services/renderer services/renderer
ADD --chmod=644 https://github.com/rastikerdar/vazirmatn/raw/master/fonts/ttf/Vazirmatn-Regular.ttf services/renderer/public/Vazirmatn-Regular.ttf
ADD --chmod=644 https://github.com/rastikerdar/vazirmatn/raw/master/fonts/ttf/Vazirmatn-Bold.ttf services/renderer/public/Vazirmatn-Bold.ttf
WORKDIR /srv/services/renderer
# download the headless browser and pre-build the composition so the runtime needs no network or writes
RUN node -e "import('@remotion/renderer').then(r => r.ensureBrowser())" \
  && node -e "import('@remotion/bundler').then(b => b.bundle({entryPoint: process.cwd() + '/src/index.tsx', publicDir: process.cwd() + '/public', outDir: '/srv/bundle'}))"
ENV BUNDLE_DIR=/srv/bundle NODE_ENV=production
USER node
CMD ["node", "server.mjs"]
