FROM node:22-alpine AS base
# Prisma 在 Alpine 中需要系统 OpenSSL；运行镜像复用同一个已准备基础层。
RUN apk add --no-cache openssl

FROM base AS build
WORKDIR /app
# 显式安装固定 pnpm；构建镜像时下载，内网运行时不再经 Corepack 请求公网。
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm install --global pnpm@10.34.6 --ignore-scripts --fetch-retries=5 --fetch-timeout=120000 && pnpm --version
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json vitest.config.ts ./
COPY apps ./apps
COPY packages ./packages
COPY prisma ./prisma
COPY manifests ./manifests
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc pnpm install --frozen-lockfile
RUN pnpm prisma:generate && pnpm build

FROM base AS runtime
WORKDIR /app
# 复制实际 pnpm 程序而不是 Corepack shim，迁移与前端启动均使用随镜像的版本。
COPY --from=build /usr/local/lib/node_modules/pnpm /usr/local/lib/node_modules/pnpm
RUN ln -s /usr/local/lib/node_modules/pnpm/bin/pnpm.cjs /usr/local/bin/pnpm
COPY --from=build /app /app
ENV NODE_ENV=production
