import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Zdjęcia serwowane przez backend (@fastify/static pod /uploads)
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_ORIGIN || 'http://localhost:4900';
    return [{ source: '/uploads/:path*', destination: `${api}/uploads/:path*` }];
  },
};

export default nextConfig;
