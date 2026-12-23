# syntax=docker/dockerfile:1

# Next.js (output: "standalone")をマルチステージでビルドして最小イメージにする。

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# Next.js standaloneサーバ内部のurl.parse()によるDEP0169警告のみ抑止する
# （アプリ動作には影響しないNext.js側の既知警告）。
ENV NODE_OPTIONS=--disable-warning=DEP0169
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# 投票〆トグルの永続先（composeでvolumeをマウントする）。
ENV VOTE_OVERRIDE_FILE=/app/data/vote-overrides.json
RUN mkdir -p /app/data && chown nextjs:nodejs /app/data

# standalone出力（server.jsと最小node_modules）＋静的アセット＋publicをコピー。
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
