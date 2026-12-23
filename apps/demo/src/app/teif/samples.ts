import { createInvoice, tnd } from "@tnpay/teif";

/** Invented companies and numbers. */
export const CLEAN = createInvoice({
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
  stampDuty: tnd(1),
}).toXml();

/** The same invoice with a badly written tax number and date, and with the
 * taxable amount and the VAT swapped. */
export const MISTAKES = CLEAN.replace(
  /(I-62[^]*?)1234567XAM000/,
  "$11234567X/A/M/000",
)
  .replace(">231226<", ">20261223<")
  .replace(
    /(<InvoiceTax>[^]*?)1650\.000([^]*?)313\.500/,
    "$1313.500$21650.000",
  );
