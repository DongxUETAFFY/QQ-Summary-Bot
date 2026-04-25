FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json tsconfig.json ./
RUN npm install

COPY src ./src
COPY scripts ./scripts

RUN npm run build

CMD ["npm", "run", "start"]
