FROM node:24-slim

ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --chown=node:node dist ./dist
COPY --chown=node:node server ./server
COPY --chown=node:node src/shared/daily-puzzles.json ./src/shared/daily-puzzles.json
COPY --chown=node:node src/shared/routes.js ./src/shared/routes.js
COPY --chown=node:node src/shared/sync-merge.js ./src/shared/sync-merge.js
RUN mkdir -p /app/data && chown node:node /app/data

USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
