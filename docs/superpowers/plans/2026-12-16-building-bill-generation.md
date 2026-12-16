# Building Bill Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the building owner keep an apartment register, generate one frozen monthly bill per apartment with automatic carried-over debt, mark bills paid, and print each bill as a PDF in the agreed Serbian layout.

**Architecture:** Postgres owns all money logic: register tables, a `building_bills` table and security-definer RPCs (`generate_building_bills`, `delete_building_bills`, `set_building_bill_paid`). The Expo app adds an admin section that calls those RPCs and renders a stored bill to HTML, printed via `expo-print`. Pure TS helpers (model 97, IPS QR payload, invoice HTML) are unit-tested with Jest.

**Tech Stack:** Supabase Postgres + pgTAP, Expo SDK 58 / Expo Router, TanStack Query, NativeWind, `@organizer/ui`, `expo-print`, `qrcode` (SVG string output), Jest (`jest-expo`).

**Spec:** `docs/superpowers/specs/2026-12-16-building-bill-generation-design.md`

## Global Constraints

- Building org id: `01a24000-0000-7000-8000-000000000024`.
- Route: `/admin?section=generate` (rename section key `generateBills` → `generate`, building org only).
- Owner can act; owner and admin can read; members and others see nothing.
- Invoice number: street number digits + `YYYY` + `MM` + apartment number (e.g. `2420261143`).
- Poziv na broj: ISO 7064 MOD 97-10 check digits + invoice number (`98 - (n*100 mod 97)`, two digits); model `97`. Verified: `1126216597` → `84`.
- Money: numeric, amounts = round(quantity × price, 2).
- Default month = previous month; default due date = issue date + 11 days; default payment code `189`.
- Printed invoice always in Serbian Latin; UI strings in both `en` and `sr-Latn`.
- No real residents' names in committed files (tests use fake names).
- AGENTS.md UI rules: shared `Card` + `CardTitle divided`, shared `Button`, `gap-6` between field groups.
- Migrations: new files after `20261216150000_*`; regenerate types into `packages/schemas/src/database.types.ts` (`pnpm db:types`) after migrations apply locally.

## Review Focus

- Apartment with no parking area: garage lines omitted, not printed as 0 — tested in Task 2.
- Generating a month that already has bills: refused with a clear error, no partial inserts — tested in Task 2.
- Two unpaid months in a row: DUG = previous UKUPNO only (no double count) — tested in Task 2.
- Owner name / address containing `<`, `&` or quotes: escaped in the printed HTML — tested in Task 4.
- Inactive apartment or a custom line applied to selected apartments only: excluded / applied correctly — tested in Task 2.

---

### Task 1: Register schema (building details fields, apartments, opening debts)

**Files:**
- Create: `supabase/migrations/20261216160000_building_apartment_register.sql`
- Create: `supabase/tests/035_building_apartment_register.test.sql`

