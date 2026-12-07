# ---------- deps ----------
FROM node:24-alpine AS deps
WORKDIR /app

# libc6-compat é necessário para algumas dependências nativas em Alpine
RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json ./
# --ignore-scripts evita o postinstall (prisma skills sync) durante o build
RUN npm ci --ignore-scripts

# ---------- build ----------
FROM node:24-alpine AS build
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
# Liga o `output: "standalone"` no next.config.ts — a etapa de runtime copia
# `.next/standalone`. Na Vercel a variável não existe e o build segue o padrão.
ENV DOCKER_BUILD=1
# Mantém o mesmo fuso no build e no runtime (componentes client também são
# pré-renderizados no build).
ENV TZ=America/Sao_Paulo

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# `next build` importa os route handlers, que avaliam src/prisma/db.ts no module
# scope e lançam sem DATABASE_URL. A URL abaixo é fictícia e suficiente:
# validatePostgresUrl exige só non-empty + new URL() parseável + esquema
# postgres://|postgresql://; o connect é eager com rejeição engolida e o pool do
# `pg` é lazy. 127.0.0.1 dentro do container recusa na hora, sem DNS e sem
# alcançar banco real. ARG (não ENV) e inline no RUN: o valor não permanece na
# imagem de runtime.
ARG DATABASE_URL=postgresql://build@127.0.0.1:5432/build
RUN DATABASE_URL="$DATABASE_URL" npm run build

# ---------- runtime ----------
FROM node:24-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# RN16: "hoje" deve seguir o fuso de Boituva, não o UTC padrão do container.
ENV TZ=America/Sao_Paulo

# usuário não-root
RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=build /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]