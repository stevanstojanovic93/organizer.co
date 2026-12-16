# Building bill generation — design

Date: 2026-12-16 · Branch: `codex/building-issue-reports` · Status: draft for approval

## Intent

The building manager (organization owner of SZ Durmitorska 24) issues a monthly
invoice ("Račun – Obračun") for every apartment for the **previous month**.
Today this is done by hand. The app already holds the building's legal data
(Building details and contacts), so it should produce these invoices, remember
them, and carry unpaid debt into the next month automatically.

Once a month the manager pulls the bank statement, matches payments by
"poziv na broj" and marks each bill paid or unpaid in the app.

## Goals

- Owner keeps an **apartment register**: one row per apartment with the legal
  owner name(s), apartment area and parking area.
- Owner picks a month (default: previous month), enters the six service prices
  plus any custom services, presses **Generate** and gets one saved bill per
  apartment.
- Every amount is computed in the database and frozen at generation.
- **DUG** is filled automatically from the apartment's most recent earlier
  bill (its UKUPNO if unpaid, else 0); for an apartment's first bill an
  optional opening debt is used.
- Owner marks each bill paid / unpaid.
- Any saved bill prints / saves as PDF in the attached layout, including the
  payment slip and an NBS IPS QR code.

## Non-goals (this iteration)

- Real bills in residents' "My bills" (stays mock; follow-up).
- Linking app members to apartments.
- Partial payments, bank-statement import, emailing / pushing bills.
- VAT: the building is not in the VAT system; VAT columns print 0.00.

## Anti-goals

- Totals that depend on which device generated them.
- Anyone but the owner creating bills, editing the register or changing paid
  status; anyone but owner/admin reading bills.
- Two bills for one apartment in one month; DUG counted twice.
- Real residents' names committed to the repository (seed data stays out of
  git; the register is filled through the app).

## Constraints

- Lives at `/admin?section=generate` (rename the existing placeholder section
  `generateBills` → `generate`; building org only). Owner and admin can view;
  only the owner can act.
- Building org id is the fixed `01a24000-0000-7000-8000-000000000024`.
- Access via RLS / security-definer RPCs, covered by pgTAP.
- Generated types in `packages/schemas` remain the client contract.
- UI strings in `en` and `sr-Latn`; the printed invoice is always Serbian
  (Latin).
- UI follows AGENTS.md (divided `Card` titles, shared `Button`, `gap-6`).

## Approaches considered

- **A. Bills computed in a DB function, PDF rendered on device (chosen).**
  One RPC computes and stores all bills for a month; the app renders a stored
  bill to HTML and prints it with `expo-print` (web: browser Save as PDF;
  native: PDF + share sheet). Trusted and reprintable; layout may differ
  slightly between print engines.
- **B. Same RPC, PDF built by an edge function.** Identical PDFs and
  downloadable files, but much more layout work and another deployed
  function. Can be adopted later without data changes.
- **C. Compute in the client.** Rejected: device-dependent totals, debt rule
  not enforceable.

## Data changes

### Building details (new columns, edited in Building details and contacts)

| Column | Notes |
|---|---|
| `registration_number` | Matični broj, 8 digits or empty |
| `identification_mark` | "Identifikaciona oznaka lica", text ≤ 120 |
| `payment_code` | Šifra plaćanja, 3 digits, default `189` |

Already present: `legal_name`, `pib`, `street`, `postal_code`, `city`,
`manager`, `bank_accounts`.

### New table `building_apartments` (the register)

- `organization_id`, `number` (int, 1–999, unique per org) — the apartment
  number from the address "Durmitorska 24/43"
- `owner_name` text ≤ 200 — legal owner(s) exactly as printed, e.g.
  "Stojanović Stevan, Snežana" or "Garić Invest DOO"
- `area_m2` numeric > 0, `parking_area_m2` numeric ≥ 0 or null (no garage)
- `active` boolean default true (excluded from generation when false)
- Owner: full CRUD; admin: read.

This replaces the earlier idea of residents entering parking area on their
own profile; the register is the single billing source and the owner
maintains it (agreed: the owner must be able to correct areas).

### New table `building_bills`

One row per apartment per month, all values frozen:

- `id`, `organization_id`, `apartment_id`, `period` (first day of month)
- `invoice_number` — street number digits + `YYYY` + `MM` + apartment number,
  e.g. 24 / Nov 2026 / apt 43 → `2420261143`. Unique per org.
