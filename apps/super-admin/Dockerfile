FROM node:20-alpine AS deps

WORKDIR /workspace
COPY package.json package-lock.json turbo.json ./
COPY packages/config/package.json packages/config/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY apps/backend/package.json apps/backend/package.json
COPY apps/client-pwa/package.json apps/client-pwa/package.json
COPY apps/driver-pwa/package.json apps/driver-pwa/package.json
COPY apps/frontend/package.json apps/frontend/package.json
COPY apps/super-admin/package.json apps/super-admin/package.json

RUN npm ci

FROM deps AS build
WORKDIR /workspace
ARG VITE_API_URL=
ARG VITE_SOCKET_URL=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}
COPY packages ./packages
COPY apps ./apps
RUN npm run build --workspace=@taxi/shared
RUN npm run build --workspace=@taxi/super-admin

FROM nginx:1.27-alpine AS production
COPY apps/super-admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/super-admin/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