**Interfaces:**
- Produces:
  - `building_details` columns `registration_number text not null default ''` (check `^([0-9]{8})?$`), `identification_mark text not null default ''` (≤ 120), `payment_code text not null default '189'` (check `^[12][0-9]{2}$`); `grant update` on them to authenticated (existing admin-edit policy applies).
  - Table `public.building_apartments(id uuid pk default gen_random_uuid(), organization_id uuid not null references building_details(organization_id) on delete cascade, number int not null check (number between 1 and 999), owner_name text not null check (char_length(btrim(owner_name)) between 1 and 200), area_m2 numeric not null check (area_m2 > 0 and area_m2 < 100000 and scale(area_m2) <= 2), parking_area_m2 numeric check (parking_area_m2 > 0 and parking_area_m2 < 100000 and scale(parking_area_m2) <= 2), opening_debt numeric not null default 0 check (opening_debt >= 0 and scale(opening_debt) <= 2), active boolean not null default true, unique (organization_id, number))`. Opening debt lives on the apartment row (one column instead of the spec's separate table — same behaviour, simpler).
  - RLS: select for active owner/admin of the org; insert/update/delete for active owner only.

- [ ] **Step 1: Write failing pgTAP test `035_building_apartment_register.test.sql`** — fixture as in `034_building_issue_status.test.sql` (org, details, owner/admin/mem1). Assertions:
  - owner `lives_ok` inserting apartment 43 `('Test Owner A, Test Owner B', 90, 13)`.
  - owner `throws_ok` duplicate number 43 → `23505`.
  - owner `throws_ok` `area_m2 = 0` → `23514`.
  - admin `is(count(*), 1)` reads the register; admin insert affects 0 rows / throws `42501`.
  - mem1 `is(count(*), 0)` reading the register.
  - owner `lives_ok` update `building_details set registration_number = '18455951', payment_code = '189'`; `throws_ok` `registration_number = '123'` → `23514`.
- [ ] **Step 2: Run** `pnpm db:test` — expect 035 FAIL (relation does not exist).
- [ ] **Step 3: Write the migration** with the interfaces above.
- [ ] **Step 4: Apply and test** `supabase migration up && pnpm db:test` — expect all PASS.
- [ ] **Step 5: Commit** migration + test.

### Task 2: Bills table and RPCs

**Files:**
- Create: `supabase/migrations/20261216170000_building_bills.sql`
- Create: `supabase/tests/036_building_bills.test.sql`

**Interfaces:**
- Consumes: Task 1 tables/columns; existing `building_details(street, legal_name, postal_code, city)`.
- Produces:
  - `private.mod97_reference(p_number text) returns text` — returns two-digit check + `p_number`.
  - Table `public.building_bills(id uuid pk, organization_id uuid not null, apartment_id uuid not null references building_apartments on delete restrict, period date not null check (extract(day from period) = 1), invoice_number text not null, payment_reference text not null, recipient_name text not null, recipient_address text not null, issued_on date not null, due_on date not null, supplied_on date not null, lines jsonb not null, subtotal numeric(12,2) not null, previous_debt numeric(12,2) not null, total numeric(12,2) not null, paid_at timestamptz, created_at timestamptz not null default now(), unique (organization_id, apartment_id, period), unique (organization_id, invoice_number))`. RLS select for active owner/admin; no direct insert/update/delete grants.
  - `public.generate_building_bills(p_period date, p_services jsonb, p_issued_on date, p_due_on date) returns setof public.building_bills` — security definer, owner only (`42501`), `p_period` not first of month → `22023`, month already has bills → `23505`. `p_services` = `[{label text, unit text, price numeric, basis 'one'|'area'|'parking', apartment_ids uuid[] | null}]`; `apartment_ids null` = all. A line with basis `parking` is skipped for apartments with null `parking_area_m2`; a line with `apartment_ids` set applies only to those. `lines` stores `{label, quantity, unit, price, amount}`. previous_debt = most recent earlier bill of that apartment: its `total` if `paid_at is null`, else 0; no earlier bill → `opening_debt`. `supplied_on = p_issued_on`. recipient_address = `street || '/' || number || ', ' || postal_code || ' ' || city`. Only `active` apartments.
  - `public.delete_building_bills(p_period date) returns integer` — owner only; refuses (`22023`) unless `p_period` is the latest period with bills; returns deleted count.
  - `public.set_building_bill_paid(p_bill_id uuid, p_paid boolean) returns void` — owner only; sets `paid_at = case when p_paid then now() end`.

- [ ] **Step 1: Write failing pgTAP test `036_building_bills.test.sql`** — fixture: details street `'Durmitorska 24'`, city `'Kragujevac'`, postal `'34000'`; apartments 43 (area 90, parking 13, opening_debt 2483.04), 7 (area 50, no parking), 9 (inactive). Services (label / basis / price): Investiciono održavanje `area` 7.00, Tekuće održavanje `one` 808.36, Naknada za upravljanje `one` 600.00, Garaža - tekuće održavanje `parking_one` 248.73, Garaža - investiciono održavanje `parking` 2.15, Zajednička potrošnja `one` 1100.00, plus custom `'Čišćenje'` `one` 300 with `apartment_ids = [apt 7]`. Assertions:
  - `is(private.mod97_reference('1126216597'), '841126216597')`.
  - mem1 / admin `throws_ok` generate → `42501`.
  - owner generate Nov 2026 returns 2 rows (inactive excluded).
  - apt 43: `invoice_number = '2420261143'`, `subtotal = 3415.04`, `previous_debt = 2483.04`, `total = 5898.08`, `jsonb_array_length(lines) = 6`.
  - apt 7: no garage lines, includes `'Čišćenje'`, `previous_debt = 0`.
  - second generate for Nov → `23505`.
  - Dec 2026 generate with Nov unpaid: apt 43 `previous_debt = 5898.08` (not 5898.08 + 2483.04).
  - mark Dec apt 43 paid, generate Jan 2027: `previous_debt = 0`.
  - `delete_building_bills('2026-11-01')` → `22023` (not latest); delete Jan → returns 2.
  - admin can select bills; mem1 sees 0.
- [ ] **Step 2: Run** `pnpm db:test` — expect 036 FAIL.
- [ ] **Step 3: Write the migration.** Basis values are `one`, `area`, `parking` (quantity = parking area), `parking_one` (quantity 1, only with parking). Use `round(q * price, 2)`.
- [ ] **Step 4: Apply and test** `supabase migration up && pnpm db:test` — expect PASS.
- [ ] **Step 5: Regenerate types** `pnpm db:types`; check `building_bills`, `building_apartments` and the RPCs appear in `packages/schemas/src/database.types.ts`.
- [ ] **Step 6: Commit** migration, test, types.

### Task 3: Client data layer and Building details fields

**Files:**
- Create: `apps/mobile/src/lib/building-billing.ts`
- Modify: `apps/mobile/src/app/(app)/building/settings.tsx` (add Matični broj, Identifikaciona oznaka lica, Šifra plaćanja to `buildingFields`, with digit validation 8 / 3)
- Modify: `packages/i18n/locales/{en,sr-Latn}/common.json` (labels + errors)

**Interfaces:**
- Consumes: Task 2 types/RPCs.
- Produces (in `building-billing.ts`):
  - `type BuildingApartment = Tables<'building_apartments'>`, `type BuildingBill = Tables<'building_bills'>`, `type BillLine = { label: string; quantity: number; unit: string; price: number; amount: number }`, `type ServiceInput = { label: string; unit: string; price: number; basis: 'one' | 'area' | 'parking' | 'parking_one'; apartmentIds: string[] | null }`.
  - `STANDARD_SERVICES: readonly Omit<ServiceInput, 'price' | 'apartmentIds'>[]` — the six labels/units/bases from the spec, in printed order.
  - `useBuildingApartments()`, `useSaveBuildingApartment()` (upsert), `useDeleteBuildingApartment()`.
  - `useBuildingBills(period: string)` (`YYYY-MM-01`), `useLatestBillServices()` (standard-service prices from the most recent period's lines, matched by label, for pre-fill; custom lines are not pre-filled because their basis and apartment selection are not stored), `useGenerateBuildingBills()`, `useDeleteBuildingBills()`, `useSetBuildingBillPaid()`.
  - `previousMonth(now?: Date): string` → `YYYY-MM-01`.
- [ ] **Step 1: Failing Jest test** `apps/mobile/src/lib/building-billing.test.ts`: `previousMonth(new Date(2026, 11, 16)) === '2026-11-01'`; `previousMonth(new Date(2027, 0, 3)) === '2026-12-01'`; `STANDARD_SERVICES.length === 6`.
- [ ] **Step 2: Run** `pnpm --filter mobile test building-billing` — FAIL.
- [ ] **Step 3: Implement** the module (hooks follow `lib/building.ts` patterns: query keys prefixed `['building-billing', buildingOrgId]`, invalidate on mutation).
- [ ] **Step 4: Add the three settings fields**; run Jest + `npx tsc --noEmit` in `apps/mobile` — PASS.
- [ ] **Step 5: Commit.**

### Task 4: Invoice document (HTML, model 97, IPS QR)

**Files:**
- Create: `apps/mobile/src/lib/bill-document.ts`
- Create: `apps/mobile/src/lib/bill-document.test.ts`
- Modify: `apps/mobile/package.json` (`npx expo install expo-print`, `pnpm add qrcode @types/qrcode`)

**Interfaces:**
- Consumes: `BuildingBill`, `BillLine`, `BuildingDetails`.
- Produces:
  - `mod97Reference(number: string): string` (mirrors the SQL; used only for display checks).
  - `ipsQrPayload(input: { account: string; recipient: string; amount: number; payer: string; paymentCode: string; purpose: string; reference: string }): string` — format `K:PR|V:01|C:1|R:<18 digits>|N:<recipient ≤70>|I:RSD<amount with comma, 2 decimals>|P:<payer ≤70>|SF:<code>|S:<purpose ≤35>|RO:97<reference>`. Account `200-0810000018126-85` → `200081000001812685` (bank 3 + middle zero-padded to 13 + control 2).
  - `periodLabel(period: string): string` → `'Novembar 2026'` (Serbian month names, capitalised).
  - `renderBillHtml(bill: BuildingBill, details: BuildingDetails): Promise<string>` — full HTML page per the spec's "printed invoice" section, A4 `@page`, all text HTML-escaped, QR inlined as SVG.
  - `renderBillsHtml(bills, details): Promise<string>` — pages joined with `page-break-after: always`.
- [ ] **Step 1: Failing tests:** `mod97Reference('1126216597') === '841126216597'`; `ipsQrPayload({...sample, amount: 5898.08})` contains `'R:200081000001812685'`, `'I:RSD5898,08'`, `'SF:189'`, `'RO:97841126216597'`; `periodLabel('2026-11-01') === 'Novembar 2026'`; `renderBillHtml` with recipient `'A & <B>'` contains `'A &amp; &lt;B&gt;'` and contains `'Račun - Obračun'`, `'DUG'`, `'UKUPNO'`, `'S poštovanjem,'`, `'poreski obveznik nije u sistemu PDV-a'`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Numbers on the invoice use `toFixed(2)` in the table and `5,898.08`-style grouping only for UKUPNO, as on the sample.
- [ ] **Step 4: Run** Jest — PASS.
- [ ] **Step 5: Commit.**

### Task 5: Admin section — apartment register

**Files:**
- Modify: `apps/mobile/src/app/(app)/admin.tsx` (rename `generateBills` → `generate`; render `<BillGeneration />`)
- Create: `apps/mobile/src/components/bill-generation/apartment-register.tsx`
- Create: `apps/mobile/src/components/bill-generation/index.tsx` (exports `BillGeneration`, composes register now, generator in Task 6)
- Modify: `packages/i18n/locales/{en,sr-Latn}/settings.json` (rename key, register strings; remove `billGenerationUnavailable`)

**Interfaces:**
- Consumes: Task 3 hooks.
- Produces: `BillGeneration({ isOwner }: { isOwner: boolean })`.
- [ ] **Step 1: Rename section** and wire `BillGeneration`; `/admin?section=generate` renders it, old key gone.
- [ ] **Step 2: Register card:** list apartments by number (`NavigationRow`-style rows showing number, owner name, areas); owner-only add/edit form (number, owner name, area, parking area, opening debt, active) in a `Card` with `gap-6`; delete via `ConfirmButton` (destructiveOutline). Admin sees read-only.
- [ ] **Step 3: Verify** `npx tsc --noEmit`, then in the browser at `http://localhost:8081/admin?section=generate`: add, edit, delete an apartment as owner; screenshot.
- [ ] **Step 4: Commit.**

### Task 6: Admin section — generate, review, mark paid, print

**Files:**
- Create: `apps/mobile/src/components/bill-generation/bill-generator.tsx`
- Create: `apps/mobile/src/components/bill-generation/month-bills.tsx`
- Create: `apps/mobile/src/lib/print-bills.ts` (`printBills(html: string): Promise<void>` — web: `Print.printAsync({ html })`; native: `printToFileAsync` + `Sharing.shareAsync`; install `expo-sharing`)
- Modify: `apps/mobile/src/components/bill-generation/index.tsx`
- Modify: i18n `settings.json` (both locales)

**Interfaces:**
- Consumes: Tasks 3–4.
- Produces: none for later tasks.
- [ ] **Step 1: Month picker** (prev/next month buttons around the `periodLabel`, default `previousMonth()`), shared by generator and list.
- [ ] **Step 2: Generator card:** six price inputs pre-filled from `useLatestBillServices()`, custom lines (label, unit, price, basis, "all apartments" toggle or apartment multi-select), issue date (today), due date (+11 days), owner-only Generate button disabled when the month has bills; show RPC errors via `errorMessageKey`.
- [ ] **Step 3: Month bills card:** rows with apartment number, owner name, invoice number, total, Paid switch (`useSetBuildingBillPaid`), Print icon button; warning badge when `previous_debt > 0` and the previous bill is now paid; "Print all"; "Delete month" (`ConfirmButton`, only for the latest month).
- [ ] **Step 4: Verify** in the browser: generate a month with two test apartments, check totals against the spec sample (3,415.04 / 2,483.04 / 5,898.08), toggle paid, generate next month and confirm DUG, print one bill (browser print dialog shows the layout); screenshot. `npx tsc --noEmit` and Jest pass.
- [ ] **Step 5: Commit.**
