import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // The development overlay button can cover the fixed mobile navigation in
  // automated viewport checks. Errors remain visible in the server output.
  devIndicators: false,
  experimental: { agentUpgrade: false },
  output: "standalone",
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default config;
