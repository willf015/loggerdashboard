FROM node:20-alpine

WORKDIR /app

# Install curl for health checks
RUN apk add --no-cache curl

COPY package*.json ./

RUN npm install

COPY src/ ./src/

EXPOSE 8002

CMD ["node", "src/index.js"]
