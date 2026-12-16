import type { BuildingBill } from './bill-model';
import type { BuildingDetails } from './building';
import { ipsAccount, ipsQrPayload, mod97Reference, periodLabel, renderBillHtml, renderBillsHtml } from './bill-document';

const details = {
  legal_name: 'SZ Test 24', street: 'Durmitorska 24', postal_code: '34000', city: 'Kragujevac', pib: '115833421',
  registration_number: '18455951', identification_mark: 'PU Test', bank_accounts: '200-0810000018126-85',
  payment_code: '189', manager: 'Test Manager',
} as BuildingDetails;

const bill = {
  id: 'bill-1', invoice_number: '2420261143', payment_reference: '582420261143', period: '2026-11-01',
  recipient_name: 'Test Owner A, Test Owner B', recipient_address: 'Durmitorska 24/43, 34000 Kragujevac',
  issued_on: '2026-11-27', due_on: '2026-12-08', supplied_on: '2026-11-27',
  lines: [{ label: 'Investiciono održavanje', quantity: 90, unit: 'M2', price: 7, amount: 630 }],
  subtotal: 3415.04, previous_debt: 2483.04, total: 5898.08,
  apartment_id: 'apt-43', organization_id: 'org', created_at: '2026-11-27T00:00:00Z', paid_at: null,
} satisfies BuildingBill;

test('model 97 check digits match the sample invoice', () => {
  expect(mod97Reference('1126216597')).toBe('841126216597');
  expect(mod97Reference('2420261143')).toBe('582420261143');
});

test('bank accounts are expanded to the 18-digit IPS form', () => {
  expect(ipsAccount('200-0810000018126-85')).toBe('200081000001812685');
  expect(ipsAccount('160-5100-12')).toBe('160000000000510012');
});

test('the IPS QR payload follows the NBS format', () => {
  const payload = ipsQrPayload({
    account: '200-0810000018126-85', recipient: 'SZ Test 24', amount: 5898.08, payer: 'Test Owner',
    paymentCode: '189', purpose: 'Račun period: Novembar 2026', reference: '841126216597',
  });
  expect(payload.startsWith('K:PR|V:01|C:1|R:200081000001812685|N:SZ Test 24|I:RSD5898,08|')).toBe(true);
  expect(payload).toContain('|SF:189|');
  expect(payload).toContain('|RO:97841126216597');
});

test('periods print as Serbian month and year', () => {
  expect(periodLabel('2026-11-01')).toBe('Novembar 2026');
  expect(periodLabel('2027-01-01')).toBe('Januar 2027');
});

test('the invoice escapes names and carries the fixed sections', async () => {
  const html = await renderBillHtml({ ...bill, recipient_name: 'A & <B>' }, details);
  expect(html).toContain('A &amp; &lt;B&gt;');
  expect(html).not.toContain('<B>');
  for (const text of ['Račun - Obračun', 'Faktura broj', '2420261143', '582420261143', 'DUG', 'UKUPNO', '5,898.08',
    'S poštovanjem,', 'Test Manager', 'poreski obveznik nije u sistemu PDV-a', 'Novembar 2026', '<svg']) {
    expect(html).toContain(text);
  }
});

test('several bills print one per page', async () => {
  const html = await renderBillsHtml([bill, { ...bill, id: 'bill-2' }], details);
  expect(html.match(/class="page"/g)).toHaveLength(2);
});
