import QRCode from 'qrcode';

import { billLines, type BuildingBill } from './bill-model';
import type { BuildingDetails } from './building';

type InvoiceDetails = Pick<BuildingDetails, 'legal_name' | 'street' | 'postal_code' | 'city' | 'pib'
  | 'registration_number' | 'identification_mark' | 'bank_accounts' | 'payment_code' | 'manager'>;
type InvoiceBill = Pick<BuildingBill, 'invoice_number' | 'payment_reference' | 'period' | 'recipient_name'
  | 'recipient_address' | 'issued_on' | 'due_on' | 'supplied_on' | 'lines' | 'subtotal' | 'previous_debt' | 'total'>;

const months = ['Januar', 'Februar', 'Mart', 'April', 'Maj', 'Jun', 'Jul', 'Avgust', 'Septembar', 'Oktobar',
  'Novembar', 'Decembar'];

/** ISO 7064 MOD 97-10 check digits followed by the number (model 97). */
export function mod97Reference(number: string) {
  const check = 98n - ((BigInt(number) * 100n) % 97n);
  return check.toString().padStart(2, '0') + number;
}

/** The first account in free text, e.g. "200-0810000018126-85". */
export function firstAccount(text: string) {
  return text.match(/\d{3}-\d{1,13}-\d{2}/)?.[0] ?? '';
}

/** Expands "bank-number-control" to the 18-digit form used by NBS IPS QR. */
export function ipsAccount(account: string) {
  const [bank = '', number = '', control = ''] = account.split('-');
  return bank + number.padStart(13, '0') + control;
}

export function ipsQrPayload({ account, recipient, amount, payer, paymentCode, purpose, reference }: {
  account: string; recipient: string; amount: number; payer: string; paymentCode: string; purpose: string; reference: string;
}) {
  const clean = (value: string, max: number) => value.replace(/[|\r\n]+/g, ' ').trim().slice(0, max);
  return [
    'K:PR', 'V:01', 'C:1',
    `R:${ipsAccount(account)}`,
    `N:${clean(recipient, 70)}`,
    `I:RSD${amount.toFixed(2).replace('.', ',')}`,
    `P:${clean(payer, 70)}`,
    `SF:${paymentCode}`,
    `S:${clean(purpose, 35)}`,
    `RO:97${reference}`,
  ].join('|');
}

