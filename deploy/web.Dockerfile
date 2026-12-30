FROM node:22-bookworm-slim AS build
WORKDIR /srv
COPY package.json package-lock.json ./
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY services/renderer/package.json services/renderer/
RUN npm ci --workspace @danesh/mobile --workspace @danesh/shared
COPY apps/mobile apps/mobile
COPY packages/shared packages/shared
RUN CI=1 npm run build:web --workspace @danesh/mobile

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /srv/apps/mobile/dist /usr/share/nginx/html
