FROM node:20-alpine AS deps

WORKDIR /workspace

COPY package.json package-lock.json turbo.json ./
COPY packages/config/package.json packages/config/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json

RUN npm ci

FROM deps AS build

WORKDIR /workspace

ARG VITE_API_URL=
ARG VITE_SOCKET_URL=
ARG VITE_GOOGLE_MAPS_KEY=
ARG VITE_STRIPE_PUBLISHABLE_KEY=

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}
ENV VITE_GOOGLE_MAPS_KEY=${VITE_GOOGLE_MAPS_KEY}
ENV VITE_STRIPE_PUBLISHABLE_KEY=${VITE_STRIPE_PUBLISHABLE_KEY}

COPY packages ./packages
COPY apps ./apps

RUN npm run build --workspace=@taxi/shared
RUN npm run build --workspace=@taxi/frontend

FROM nginx:1.27-alpine AS production

COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/frontend/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
