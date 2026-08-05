import type { NextConfig } from 'next';

/**
 * Content-Security-Policy.
 *
 * Uczciwie o zakresie ochrony: `script-src` zawiera 'unsafe-inline', bo Next.js
 * wstrzykuje inline'owe skrypty hydracji. Ta polityka NIE powstrzyma więc XSS-a
 * opartego na wstrzyknięciu znacznika <script> — pełną ochronę dałby dopiero
 * nonce generowany per żądanie, co wymaga renderowania dynamicznego zamiast
 * statycznego. Realnie ogranicza natomiast: ładowanie skryptów z obcych domen
 * (`'self'`), `eval` w produkcji (brak 'unsafe-eval'), wtyczki i osadzanie
 * (`object-src 'none'`, `frame-ancestors 'none'`), przejęcie formularzy
 * (`form-action 'self'`) i wyprowadzanie danych na obcy host (`connect-src 'self'`).
 *
 * Pierwszą linią obrony pozostaje więc walidacja i escapowanie po stronie
 * aplikacji, a nie ten nagłówek.
 */
function contentSecurityPolicy(isDev: boolean): string {
  const scriptSrc = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval'"
    : "'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // Połączenia do własnego API; w dev także do backendu na innym porcie.
    isDev ? "connect-src 'self' http://localhost:4900 ws://localhost:*" : "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

const isDev = process.env.NODE_ENV !== 'production';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Nie ujawniaj używanego stosu technologicznego
  poweredByHeader: false,

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy(isDev) },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=(), payment=()' },
          ...(isDev
            ? []
            : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
        ],
      },
    ];
  },

  // Zdjęcia serwowane przez backend (@fastify/static pod /uploads)
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_ORIGIN || 'http://localhost:4900';
    return [{ source: '/uploads/:path*', destination: `${api}/uploads/:path*` }];
  },
};

export default nextConfig;
