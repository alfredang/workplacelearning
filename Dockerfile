# Static site + enquiry endpoint (server.mjs has no dependencies, so no npm install).
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data

COPY server.mjs index.html styles.css script.js favicon.svg robots.txt sitemap.xml screenshot.png ./
COPY assets/ ./assets/

# Leads are appended to /app/data/leads.jsonl. Mount a persistent volume here.
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server.mjs"]
