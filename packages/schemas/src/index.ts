import { z } from 'zod';

import celebration from '../retired-activity-types/celebration.json';
import foodOrder from '../activity-types/food_order.json';
import gaming from '../retired-activity-types/gaming.json';
import lunchOut from '../retired-activity-types/lunch_out.json';
import nightOut from '../retired-activity-types/night_out.json';
import freeform from '../activity-types/freeform.json';
import pauza from '../activity-types/pauza.json';
import pikado from '../activity-types/pikado.json';
import tableTennis from '../activity-types/table_tennis.json';
import type { DetailsSchema } from './details';

export { detailsSchemaToZod, type DetailsSchema, type JsonSchemaProperty } from './details';

export interface UiField {
  name: string;
  widget: 'text' | 'url' | 'select' | 'segmented' | 'switch' | 'datetime' | 'list';
  labelKey: string;
  optionsKeyPrefix?: string;
  required?: boolean;
  /** Stored in activity_private_details, visible only to hosts and people going. */
  private?: boolean;
  hintKey?: string;
}

export interface ActivityTypeDefinition {
  key: string;
  icon: string;
  sortOrder: number;
  schemaVersion: number;
  modules: Array<'orders' | 'teams' | 'checklist' | 'voting'>;
  defaults: { min_participants: number; max_participants: number | null };
  detailsSchema: DetailsSchema;
  uiSchema: { nameKey: string; descriptionKey: string; fields: UiField[] };
}

/** Platform activity types, in display order. The same files feed the database seed. */
export const platformActivityTypes = (
  [pikado, tableTennis, foodOrder, pauza, freeform] as unknown as ActivityTypeDefinition[]
).sort((a, b) => a.sortOrder - b.sortOrder);

/** Includes previously offered types so saved activities retain their details and edit forms. */
export const savedActivityTypeDefinitions = [
  ...platformActivityTypes,
  ...([lunchOut, nightOut, gaming, celebration] as unknown as ActivityTypeDefinition[]),
];

// Core fields shared by every activity type (mirrors public.activities constraints).
export const locationSchema = z.object({
  kind: z.enum(['office', 'venue', 'online', 'tbd']),
  name: z.string().max(120).optional(),
  address: z.string().max(200).optional(),
  url: z.url().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const activityCoreSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().max(2000).optional(),
    typeId: z.uuid(),
    tribeId: z.uuid().optional(),
    visibility: z.enum(['organization', 'tribe', 'invite']),
    scheduleKind: z.enum(['fixed', 'flexible', 'open']),
    startsAt: z.date().optional(),
    endsAt: z.date().optional(),
    location: locationSchema,
    minParticipants: z.number().int().min(1),
    maxParticipants: z.number().int().min(1).nullable(),
    joinPolicy: z.enum(['open', 'approval', 'invite']),
    waitlistEnabled: z.boolean(),
  })
  .refine((a) => a.scheduleKind !== 'fixed' || a.startsAt, { path: ['startsAt'], message: 'required' })
  .refine((a) => !a.startsAt || !a.endsAt || a.endsAt >= a.startsAt, { path: ['endsAt'], message: 'before_start' })
  .refine((a) => a.maxParticipants === null || a.maxParticipants >= a.minParticipants, {
    path: ['maxParticipants'],
    message: 'below_min',
  })
  .refine((a) => a.visibility !== 'tribe' || a.tribeId, { path: ['tribeId'], message: 'required' });

export type ActivityCore = z.infer<typeof activityCoreSchema>;

export type { Database, Json, Tables, TablesInsert, Enums } from './database.types';

export { Constants as DatabaseConstants } from './database.types';
