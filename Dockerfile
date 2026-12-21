# Dos imágenes a partir del mismo código:
#   - app:   la aplicación web. No tiene cliente de Docker ni acceso a él, y nunca corre como root.
#   - motor: el motor de auditoría. Es el ÚNICO servicio con cliente de Docker; no expone puertos
#            y nunca ejecuta código de los analistas por sí mismo (lo hace en contenedores efímeros).

FROM node:22-bookworm-slim AS base
ENV NODE_ENV=production
WORKDIR /app
# Solo dependencias de producción, instaladas exactamente como en package-lock.json
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY scripts ./scripts

# ---- Aplicación web ----
FROM base AS app
# Carpeta de envíos fuera del código y de la carpeta pública; la usa un volumen
RUN mkdir -p /srv/envios && chown node:node /srv/envios
# La aplicación nunca corre como root
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/salud').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/server.js"]

# ---- Motor de auditoría ----
FROM docker:cli AS cliente-docker

FROM base AS motor
# Solo el binario del cliente de Docker (sin el daemon)
COPY --from=cliente-docker /usr/local/bin/docker /usr/local/bin/docker
CMD ["node", "src/motor/index.js"]
