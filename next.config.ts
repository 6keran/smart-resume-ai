import os from "node:os";
import type { NextConfig } from "next";

const firebaseProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();

function getLocalDevOrigins(): string[] {
  const origins = new Set<string>([
    'localhost',
    '127.0.0.1',
    '192.168.*.*',
    '172.16.*.*',
    '10.*.*.*',
    '*.local',
  ]);
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces ?? []) {
      if (iface.family === 'IPv4' && !iface.internal && iface.address) {
        origins.add(iface.address);
      }
    }
  }
  const custom = process.env.ALLOWED_DEV_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  for (const entry of custom) origins.add(entry);
  return Array.from(origins);
}

const nextConfig: NextConfig = {
  serverExternalPackages: ['pdf-parse', 'mammoth', 'pg', 'firebase-admin'],
  // Application data and test databases are local development files.
  outputFileTracingExcludes: {
    '/*': ['./data/**/*'],
  },
  // Preserve a byte beyond the application limit when Proxy buffers uploads.
  experimental: { proxyClientMaxBodySize: 12 * 1024 * 1024 + 1 },
  allowedDevOrigins: getLocalDevOrigins(),
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=()',
          },
        ],
      },
      {
        source: '/login',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
      {
        source: '/register',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      ...(firebaseProjectId && /^[a-z0-9][a-z0-9-]+$/.test(firebaseProjectId) ? [{
        source: '/__/auth/:path*',
        destination: `https://${firebaseProjectId}.firebaseapp.com/__/auth/:path*`,
      }] : []),
      {
        source: '/resume-analyzer',
        destination: '/analyzer',
      },
      {
        source: '/skill-verification',
        destination: '/skills',
      },
      {
        source: '/job-search',
        destination: '/jobs',
      },
    ];
  },
};

export default nextConfig;
