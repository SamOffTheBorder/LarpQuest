import * as Sentry from '@sentry/nextjs';

import { withSentryScrubbing } from './src/lib/sentry-scrub';

Sentry.init(withSentryScrubbing({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0,
}));
