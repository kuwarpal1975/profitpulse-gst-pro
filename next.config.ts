import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone', // Required for Docker multi-stage build
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb', // Allow large Excel file uploads
    },
  },
};

export default nextConfig;
