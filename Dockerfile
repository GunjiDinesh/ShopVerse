# Single-container production image: builds the React app and serves it from the Express server.
FROM node:22-slim AS build
WORKDIR /app
COPY client/package*.json client/
RUN npm ci --prefix client || npm install --prefix client
COPY client client
RUN npm run build --prefix client

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=5000 DB_PATH=/data/shop.db
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY server/package*.json server/
RUN npm ci --omit=dev --prefix server || npm install --omit=dev --prefix server
COPY server server
COPY --from=build /app/client/dist client/dist
VOLUME ["/data"]
EXPOSE 5000
CMD ["node", "server/server.js"]
