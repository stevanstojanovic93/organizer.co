// Public runtime config. Only EXPO_PUBLIC_* values are bundled into the app; they are
// not secrets (the anon key is safe to ship because RLS protects every table).

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  appEnv: (process.env.EXPO_PUBLIC_APP_ENV ?? 'local') as 'local' | 'dev' | 'stg' | 'prod',
  supabaseUrl: required('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: required('EXPO_PUBLIC_SUPABASE_ANON_KEY', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY),
  webPushPublicKey: process.env.EXPO_PUBLIC_WEB_PUSH_PUBLIC_KEY || undefined,
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN || undefined,
} as const;
