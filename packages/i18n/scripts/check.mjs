#!/usr/bin/env node
// Fails (exit 1) when:
//  - a language is missing a namespace or key that English has, or has extra keys
//  - a message has invalid ICU syntax, or uses different placeholders than English
//  - a key referenced by an activity type UI schema does not exist
//  - a notification type used in the database migrations has no template
//  - supabase/functions/_shared/i18n is out of sync with packages/i18n

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(pkg, '../..');
const localesDir = join(pkg, 'locales');
const source = 'en';
const errors = [];

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const locales = readdirSync(localesDir);
const load = (loc) =>
  Object.fromEntries(readdirSync(join(localesDir, loc)).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), readJson(join(localesDir, loc, f))]));

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]));

const placeholders = (message) => {
  const names = new Set();
  const walk = (nodes) => {
    for (const n of nodes) {
      if ([TYPE.argument, TYPE.number, TYPE.date, TYPE.time, TYPE.select, TYPE.plural].includes(n.type)) names.add(n.value);
      if (n.options) for (const o of Object.values(n.options)) walk(o.value);
    }
  };
  walk(parse(message, { ignoreTag: true }));
  return [...names].sort().join(',');
};

const catalogs = Object.fromEntries(locales.map((l) => [l, load(l)]));
const flat = Object.fromEntries(
  locales.map((l) => [l, Object.fromEntries(Object.entries(catalogs[l]).flatMap(([ns, c]) => flatten(c).map(([k, v]) => [`${ns}:${k}`, v])))]),
);

for (const loc of locales) {
  for (const [key, value] of Object.entries(flat[loc])) {
    if (typeof value !== 'string' || value.trim() === '') errors.push(`${loc} ${key}: empty or not a string`);
    try {
      parse(value, { ignoreTag: true });
    } catch (e) {
      errors.push(`${loc} ${key}: invalid ICU message (${e.message})`);
    }
  }
  if (loc === source) continue;
  for (const key of Object.keys(flat[source])) {
    if (!(key in flat[loc])) errors.push(`${loc}: missing ${key}`);
    else {
      try {
        if (placeholders(flat[source][key]) !== placeholders(flat[loc][key])) errors.push(`${loc} ${key}: placeholders differ from English`);
      } catch {
        /* reported above */
      }
    }
  }
  for (const key of Object.keys(flat[loc])) if (!(key in flat[source])) errors.push(`${loc}: extra key ${key}`);
}

// Activity type UI schemas reference real keys
const typesDir = join(root, 'packages/schemas/activity-types');
for (const file of readdirSync(typesDir).filter((f) => f.endsWith('.json'))) {
  const t = readJson(join(typesDir, file));
  const refs = [t.uiSchema.nameKey, t.uiSchema.descriptionKey];
  for (const f of t.uiSchema.fields) {
    refs.push(f.labelKey);
    if (f.hintKey) refs.push(f.hintKey);
    if (f.optionsKeyPrefix) {
      const prop = t.detailsSchema.properties[f.name];
      for (const v of prop?.enum ?? []) refs.push(`${f.optionsKeyPrefix}.${v}`);
    }
  }
  for (const ref of refs) {
    const [ns, ...rest] = ref.split('.');
    const key = `${ns}:${rest.join('.')}`;
    for (const loc of locales) if (!(key in flat[loc])) errors.push(`${loc}: ${file} references missing key ${key}`);
  }
}

// Notification types used in SQL have templates
const migrationsDir = join(root, 'supabase/migrations');
const sql = readdirSync(migrationsDir).map((f) => readFileSync(join(migrationsDir, f), 'utf8')).join('\n');
const used = new Set([...sql.matchAll(/'((?:tribe|activity|activity_type)_[a-z_]+)'/g)].map((m) => m[1]));
const notificationTypes = Object.keys(catalogs[source].notifications);
for (const type of used) {
  if (/^(tribe|activity)_(join|request|leadership|joined|waitlist|cancelled|removed|co_host|invited|added|archived|activity_published)/.test(type) || type.startsWith('activity_type_')) {
    if (!notificationTypes.includes(type)) errors.push(`notification type "${type}" is used in SQL but has no template`);
  }
}

// Edge Function copy is in sync
for (const loc of locales) {
  const copy = join(root, 'supabase/functions/_shared/i18n', loc, 'notifications.json');
  const original = readFileSync(join(localesDir, loc, 'notifications.json'), 'utf8');
  if (!existsSync(copy) || readFileSync(copy, 'utf8') !== original) {
    errors.push(`supabase/functions/_shared/i18n/${loc}/notifications.json is out of sync. Run: pnpm --filter @organizer/i18n sync`);
  }
}

if (errors.length) {
  console.error(`i18n check failed with ${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`i18n OK: ${locales.length} languages, ${Object.keys(flat[source]).length} keys each.`);
