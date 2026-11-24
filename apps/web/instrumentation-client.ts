import * as Sentry from '@sentry/nextjs';

import { withSentryScrubbing } from './src/lib/sentry-scrub';

Sentry.init(withSentryScrubbing({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0,
}));
