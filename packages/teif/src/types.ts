export type Lang = "en" | "fr";
export type Severity = "error" | "warning";

export interface Issue {
  /** Stable and language-independent: branch on this, not on the message. */
  code: string;
  severity: Severity;
  /** Where it is: /TEIF/InvoiceBody/Bgm in a file, lines[0].qty in input. */
  path: string;
  line?: number;
  column?: number;
  /** The offending value, cut at 100 characters. */
  value?: string;
  message: string;
  fix: string;
}

export type VatRate = 0 | 7 | 13 | 19;

export interface Address {
  description?: string;
  /** At most 35 characters, a limit of the format. */
  street?: string;
  city?: string;
  postalCode?: string;
  /** Two ISO letters. Default: TN. */
  country?: string;
}

type Identity =
  | { taxId: string }
  | { cin: string }
  | { residencePermit: string }
  | { foreignId: string };

export type Party = Identity & {
  name: string;
  /** Default: person for a CIN or residence permit, company otherwise. */
  kind?: "company" | "person";
  address?: Address;
};

export interface InvoiceLine {
  /** Your item code. Default: the line number. */
  code?: string;
  label: string;
  /** At most 3 decimals. */
  qty: number;
  /** Default: UNIT. */
  unit?: string;
  /** Unit price before tax, in millimes: tnd(12.5). */
  price: number;
  vat: VatRate;
}

export interface InvoiceInput {
  number: string;
  /** YYYY-MM-DD */
  issued: string;
  /** YYYY-MM-DD */
  due?: string;
  seller: Party & { address: Address };
  buyer: Party;
  lines: InvoiceLine[];
  /** In millimes. Never added for you. */
  stampDuty?: number;
}

export interface CreditNoteInput extends InvoiceInput {
  /** Number of the invoice being corrected. */
  corrects: string;
}

/** Every amount is in millimes. */
export interface Totals {
  net: number;
  vat: { rate: VatRate; base: number; amount: number }[];
  stampDuty: number;
  total: number;
}
