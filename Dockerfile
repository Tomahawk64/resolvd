FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web .
RUN npm run build

FROM node:22-alpine
WORKDIR /app/server
ENV NODE_ENV=production
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server .
COPY --from=web /app/web/dist /app/web/dist
USER node
EXPOSE 5000
CMD ["node", "src/index.js"]
