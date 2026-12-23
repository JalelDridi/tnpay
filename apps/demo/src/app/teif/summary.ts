import type { Issue } from "@tnpay/teif";

export type Field =
  "seller" | "buyer" | "date" | "net" | "base" | "vat" | "stamp" | "total";
export interface Row {
  field: Field;
  value: string;
  rate?: string;
}
export interface Summary {
  number: string;
  rows: Row[];
}

const BLAMES: Record<string, Field[]> = {
  AMOUNTS_SWAPPED: ["base", "vat"],
  TAX_MISMATCH: ["base", "vat"],
  TOTAL_MISMATCH: ["total"],
  NET_MISMATCH: ["net"],
};

export const isBlamed = (row: Row, issues: Issue[]) =>
  issues.some(
    (issue) =>
      BLAMES[issue.code]?.includes(row.field) ||
      (issue.value !== undefined && issue.value === row.value),
  );

/** The main fields, as far as they can be read. Browser only. */
export function summarize(xml: string): Summary | undefined {
  const file = new DOMParser().parseFromString(xml, "application/xml");
  if (file.querySelector("parsererror") || !file.querySelector("TEIF")) return;
  const text = (selector: string, from: ParentNode = file) =>
    from.querySelector(selector)?.textContent?.trim() || undefined;
  const party = (...codes: string[]) => {
    for (const code of codes) {
      const partner = file.querySelector(
        `PartnerDetails[functionCode="${code}"]`,
      );
      if (partner) return text("PartnerIdentifier", partner);
    }
  };
  const amount = (code: string, from: ParentNode | null) =>
    from ? text(`Moa[amountTypeCode="${code}"] > Amount`, from) : undefined;

  const rows: Row[] = [];
  const add = (field: Field, value: string | undefined, rate?: string) => {
    if (value) rows.push({ field, value, ...(rate ? { rate } : {}) });
  };
  const totals = file.querySelector("InvoiceMoa");
  add("seller", party("I-62", "I-63"));
  add("buyer", party("I-64", "I-61"));
  add("date", text('DateText[functionCode="I-31"]'));
  add("net", amount("I-176", totals));
  for (const tax of file.querySelectorAll("InvoiceTaxDetails")) {
    const code = tax.querySelector("TaxTypeName")?.getAttribute("code");
    if (code === "I-1602") {
      add("base", amount("I-177", tax));
      add("vat", amount("I-178", tax), text("TaxRate", tax));
    } else if (code === "I-1601") {
      add("stamp", amount("I-178", tax));
    }
  }
  add("total", amount("I-180", totals));
  return { number: text("DocumentIdentifier") ?? "", rows };
}
