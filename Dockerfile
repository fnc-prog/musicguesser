FROM node:22-alpine

WORKDIR /app

COPY index.html styles.css app.js server.js favicon.svg songs.json ./

ENV NODE_ENV=production
ENV PORT=3000
ENV BIND_HOST=0.0.0.0
ENV BASE_PATH=/musicguesser

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

USER node

CMD ["node", "server.js"]
