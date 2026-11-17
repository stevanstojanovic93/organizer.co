#!/usr/bin/env node
// Copies the notification templates into supabase/functions/_shared/i18n so the
// send-notification Edge Function renders push text in the recipient's language.

import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(pkg, '../../supabase/functions/_shared/i18n');

for (const loc of readdirSync(join(pkg, 'locales'))) {
  mkdirSync(join(target, loc), { recursive: true });
  copyFileSync(join(pkg, 'locales', loc, 'notifications.json'), join(target, loc, 'notifications.json'));
}
console.log('Synced notification templates to supabase/functions/_shared/i18n');
