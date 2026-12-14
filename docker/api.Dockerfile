# ---------------------------------------------------------------------------
# 锂查查 API 镜像：多阶段构建
# 注意：node_modules 中包含 workspace 软链，必须保持 packages/ 相对路径一致
# ---------------------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/domain/package.json ./packages/domain/
# --ignore-scripts 是必需的：
#   - 根 prepare 会跑 husky，镜像内没有 .git
#   - packages/web 的 postinstall 会跑 nuxt prepare，而此刻源码尚未拷入
# API 镜像只用到 tsc 产物，不需要任何安装期脚本。
RUN npm ci --no-audit --ignore-scripts

COPY tsconfig.base.json ./
COPY packages/domain ./packages/domain
COPY apps/api ./apps/api
RUN npm run build -w @lcc/domain && npm run build -w @lcc/api

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/domain/package.json ./packages/domain/package.json
COPY --from=build /app/packages/domain/dist ./packages/domain/dist
COPY --from=build /app/apps/api/package.json ./package.json
COPY --from=build /app/apps/api/dist ./dist

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

USER node
CMD ["node", "dist/main.js"]
