#!/usr/bin/env node
// Creates the demo users for local / dev through the Supabase Auth admin API.
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. DEMO_USER_PASSWORD is required
// for dev; locally it falls back to a dev-only default.
// Never run against staging or production (scripts/seed.sh enforces this).

const env = process.env.APP_ENV ?? 'local';
const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_USER_PASSWORD ?? (env === 'local' ? 'Organizer-local-demo1' : undefined);

if (!['local', 'dev'].includes(env)) {
  console.error(`Refusing to create demo users in "${env}".`);
  process.exit(1);
}
if (!url || !serviceKey || !password) {
  console.error('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and (for dev) DEMO_USER_PASSWORD are required.');
  process.exit(1);
}

const users = [
  { email: 'ana@demo.organizer.test', display_name: 'Ana Petrović', locale: 'sr-Latn' },
  { email: 'marko@demo.organizer.test', display_name: 'Marko Jovanović', locale: 'sr-Latn' },
  { email: 'jelena@demo.organizer.test', display_name: 'Jelena Nikolić', locale: 'en' },
  { email: 'nikola@demo.organizer.test', display_name: 'Nikola Ilić', locale: 'en' },
  { email: 'milica@demo.organizer.test', display_name: 'Milica Đorđević', locale: 'sr-Latn' },
  { email: 'stefan@demo.organizer.test', display_name: 'Stefan Marković', locale: 'en' },
];

let created = 0;
for (const u of users) {
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: u.email,
      password,
      email_confirm: true,
      user_metadata: { display_name: u.display_name, locale: u.locale },
    }),
  });
  if (res.ok) {
    created += 1;
  } else {
    const body = await res.text();
    if ((res.status === 422 || res.status === 409) && body.includes('email_exists')) continue;
    console.error(`Failed to create ${u.email}: ${res.status} ${body}`);
    process.exit(1);
  }
}
console.log(`Demo users ready (${created} created, ${users.length - created} already existed).`);
