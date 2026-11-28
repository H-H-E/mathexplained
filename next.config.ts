import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  trailingSlash: true,
  async rewrites() { return [{ source: '/lessons/:grade/:domain/:lesson/', destination: '/lessons/:grade/:domain/:lesson/index.html' }]; },
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
    ] }];
  }
};
export default config;
