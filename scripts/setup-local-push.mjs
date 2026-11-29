import { execFileSync } from 'node:child_process';
import { createECDH, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const appEnv = 'apps/mobile/.env.local';
const pushEnv = 'supabase/functions/.env.local-push';

function readEnv(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

function value(contents, name) {
  return contents.match(new RegExp('^' + name + '=(.*)$', 'm'))?.[1]?.trim();
}

const app = readEnv(appEnv);
const apiUrl = app && value(app, 'EXPO_PUBLIC_SUPABASE_URL');
const apiPort = Number(apiUrl?.match(/^http:\/\/(?:localhost|127\.0\.0\.1):(\d+)\/?$/)?.[1]);
const dbPort = Number(process.argv[2] ?? apiPort + 1);
if (![apiPort, dbPort].every((port) => Number.isInteger(port) && port > 0 && port <= 65535)) {
  throw new Error('Set a loopback Supabase API URL with a port in apps/mobile/.env.local. Pass the database port if it differs from the API port plus one.');
}

let config = readEnv(pushEnv);
if (config === null) {
  const keys = createECDH('prime256v1');
  keys.generateKeys();
  const privateKey = Buffer.from(keys.getPrivateKey().toString('hex').padStart(64, '0'), 'hex');
  config = [
    'NOTIFICATION_WEBHOOK_SECRET=' + randomBytes(32).toString('hex'),
    'WEB_PUSH_PUBLIC_KEY=' + keys.getPublicKey().toString('base64url'),
    'WEB_PUSH_PRIVATE_KEY=' + privateKey.toString('base64url'),
    'WEB_PUSH_SUBJECT=mailto:local@organizer.test',
    '',
  ].join('\n');
  writeFileSync(pushEnv, config, { flag: 'wx', mode: 0o600 });
}

const secret = value(config, 'NOTIFICATION_WEBHOOK_SECRET');
const publicKey = value(config, 'WEB_PUSH_PUBLIC_KEY');
if (!/^[0-9a-f]{64}$/.test(secret ?? '') || !/^[\w-]{87}$/.test(publicKey ?? '') ||
    !/^[\w-]{43}$/.test(value(config, 'WEB_PUSH_PRIVATE_KEY') ?? '') || !value(config, 'WEB_PUSH_SUBJECT')) {
  throw new Error('Invalid push configuration in supabase/functions/.env.local-push.');
}

// Only target the loopback CLI database. Pass the secret on stdin instead of argv.
execFileSync('psql', ['-Xq', '-w', '-h', '127.0.0.1', '-p', String(dbPort), '-U', 'postgres', '-d', 'postgres',
  '-v', 'ON_ERROR_STOP=1'], {
  env: { ...process.env, PGPASSWORD: 'postgres', PGCONNECT_TIMEOUT: '5' },
  input: `
do $$
declare
  item record;
  secret_id uuid;
begin
  if to_regclass('public.web_push_subscriptions') is null or
     to_regprocedure('private.dispatch_notification()') is null then
    raise exception 'Local push schema is missing. Apply the repository migrations to the local database first.';
  end if;
  for item in
    select * from (values
      ('project_url', 'http://host.docker.internal:${apiPort}'),
      ('notification_webhook_secret', '${secret}')
    ) as config(name, value)
  loop
    select id into secret_id from vault.secrets where name = item.name;
    if secret_id is null then
      perform vault.create_secret(item.value, item.name);
    else
      perform vault.update_secret(secret_id, item.value);
    end if;
  end loop;
end;
$$;
`,
  stdio: ['pipe', 'ignore', 'inherit'],
});

const publicKeyLine = 'EXPO_PUBLIC_WEB_PUSH_PUBLIC_KEY=' + publicKey;
const enabledApp = /^EXPO_PUBLIC_WEB_PUSH_PUBLIC_KEY=.*$/m.test(app)
  ? app.replace(/^EXPO_PUBLIC_WEB_PUSH_PUBLIC_KEY=.*$/m, publicKeyLine)
  : app.trimEnd() + '\n' + publicKeyLine + '\n';
if (enabledApp !== app) writeFileSync(appEnv, enabledApp);

console.log('Local browser push configured. Serve the Edge Functions with:');
console.log('supabase functions serve --env-file supabase/functions/.env.local-push');
