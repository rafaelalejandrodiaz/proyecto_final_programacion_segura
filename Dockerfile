FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# Solo dependencias de producción, instaladas exactamente como en package-lock.json
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY scripts ./scripts

# Carpeta de envíos fuera del código y de la carpeta pública; la usa un volumen
RUN mkdir -p /srv/envios && chown node:node /srv/envios

# La aplicación nunca corre como root
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/salud').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
