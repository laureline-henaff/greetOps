FROM node:26-alpine

WORKDIR /app

COPY package.json .
COPY package-lock.json .

RUN npm ci

COPY . .

RUN rm -rf allure-results/

RUN npm test

CMD ["npm", "run", "exporter"]
