FROM node:26.15.1-alpine

ENV HOST=0.0.0.0
ENV PORT=8080
ENV NODE_ENV=production

WORKDIR /opt/raneto
RUN mkdir -p /opt/raneto/content && chown -R node:node /opt/raneto

# User node (Group node 1000)
USER 1000

# Install the locked versions, without install scripts (no production
# dependency needs one)
COPY --chown=1000:1000 ./package.json ./package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --chown=1000:1000 . .

EXPOSE 8080
CMD ["node", "server.js"]
