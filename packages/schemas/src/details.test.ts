import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { detailsSchemaToZod, type DetailsSchema } from './details.ts';

const typesDir = join(dirname(fileURLToPath(import.meta.url)), '../activity-types');
const load = (key: string) => JSON.parse(readFileSync(join(typesDir, `${key}.json`), 'utf8'));

test('every activity type schema converts to Zod', () => {
  for (const file of readdirSync(typesDir)) {
    const t = JSON.parse(readFileSync(join(typesDir, file), 'utf8'));
    assert.doesNotThrow(() => detailsSchemaToZod(t.detailsSchema as DetailsSchema), file);
  }
});

test('pikado: valid details pass, wrong enum and unknown keys fail', () => {
  const schema = detailsSchemaToZod(load('pikado').detailsSchema);
  assert.equal(schema.safeParse({ format: 'doubles', gameMode: '501' }).success, true);
  assert.equal(schema.safeParse({ format: 'triples' }).success, false);
  assert.equal(schema.safeParse({ format: 'singles', extra: 1 }).success, false);
  assert.equal(schema.safeParse({}).success, false, 'format is required');
});

test('food order: deadline must be an ISO date-time and menu a URL', () => {
  const schema = detailsSchemaToZod(load('food_order').detailsSchema);
  assert.equal(schema.safeParse({ restaurant: 'Burger House', orderDeadline: '2026-11-18T11:00:00Z' }).success, true);
  assert.equal(schema.safeParse({ restaurant: 'Burger House', orderDeadline: 'tomorrow' }).success, false);
  assert.equal(
    schema.safeParse({ restaurant: 'X', orderDeadline: '2026-11-18T11:00:00Z', menuUrl: 'not a url' }).success,
    false,
  );
});

test('table tennis: integer enum', () => {
  const schema = detailsSchemaToZod(load('table_tennis').detailsSchema);
  assert.equal(schema.safeParse({ format: 'singles', bestOf: 3 }).success, true);
  assert.equal(schema.safeParse({ format: 'singles', bestOf: 2 }).success, false);
});

test('freeform: activity details can be empty', () => {
  const definition = load('freeform');
  assert.deepEqual(definition.uiSchema.fields, []);
  assert.equal(detailsSchemaToZod(definition.detailsSchema).safeParse({}).success, true);
});
