import type { NextConfig } from "next";

// The backend lives on a separate origin in production (Render) while this
// frontend is on Vercel — but auth can't work cross-origin on iOS Safari
// (and increasingly everywhere else): Safari blocks third-party cookies by
// default, silently dropping the Set-Cookie from the login response, so the
// session never starts and the app bounces back to /login. Proxying every
// /api/* request through this origin makes the API same-origin from the
// browser's point of view: the cookies the backend sets (see
// backend/src/utils/cookies.js) become first-party and are stored normally.
// Set-Cookie and request Cookie headers pass through the proxy unchanged.
//
// Override the destination with BACKEND_ORIGIN when needed — e.g. running
// locally with a relative NEXT_PUBLIC_API_URL, where you'd point it at
// http://localhost:5000 instead of the deployed backend.
const backendOrigin = process.env.BACKEND_ORIGIN ?? "https://school-management-backend-9fyx.onrender.com";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;