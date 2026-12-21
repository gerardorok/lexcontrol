# Imagen de LEXCONTROL: compila la aplicación y al arrancar prepara la base, migra y sirve.
ARG NODE_IMAGE=node:22-bookworm-slim
FROM ${NODE_IMAGE}
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NPM_CONFIG_UPDATE_NOTIFIER=false
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3000 STORAGE_DIR=/data/storage
RUN mkdir -p /data/storage && chown -R node:node /data /app
USER node
EXPOSE 3000
CMD ["node", "scripts/entrypoint.mjs"]