export function periodLabel(period: string) {
  const [year, month] = period.split('-').map(Number);
  return `${months[(month ?? 1) - 1]} ${year}`;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char
));
const dateLabel = (date: string) => date.split('-').reverse().join('.') ;
const money = (value: number) => Number(value).toFixed(2);
const grouped = (value: number) => Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const styles = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "DejaVu Sans", Helvetica, Arial, sans-serif; color: #000; font-size: 12px; }
  .page { min-height: 270mm; display: flex; flex-direction: column; page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .head { display: flex; justify-content: space-between; gap: 16px; }
  .issuer p, .recipient p { margin: 2px 0; }
  .issuer .name { font-weight: 700; font-size: 16px; margin-bottom: 10px; }
  .issuer .gap { margin-top: 10px; }
  .title { align-self: center; font-weight: 700; font-size: 15px; white-space: nowrap; }
  .meta { border-collapse: collapse; }
  .meta th { text-align: right; padding: 1px 12px 1px 0; }
  .meta td { text-align: right; font-weight: 700; }
  .recipient { text-align: right; margin: 14px 0 0 auto; font-size: 14px; }
  .recipient .name { font-weight: 700; font-size: 15px; }
  .notes { font-style: italic; margin: 18px 0 4px; }
  .notes p { margin: 2px 0; }
  table.lines { width: 100%; border-collapse: collapse; }
  table.lines thead th { background: #eee; border-top: 2px solid #000; padding: 3px 4px; text-align: right; }
  table.lines thead th:first-child, table.lines td:first-child { text-align: left; }
  table.lines td { padding: 4px; text-align: right; }
  table.lines .unit { font-size: 10px; text-align: center; }
  .totals { margin-left: auto; border-collapse: collapse; margin-top: 6px; }
  .totals th { text-align: right; font-weight: 400; padding: 4px 8px; }
  .totals td { background: #eee; text-align: right; font-weight: 700; padding: 4px 6px; min-width: 110px; }
  .totals .grand th, .totals .grand td { font-size: 14px; }
  .greeting { margin-top: 22px; }
  .greeting p { margin: 2px 0; }
  .spacer { flex: 1; }
  .slip { border-top: 1px dotted #bbb; display: grid; grid-template-columns: 2fr 1fr; gap: 0 16px; padding-top: 10px; font-size: 11px; }
  .slip h3 { font-weight: 400; font-size: 12px; text-align: center; margin: 0 0 8px; }
  .slip .right { border-left: 1px dotted #bbb; padding-left: 12px; }
  .slip .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; }
  .slip label { display: block; font-size: 10px; margin-bottom: 2px; }
  .slip .box { background: #f1f1f1; padding: 4px 6px; min-height: 22px; }
  .slip .tall { min-height: 48px; }
  .slip .row { display: flex; gap: 6px; }
  .slip .row > div { flex: 1; }
  .slip .narrow { flex: 0 0 70px !important; }
  .slip .qr { width: 110px; height: 110px; }
  .slip .bold { font-weight: 700; }
`;

async function billPage(bill: InvoiceBill, details: InvoiceDetails) {
  const account = firstAccount(details.bank_accounts);
  const period = periodLabel(bill.period);
  const purpose = `Račun period: ${period}`;
  const location = [details.postal_code, details.city].filter(Boolean).join(' ');
  const [recipientStreet = bill.recipient_address, recipientCity = ''] = bill.recipient_address.split(', ');
  const payer = `${bill.recipient_name}, ${bill.recipient_address.replace(/, \d{5} /, ', ')}`;
  const qr = await QRCode.toString(ipsQrPayload({
    account, recipient: details.legal_name || details.street, amount: Number(bill.total), payer,
    paymentCode: details.payment_code, purpose, reference: bill.payment_reference,
  }), { type: 'svg', errorCorrectionLevel: 'M', margin: 0 });
  const e = escapeHtml;
  const lineRows = billLines(bill).map((line) => `
    <tr><td>${e(line.label)}</td><td>${e(String(line.quantity))}</td><td class="unit">${e(line.unit)}</td>
    <td>${money(line.price)}</td><td>${money(line.amount)}</td><td>0.00</td><td>0.00</td><td>${money(line.amount)}</td></tr>`).join('');
  const slipFields = `
    <div class="row"><div class="narrow"><label>Šifra:</label><div class="box">${e(details.payment_code)}</div></div>
      <div class="narrow"><label>Valuta:</label><div class="box">RSD</div></div>
      <div><label>Iznos:</label><div class="box"></div></div></div>
    <label>Račun primaoca:</label><div class="box">${e(account)}</div>
    <div class="row"><div class="narrow"><label>Model:</label><div class="box">97</div></div>
      <div><label>Poziv na broj:</label><div class="box bold">${e(bill.payment_reference)}</div></div></div>`;

  return `
  <section class="page">
    <div class="head">
      <div class="issuer">
        <p class="name">${e(details.legal_name || details.street)}</p>
        <p>${e(details.street)}</p>
        <p>${e(location)}</p>
        <p class="gap">PIB: ${e(details.pib)}</p>
        ${details.registration_number ? `<p>Matični broj: ${e(details.registration_number)}</p>` : ''}
        <p>Račun: ${e(account)}</p>
        ${details.identification_mark ? `<p>Identifikaciona oznaka lica: ${e(details.identification_mark)}</p>` : ''}
      </div>
      <div class="title">Račun - Obračun</div>
      <div>
        <table class="meta">
          <tr><th>Faktura broj:</th><td>${e(bill.invoice_number)}</td></tr>
          <tr><th>Datum izdavanja:</th><td>${dateLabel(bill.issued_on)}</td></tr>
          <tr><th>Datum valute:</th><td>${dateLabel(bill.due_on)}</td></tr>
          <tr><th>Datum prometa:</th><td>${dateLabel(bill.supplied_on)}</td></tr>
          <tr><th>Mesto izdavanja:</th><td>${e(details.city)}</td></tr>
          <tr><th>Period:</th><td>${e(period)}</td></tr>
        </table>
        <div class="recipient">
          <p class="name">${e(bill.recipient_name)}</p>
          <p>${e(recipientStreet)}</p>
          <p>${e(recipientCity)}</p>
        </div>
      </div>
    </div>
    <div class="notes">
      <p>*poreski obveznik nije u sistemu PDV-a</p>
      <p>*ovaj račun je punovažan bez pečata i potpisa</p>
    </div>
    <table class="lines">
      <thead><tr><th>Usluga</th><th>Količina</th><th>J.M.</th><th>Cena</th><th>Osnovica</th><th>Stopa</th><th>PDV</th><th>Iznos</th></tr></thead>
      <tbody>${lineRows}</tbody>
    </table>
    <table class="totals">
      <tr><th>RSD</th><td>${money(bill.subtotal)}</td></tr>
      <tr><th>DUG:</th><td>${money(bill.previous_debt)}</td></tr>
      <tr class="grand"><th>UKUPNO:</th><td>${grouped(bill.total)}</td></tr>
    </table>
    <div class="greeting">
      <p>S poštovanjem,</p>
      ${details.manager ? `<p>${e(details.manager)}</p>` : ''}
    </div>
    <div class="spacer"></div>
    <div class="slip">
      <div>
        <h3>Nalog za uplatu</h3>
        <div class="grid">
          <div>
            <label>Uplatilac:</label><div class="box tall">${e(payer)}</div>
            <label>Svrha uplate:</label><div class="box tall">${e(purpose)}</div>
            <label>Primalac:</label>
            <div class="box tall">${e(details.legal_name || details.street)}<br>${e(details.street)}<br>${e(location)}<br>PIB: ${e(details.pib)}</div>
          </div>
          <div>${slipFields}<div class="qr">${qr}</div></div>
        </div>
      </div>
      <div class="right">
        <h3>Izveštaj o uplati</h3>
        ${slipFields}
        <label>Uplatilac:</label><div class="box tall">${e(payer)}</div>
        <label>Svrha uplate:</label><div class="box">${e(purpose)}</div>
      </div>
    </div>
  </section>`;
}

function document(pages: string[]) {
  return `<!DOCTYPE html><html lang="sr-Latn"><head><meta charset="utf-8"><title>Račun</title><style>${styles}</style></head>
<body>${pages.join('')}</body></html>`;
}

export async function renderBillHtml(bill: InvoiceBill, details: InvoiceDetails) {
  return document([await billPage(bill, details)]);
}

export async function renderBillsHtml(bills: InvoiceBill[], details: InvoiceDetails) {
  return document(await Promise.all(bills.map((bill) => billPage(bill, details))));
}
