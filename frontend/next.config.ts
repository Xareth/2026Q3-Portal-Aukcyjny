import type { NextConfig } from 'next';

/**
 * Content-Security-Policy.
 *
 * Ant Design i Next.js wstrzykują style inline, więc `style-src` musi dopuszczać
 * 'unsafe-inline'. `script-src` celowo NIE ma 'unsafe-eval' — to on ogranicza
 * skutki ewentualnego XSS-a. W trybie deweloperskim Next potrzebuje 'unsafe-eval'
 * do hot-reloadu, więc reguła jest tam luźniejsza.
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
