FROM node:22-alpine AS deps

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci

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
# Axon's first copy, from its latest release. From then on it updates itself on
# every start, so the app user owns the folder it lives in.
ARG TARGETARCH
ARG AXON_RELEASE=https://github.com/atakang7/axon/releases/latest/download
ADD --chown=standard:standard --chmod=755 ${AXON_RELEASE}/axon_linux_${TARGETARCH} /opt/axon/axon
ADD --chmod=644 ${AXON_RELEASE}/axon.example.yaml /app/axon.example.yaml
RUN chown standard:standard /opt/axon && ln -s /opt/axon/axon /usr/local/bin/axon && AXON_NO_AUTO_UPDATE=1 axon -version

RUN mkdir -p .standard-ui/repos .standard-ui/axon && chown -R standard:standard .standard-ui

USER standard
EXPOSE 3000

CMD ["npm", "run", "start"]
