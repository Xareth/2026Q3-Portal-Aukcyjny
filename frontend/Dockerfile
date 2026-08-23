# =============================================================================
# Portal aukcyjny — frontend (Next.js 16, output: 'standalone')
# =============================================================================

FROM node:20-alpine AS build
WORKDIR /app

# Adres API wstrzykiwany do bundla w czasie builda (NEXT_PUBLIC_* jest inline'owane
# przy `next build`, więc MUSI być znany już tutaj, nie tylko w runtime).
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# package-lock.json + `npm ci` — patrz komentarz w backend/Dockerfile: bez lockfile'a
# obraz zależał od tego, co akurat leżało w rejestrze w dniu builda.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=4901

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

EXPOSE 4901
CMD ["node", "server.js"]
