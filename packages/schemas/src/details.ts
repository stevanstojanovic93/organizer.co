import { z } from 'zod';

// The subset of JSON Schema used by activity type definitions. The database validates
// the same schema with pg_jsonschema; this builds the matching Zod schema for instant
// feedback in forms.

export type JsonSchemaProperty =
  | { type: 'string'; enum?: string[]; minLength?: number; maxLength?: number; format?: 'uri' | 'date-time' }
  | { type: 'integer'; enum?: number[]; minimum?: number; maximum?: number }
  | { type: 'boolean' }
  | { type: 'array'; items: { type: 'string'; maxLength?: number }; maxItems?: number };

export interface DetailsSchema {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

function propertyToZod(prop: JsonSchemaProperty): z.ZodType {
  switch (prop.type) {
    case 'string': {
      if (prop.enum) return z.enum(prop.enum as [string, ...string[]]);
      let s = z.string();
      if (prop.minLength !== undefined) s = s.min(prop.minLength);
      if (prop.maxLength !== undefined) s = s.max(prop.maxLength);
      if (prop.format === 'uri') return s.pipe(z.url());
      if (prop.format === 'date-time') return s.pipe(z.iso.datetime({ offset: true }));
      return s;
    }
    case 'integer': {
      if (prop.enum) return z.union(prop.enum.map((v) => z.literal(v)) as unknown as [z.ZodLiteral<number>, z.ZodLiteral<number>]);
      let n = z.number().int();
      if (prop.minimum !== undefined) n = n.min(prop.minimum);
      if (prop.maximum !== undefined) n = n.max(prop.maximum);
      return n;
    }
    case 'boolean':
      return z.boolean();
    case 'array': {
      let item = z.string();
      if (prop.items.maxLength !== undefined) item = item.max(prop.items.maxLength);
      let arr = z.array(item);
      if (prop.maxItems !== undefined) arr = arr.max(prop.maxItems);
      return arr;
    }
  }
}

/** Builds a Zod object schema equivalent to an activity type's details JSON Schema. */
export function detailsSchemaToZod(schema: DetailsSchema) {
  const required = new Set(schema.required ?? []);
  const shape: Record<string, z.ZodType> = {};
  for (const [name, prop] of Object.entries(schema.properties)) {
    shape[name] = required.has(name) ? propertyToZod(prop) : propertyToZod(prop).optional();
  }
  const obj = z.object(shape);
  return schema.additionalProperties === false ? obj.strict() : obj;
}
