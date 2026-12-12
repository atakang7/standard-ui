FROM node:22-alpine AS deps

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci

FROM golang:1.26.2-alpine AS axon

ARG AXON_VERSION=main
ADD https://api.github.com/repos/atakang7/axon/commits/main /tmp/axon-head.json
ADD https://raw.githubusercontent.com/atakang7/axon/main/axon.example.yaml /out/axon.yaml
RUN apk add --no-cache git && mkdir -p /out && GOPROXY=direct GOBIN=/out go install github.com/atakang7/axon/v2/cmd/axon@${AXON_VERSION}

FROM node:22-alpine AS builder

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

RUN apk add --no-cache git && addgroup -S standard && adduser -S standard -G standard

COPY package.json package-lock.json ./
COPY next.config.mjs ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder --chown=standard:standard /app/.next ./.next
COPY --from=builder --chown=standard:standard /app/public ./public
COPY --from=axon /out/axon /usr/local/bin/axon
COPY --from=axon --chown=standard:standard /out/axon.yaml /home/standard/.config/axon/axon.yaml

RUN mkdir -p .standard-ui/repos .standard-ui/axon && chown -R standard:standard .standard-ui /home/standard/.config

USER standard
EXPOSE 3000

CMD ["npm", "run", "start"]
