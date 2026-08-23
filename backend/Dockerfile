# =============================================================================
# Portal aukcyjny — backend (Fastify + Prisma)
# Multi-stage: build (install + prisma generate + tsc) → runner (dist + prune).
#
# UWAGA: prisma/schema.prisma NIE ustawia custom `output` (używa domyślnego
# node_modules/.prisma/client wewnątrz /app), więc — inaczej niż we Wzorze —
# NIE trzeba kopiować /node_modules/.prisma spoza /app. Zwykły multi-stage.
# =============================================================================

# ---------- Build stage ----------
FROM node:20-bookworm-slim AS build
WORKDIR /app

# openssl — wymagane przez Prisma (silnik query). ca-certificates dla npm/https.
RUN apt-get update && apt-get install -y --no-install-recommends \
      openssl \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# package-lock.json + `npm ci` zamiast samego `npm install`: bez lockfile'a każdy
# build rozwiązywał zakresy `^` do najnowszych wersji z rejestru, więc obraz zależał
# od dnia, w którym go zbudowano. Realnie się to zemściło — po kilku dniach od
# ostatniego wdrożenia nowsze Fastify/@types/node wywaliły `tsc` na kodzie,
# którego nikt nie tknął. `npm ci` instaluje dokładnie to, co przetestowano lokalnie.
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
# `npm run build` = `prisma generate && tsc`; robimy jawnie prisma generate,
# żeby klient był na miejscu zanim odpali tsc (build i tak generuje ponownie).
RUN npx prisma generate && npm run build


# ---------- Runner stage ----------
FROM node:20-bookworm-slim AS runner
WORKDIR /app

# openssl (Prisma runtime), dumb-init (poprawna obsługa sygnałów PID 1),
# ca-certificates (SMTP/HTTPS out).
RUN apt-get update && apt-get install -y --no-install-recommends \
      openssl \
      dumb-init \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/dist ./dist

# Usuwamy devDependencies z obrazu runtime (klient Prisma jest już wygenerowany
# w node_modules/.prisma i przetrwa prune).
RUN npm prune --omit=dev

EXPOSE 4900

# Migracje (`prisma migrate deploy`) uruchamia docker-compose w `command`,
# nie tutaj — obraz zostaje neutralny wobec bazy.
CMD ["dumb-init", "node", "dist/app.js"]
