# syntax=docker/dockerfile:1

FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# URL du backend telle que vue par le navigateur (pas par les conteneurs entre eux) — voir
# docker-compose.yml. Fixée au build car Vite inline les variables VITE_* dans le bundle final.
ARG VITE_API_URL=http://localhost:7194
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