- `payment_reference` — model 97: two ISO 7064 mod 97-10 check digits +
  `invoice_number`. Printed as "Poziv na broj" and used in the QR code.
- `recipient_name`, `recipient_address` (snapshot from register + details)
- `issued_on`, `due_on`, `supplied_on`
- `lines` jsonb `[{ label, quantity, unit, price, amount }]`
- `subtotal`, `previous_debt`, `total` numeric(12,2)
- `paid_at` timestamptz null (null = unpaid), `created_at`
- Unique `(organization_id, apartment_id, period)`

### New table `building_bill_opening_debts`

`apartment_id` → `amount`. Owner-managed; used only when the apartment has no
earlier bill.

## Services

Six standard services, prices entered per month:

| Label (sr) | Quantity | Unit |
|---|---|---|
| Investiciono održavanje | apartment area | M2 |
| Tekuće održavanje | 1 | KOM |
| Naknada za upravljanje | 1 | KOM |
| Garaža - tekuće održavanje | 1 | KOM |
| Garaža - investiciono održavanje | parking area | KOM (as on sample) |
| Zajednička potrošnja | 1 | KOM |

Garage lines are skipped for apartments without a parking area.

**Custom services:** the owner can add extra lines for the month — label,
unit, price, quantity basis (1, apartment area, or parking area) and which
apartments it applies to (all by default, or a selected subset — a one-off
charge is a line applied to a single apartment). Decided by the user.

Amount = quantity × price rounded to 2 decimals. The form pre-fills prices
and custom lines from the most recently generated month.

## RPCs

- `generate_building_bills(p_period, p_services jsonb, p_issued_on, p_due_on)`
  — owner only. Refuses if the month already has bills. For each active
  apartment: lines, subtotal; previous_debt from the apartment's most recent
  earlier bill (its `total` if unpaid, else 0), else opening debt, else 0;
  total = subtotal + previous_debt. Inserts and returns the bills.
- `delete_building_bills(p_period)` — owner only; allowed only for the latest
  generated month. UI asks for confirmation.
- `set_building_bill_paid(p_bill_id, p_paid)` — owner only. Later bills stay
  frozen; the UI shows a warning on a later bill whose DUG came from a bill
  now marked paid.

## The generate page (`/admin?section=generate`)

1. **Month** picker, default previous month.
2. **Services** card: six labelled price inputs (RSD), custom service lines
   (add / remove), issue date (default today), due date (default +11 days).
3. **Generate** (owner only); disabled when the month already has bills.
4. **Bills for the month**: per apartment — number, owner name, invoice
   number, total, Paid toggle, Print/PDF; warning badge per the rule above;
   "Print all" (one invoice per page); "Delete month" for the latest month.
5. **Apartments** card (or sub-section): register list with add / edit
   (number, owner name, areas, active) and opening debt.

## The printed invoice

As in the attached sample:

- Left: legal name, street, postal code + city, PIB, Matični broj, Račun,
  Identifikaciona oznaka lica. Centre: "Račun - Obračun".
- Right: Faktura broj, Datum izdavanja, Datum valute, Datum prometa, Mesto
  izdavanja (city), Period ("Novembar 2026"). No Prostor kod.
- Recipient: owner name, "street/apartment", postal code + city.
- Notes: "*poreski obveznik nije u sistemu PDV-a", "*ovaj račun je punovažan
  bez pečata i potpisa".
- Table: Usluga, Količina, J.M., Cena, Osnovica, Stopa, PDV, Iznos.
- Totals: RSD, DUG, UKUPNO. Then "S poštovanjem," and the manager's name.
- Payment slip ("Nalog za uplatu" / "Izveštaj o uplati") with payer, purpose
  "Račun period: <Mesec YYYY>", recipient, šifra, RSD, account, model 97,
  poziv na broj, and an NBS IPS QR code for UKUPNO.

## Calls made by Claude (check these)

- Six standard services; extras via custom lines.
- Poziv na broj = model 97 check digits + invoice number.
- DUG from the most recent earlier bill, not strictly last month.
- Only the latest month can be deleted and regenerated.
- Register replaces the resident-entered parking area.
- Due date default issue + 11 days (from the sample).

## Left to the builder

- Invoice HTML/CSS, QR library, component split, query keys, file names.
- Whether "Print all" is one document or sequential prints.
