# The whole game in one small service: the built site and the shared London (world/).
#   docker build -t boris-bikes . && docker run -p 8080:8080 boris-bikes
FROM node:22-alpine AS game
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public public
COPY src src
COPY tools tools
COPY landing landing
COPY world/wire.mjs world/live.mjs world/tube.mjs world/
ARG SITE_URL=
ARG COUNT_URL=
RUN SITE_URL="$SITE_URL" COUNT_URL="$COUNT_URL" WORLD_URL=/world npm run build

FROM node:22-alpine
WORKDIR /app/world
ENV NODE_ENV=production SITE=/app/site
# Hosts such as Cloud Run and Terminum pass on 80 requests at a time, and every rider holds one. The rest is left free, so that the page still opens when London is full.
ENV MAX_RIDERS=70
COPY world/package.json world/package-lock.json ./
RUN npm ci --omit=dev
COPY world/server.mjs world/tag.mjs world/wire.mjs world/live.mjs world/tube.mjs world/football.mjs ./
# The server plays the five-a-side itself, with the game's own rules
COPY package.json /app/
COPY src/polystation/football/sim /app/src/polystation/football/sim
COPY src/polystation/football/net/wire.js /app/src/polystation/football/net/
COPY --from=game /app/dist /app/site
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
