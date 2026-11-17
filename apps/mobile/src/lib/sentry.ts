import * as Sentry from '@sentry/react-native';

import { env } from './env';

// Crash and error reporting, plus in-app bug reports ("Report a problem" in Settings).
// No personal data is sent: events carry environment, release and organization id only.
Sentry.init({
  dsn: env.sentryDsn,
  enabled: !!env.sentryDsn,
  environment: env.appEnv,
  sendDefaultPii: false,
  tracesSampleRate: env.appEnv === 'prod' ? 0.1 : 1.0,
  integrations: [
    Sentry.feedbackIntegration({
      showName: false,
      showEmail: false,
      enableScreenshot: true,
    }),
  ],
});

/** Tags future events with the active organization (an id, never a name or email). */
export function setOrganizationContext(organizationId: string | null) {
  Sentry.setTag('organization_id', organizationId ?? 'none');
}

/** Opens Sentry's feedback form so the user can describe a bug, with a screenshot. */
export function openBugReport() {
  Sentry.showFeedbackWidget();
}

export { Sentry };
