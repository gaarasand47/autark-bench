FROM node:22-slim

# Install basic OS utilities
RUN apt-get update && apt-get install -y python3 make g++ git sqlite3 procps && rm -rf /var/lib/apt/lists/*

WORKDIR /app/autark
COPY autark/package*.json ./
RUN npm install

WORKDIR /app/autark-bench
COPY autark-bench/package*.json ./
RUN npm install --build-from-source

COPY autark /app/autark
COPY autark-bench /app/autark-bench
COPY autark-brain /app/autark-brain

ENV NODE_PATH=/app/autark/node_modules

CMD ["node", "/app/autark/node_modules/ts-node/dist/bin.js", "src/system/stress_runner.ts"]
