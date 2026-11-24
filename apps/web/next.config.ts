import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  // Keep metadata in the initial HTML. This avoids the streamed metadata
  // boundary rendering a different hidden attribute during hydration.
  htmlLimitedBots: /.*/,
  // Pages whose URL carries (or leads from) a link token must not be cached or
  // leak the URL as a referrer. The route handlers set the same headers on
  // their own responses.
  async headers() {
    const privateHeaders = [
      { key: "Cache-Control", value: "no-store" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    return [
      { source: "/viewers", headers: privateHeaders },
      { source: "/viewers/:path*", headers: privateHeaders },
      { source: "/overlay/:path*", headers: privateHeaders },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  // No SENTRY_AUTH_TOKEN configured yet, so source-map upload is skipped
  // with a warning rather than failing the build. See
  // docs/architecture/error-tracking.md.
  silent: true,
  widenClientFileUpload: true,
});
