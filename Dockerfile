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
# The lab's own browser: Axon's Chrome bridge (hub) and its extension, for when the PC Chrome is off.
RUN git clone --depth 1 https://github.com/atakang7/axon /tmp/axon-src && mkdir -p /out/browser \
 && cp /tmp/axon-src/cmd/axon/mentor-bridge.cjs /out/browser/ && cp -r /tmp/axon-src/chrome-extension /out/browser/extension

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

RUN apk add --no-cache git chromium nss freetype harfbuzz ttf-freefont && addgroup -S standard && adduser -S standard -G standard

COPY package.json package-lock.json ./
COPY next.config.mjs ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder --chown=standard:standard /app/.next ./.next
COPY --from=builder --chown=standard:standard /app/public ./public
COPY --from=axon /out/axon /usr/local/bin/axon
COPY --from=axon --chmod=644 /out/axon.yaml /app/axon.example.yaml
COPY --from=axon --chmod=755 /out/browser /opt/axon-browser
COPY --chmod=755 lab-browser.sh /usr/local/bin/lab-browser

RUN mkdir -p .standard-ui/repos .standard-ui/axon && chown -R standard:standard .standard-ui

USER standard
EXPOSE 3000

CMD ["sh", "-c", "lab-browser & exec npm run start"]
