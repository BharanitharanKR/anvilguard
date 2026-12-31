FROM node:22-alpine
WORKDIR /app
COPY . .
RUN node scripts/link-workspaces.mjs
EXPOSE 4640
ENV HOST=0.0.0.0
ENV PORT=4640
CMD ["node", "--conditions=development", "apps/proxy/src/index.ts"]
