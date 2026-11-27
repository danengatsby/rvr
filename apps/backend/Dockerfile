FROM node:20-alpine AS deps

WORKDIR /workspace

COPY package.json package-lock.json turbo.json ./
COPY packages/config/package.json packages/config/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/config packages/config
COPY packages/shared packages/shared
COPY apps/backend/package.json apps/backend/package.json
COPY apps/backend/tsconfig.json apps/backend/tsconfig.json
COPY apps/backend/src apps/backend/src
COPY apps/frontend/package.json apps/frontend/package.json
COPY apps/backend/prisma apps/backend/prisma

RUN npm ci

FROM deps AS build

COPY packages ./packages
COPY apps ./apps

RUN npm run build --workspace=@taxi/shared
RUN npm run prisma:generate --workspace=@taxi/backend
RUN npm run build --workspace=@taxi/backend
RUN npm prune --omit=dev --workspaces

FROM node:20-alpine AS production

WORKDIR /workspace
ENV NODE_ENV=production

COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/backend/node_modules ./apps/backend/node_modules
COPY --from=build /workspace/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /workspace/packages/shared/dist ./packages/shared/dist
COPY --from=build /workspace/apps/backend/package.json ./apps/backend/package.json
COPY --from=build /workspace/apps/backend/dist ./apps/backend/dist
COPY --from=build /workspace/apps/backend/prisma ./apps/backend/prisma

EXPOSE 3000

WORKDIR /workspace/apps/backend

CMD ["node", "dist/index.js"]
