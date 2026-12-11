import type { NextConfig } from 'next';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  // เบราว์เซอร์เรียก /api/... แล้ว Next ส่งต่อไปที่ API container (คุกกี้ uid ติดไปด้วย ไม่ต้องตั้ง CORS)
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${API}/:path*` },
      { source: '/files/:path*', destination: `${API}/files/:path*` },
    ];
  },
};

export default config;
