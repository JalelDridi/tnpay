# @tnpay/teif

Create and check Tunisian electronic invoices in TypeScript. TEIF is the XML format of El Fatoora, the platform run by Tunisie TradeNet (TTN).

**Try it:** [tnpay-demo.vercel.app/teif](https://tnpay-demo.vercel.app/teif) checks a file in your browser, without uploading it.

```bash
pnpm add @tnpay/teif
```

## Create an invoice

```ts
import { createInvoice, tnd } from "@tnpay/teif";

const invoice = createInvoice({
  number: "2026-0042",
  issued: "2026-12-23",
  seller: {
    taxId: "1234567XAM000",
    name: "Studio Exemple",
    address: { street: "1 rue de l'Exemple", city: "Bizerte" },
  },
  buyer: { taxId: "7654321YAM000", name: "Société Exemple" },
  lines: [
    { label: "Site web", qty: 1, price: tnd(1200), vat: 19 },
    { label: "Maintenance", qty: 3, price: tnd(150), vat: 19 },
  ],
  stampDuty: tnd(1), // never added for you
});

invoice.totals.total; // 1964500 millimes, so 1964.500 DT
invoice.toXml(); // unsigned TEIF 1.8.8
```

- Amounts are whole millimes. Each line, then the VAT of each rate, is rounded half up to a millime.
- A customer can have a `taxId`, `cin`, `residencePermit` or `foreignId`.
- `createCreditNote({ ...input, corrects: "2026-0039" })` makes a credit note.
- Input that cannot make a correct invoice throws `InvoiceInputError`, with every reason in `issues`.

## Check a file

```ts
import { check } from "@tnpay/teif";

for (const issue of check(xml, { lang: "fr" })) {
  console.log(issue.severity, issue.line, issue.message, issue.fix);
}
// error 13 La date « 20261223 » ne correspond pas à son format, ddMMyy. Écrivez 231226.
```

`check()` reports everything at once, in French or English, and never throws because of a file's content. Each issue has a stable `code`, a `path`, a `line` and a `column`.

- **Error:** the official schema or the TEIF guide refuses this, or the file cannot be checked.
- **Warning:** the file may pass, but something looks wrong. The schema accepts a file where the taxable amount and the VAT are swapped; `check()` points it out.

It covers the structure, tax numbers, codes, dates, rates and totals.

## What it does not do

- Sign, send, or check a signed file. Check the invoice before you sign it.
- Add discounts, or taxes other than VAT and stamp duty, when creating an invoice.
- Promise acceptance. An empty list means no problems were found; only TTN decides.

## Where the rules come from

This is an independent project, not affiliated with TTN.

The rules follow the TEIF 1.8.8 schema as republished by [ayoubgaouet/tn-einvoice-validator](https://github.com/ayoubgaouet/tn-einvoice-validator) (MIT), and the TEIF guide V2.0 as that project describes it. Neither was obtained from TTN directly. CI compares `check()` with the answers of the reference Java validator that project recorded for its 49 unsigned sample files: nothing Java refuses is accepted here.

To be confirmed with TTN: whether 1.8.8 is still the current version, and that credit notes use positive amounts.

Node 20+, browsers and edge runtimes. ESM and CommonJS. MIT.
