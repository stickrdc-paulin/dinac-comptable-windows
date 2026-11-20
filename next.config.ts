import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Déploiement léger cPanel/Passenger (évite npm install lourd sur Verpex)
  output: "standalone",
};

export default nextConfig;
