import path from "node:path";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Pin the project root (prevents Next from watching C:\ when another lockfile exists higher up)
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["@prisma/client", "bcryptjs", "exceljs", "unpdf", "mammoth", "pdfkit"],
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/.next/**",
          "C:/pagefile.sys",
          "C:/swapfile.sys",
          "C:/hiberfil.sys",
          "C:/DumpStack.log.tmp",
          "C:/System Volume Information/**",
        ],
      };
    }
    return config;
  },
  // Friendly URLs from the product spec → the pages that already implement them.
  // (Admin pages live under /console; /admin itself is the staff login.)
  async redirects() {
    return [
      { source: "/drive/:code/register", destination: "/drive/:code", permanent: false },
      { source: "/drive/:code/registered", destination: "/assessment", permanent: false },
      { source: "/assessment/instructions", destination: "/assessment", permanent: false },
      { source: "/candidate/dashboard", destination: "/assessment", permanent: false },
      { source: "/admin/drives", destination: "/console/drives", permanent: false },
      { source: "/admin/drives/:id/candidates", destination: "/console/candidates?drive=:id", permanent: false },
      { source: "/admin/drives/:id", destination: "/console/drives/:id", permanent: false },
      { source: "/admin/question-bank", destination: "/console/banks", permanent: false },
      { source: "/admin/analytics", destination: "/console", permanent: false },
      { source: "/admin/ai-usage", destination: "/console/ai-usage", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
