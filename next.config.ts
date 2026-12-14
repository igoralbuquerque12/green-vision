import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Aplicação 100% dinâmica (dados vêm do banco a cada acesso).
  // Cache Components fica desligado de propósito: simplicidade.
  experimental: {
    // Uploads passam pelo proxy (autenticação). Limite por requisição.
    proxyClientMaxBodySize: "50mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
