import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  // Keep metadata in the initial HTML. This avoids the streamed metadata
  // boundary rendering a different hidden attribute during hydration.
  htmlLimitedBots: /.*/,
  // Reference image uploads allow up to 5 files of 2 MB each in one action call; the multipart body adds a
  // little, so the action limit is 11 MB (the default is 1 MB). The upload action still enforces the 2 MB
  // per-file limit and the 5-file cap itself.
  experimental: { serverActions: { bodySizeLimit: '11mb' } },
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
