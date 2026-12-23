import { isoToTeif } from "./dates";
import { divideRounded, formatMillimes } from "./decimal";
import { makeIssue, type IssueCode, type Params } from "./messages";
import { isGuideTaxId, isSchemaTaxId, repairTaxId } from "./tax-id";
import type {
  Address,
  CreditNoteInput,
  InvoiceInput,
  Issue,
  Lang,
  Party,
  Totals,
  VatRate,
} from "./types";
import { el, FORBIDDEN, toXml, type Element } from "./xml-write";

export interface CreateOptions {
  /** Language of the issues when the input is refused. Default: en. */
  lang?: Lang;
}

export interface Invoice {
  readonly totals: Totals;
  /** The TEIF 1.8.8 document, unsigned. */
  toXml(): string;
}

/** The input cannot make a correct invoice. `issues` lists every reason. */
export class InvoiceInputError extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => `${i.path}: ${i.message} ${i.fix}`).join("\n"));
    this.name = "InvoiceInputError";
  }
}

const VAT_RATES: readonly number[] = [0, 7, 13, 19];
/** The format allows 15 digits before the point; numbers stay exact below this. */
const MAX_MILLIMES = BigInt(Number.MAX_SAFE_INTEGER);

export function createInvoice(
  input: InvoiceInput,
  options: CreateOptions = {},
): Invoice {
  return build(input, undefined, options.lang ?? "en");
}

/** Amounts stay positive: the document type says it is a credit note. */
export function createCreditNote(
  input: CreditNoteInput,
  options: CreateOptions = {},
): Invoice {
  return build(input, input.corrects ?? "", options.lang ?? "en");
}

function build(
  input: InvoiceInput,
  corrects: string | undefined,
  lang: Lang,
): Invoice {
  const issues = validate(input, corrects, lang);
  if (issues.length > 0) throw new InvoiceInputError(issues);

  const nets = input.lines.map((line) =>
    divideRounded(
      BigInt(Math.round(line.qty * 1000)) * BigInt(line.price),
      1000n,
    ),
  );
  const bases = new Map<VatRate, bigint>();
  input.lines.forEach((line, i) => {
    bases.set(line.vat, (bases.get(line.vat) ?? 0n) + nets[i]!);
  });
  const vat = [...bases]
    .sort(([a], [b]) => b - a)
    .map(([rate, base]) => ({
      rate,
      base,
      amount: divideRounded(base * BigInt(rate), 100n),
    }));
  const net = sum(nets);
  const stamp = BigInt(input.stampDuty ?? 0);
  const tax = sum(vat.map((v) => v.amount)) + stamp;
  const total = net + tax;
  if (total > MAX_MILLIMES) {
    throw new InvoiceInputError([
      makeIssue("INPUT_AMOUNT", { path: "lines" }, {}, lang),
    ]);
  }

  // Taken now, so changing the input later cannot change the document.
  const xml = toXml(
    document(input, corrects, { nets, vat, net, stamp, tax, total }),
  );
  return {
    totals: {
      net: Number(net),
      vat: vat.map((v) => ({
        rate: v.rate,
        base: Number(v.base),
        amount: Number(v.amount),
      })),
      stampDuty: Number(stamp),
      total: Number(total),
    },
    toXml: () => xml,
  };
}

const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);

function validate(
  input: InvoiceInput,
  corrects: string | undefined,
  lang: Lang,
): Issue[] {
  const issues: Issue[] = [];
  const add = (
    code: IssueCode,
    path: string,
    value?: unknown,
    params?: Params,
  ) =>
    issues.push(
      makeIssue(
        code,
        { path, ...(value === undefined ? {} : { value: String(value) }) },
        params ?? {},
        lang,
      ),
    );
  const text = (path: string, value: unknown, max: number, required = true) => {
    if (value === undefined && !required) return;
    if (typeof value !== "string" || (required && value.trim() === "")) {
      add("INPUT_REQUIRED", path);
    } else if ([...value].length > max) {
      add("INPUT_TOO_LONG", path, value, { max });
    } else if (FORBIDDEN.test(value)) {
      add("INPUT_CHARACTERS", path);
    }
  };
  const address = (path: string, value: Address) => {
    text(`${path}.description`, value.description, 500, false);
    text(`${path}.street`, value.street, 35, false);
    text(`${path}.city`, value.city, 35, false);
    text(`${path}.postalCode`, value.postalCode, 17, false);
    if (describe(value) === "") add("INPUT_REQUIRED", `${path}.description`);
    if (!/^[A-Z]{2}$/.test(value.country ?? "TN")) {
      add("INPUT_COUNTRY", `${path}.country`, value.country);
    }
  };
  const party = (path: "seller" | "buyer", value: Party) => {
    if (!value) return add("INPUT_REQUIRED", path);
    text(`${path}.name`, value.name, 200);
    const [type, id] = identify(value);
    const accepted = path === "seller" ? isSchemaTaxId : isGuideTaxId;
    if (typeof id !== "string" || id === "") {
      add("INPUT_REQUIRED", `${path}.taxId`);
    } else if (type === "I-01" && !accepted(id)) {
      const repaired = repairTaxId(id);
      if (repaired && accepted(repaired)) {
        add("TAX_ID_SEPARATORS", `${path}.taxId`, id, { repaired });
      } else if (isGuideTaxId(repaired ?? id)) {
        add("TAX_ID_NOT_IN_SCHEMA", `${path}.taxId`, id);
      } else {
        add("TAX_ID_FORMAT", `${path}.taxId`, id);
      }
    } else if (type === "I-02" && !/^[0-9]{8}$/.test(id)) {
      add("CIN_FORMAT", `${path}.cin`, id);
    } else if (type === "I-03" && !/^[0-9]{9}$/.test(id)) {
      add("RESIDENCE_PERMIT_FORMAT", `${path}.residencePermit`, id);
    } else if (type === "I-04") {
      text(`${path}.foreignId`, id, 35);
    }
    if (value.address) address(`${path}.address`, value.address);
    else if (path === "seller") add("INPUT_REQUIRED", `${path}.address`);
  };
  const money = (path: string, value: unknown) => {
    if (!Number.isSafeInteger(value) || (value as number) < 0) {
      add("INPUT_AMOUNT", path, value);
    }
  };

  text("number", input.number, 70);
  if (corrects !== undefined) text("corrects", corrects, 200);
  if (!isoToTeif(String(input.issued)))
    add("INPUT_DATE", "issued", input.issued);
  if (input.due !== undefined) {
    if (!isoToTeif(String(input.due))) add("INPUT_DATE", "due", input.due);
    else if (input.due < input.issued) add("INPUT_DUE_EARLY", "due", input.due);
  }
  party("seller", input.seller);
  party("buyer", input.buyer);
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    add("INPUT_REQUIRED", "lines");
  } else {
    input.lines.forEach((line, i) => {
      const path = `lines[${i}]`;
      text(`${path}.code`, line.code ?? String(i + 1), 35);
      text(`${path}.label`, line.label, 500);
      text(`${path}.unit`, line.unit ?? "UNIT", 8);
      const milli = line.qty * 1000;
      const fine =
        Math.abs(milli - Math.round(milli)) <= 1e-6 * Math.max(1, line.qty);
      if (
        !(line.qty > 0) ||
        !Number.isSafeInteger(Math.round(milli)) ||
        !fine
      ) {
        add("INPUT_QTY", `${path}.qty`, line.qty);
      }
      money(`${path}.price`, line.price);
      if (!VAT_RATES.includes(line.vat))
        add("INPUT_VAT", `${path}.vat`, line.vat);
    });
  }
  if (input.stampDuty !== undefined) money("stampDuty", input.stampDuty);
  return issues;
}

function identify(party: Party): [type: string, id: string] {
  if ("cin" in party) return ["I-02", party.cin];
  if ("residencePermit" in party) return ["I-03", party.residencePermit];
  if ("foreignId" in party) return ["I-04", party.foreignId];
  return ["I-01", party.taxId];
}

/** The format requires a description, so it falls back to the other parts. */
const describe = (a: Address) =>
  (
    a.description ?? [a.street, a.postalCode, a.city].filter(Boolean).join(" ")
  ).trim();

interface Amounts {
  nets: bigint[];
  vat: { rate: VatRate; base: bigint; amount: bigint }[];
  net: bigint;
  stamp: bigint;
  tax: bigint;
  total: bigint;
}

function document(
  input: InvoiceInput,
  corrects: string | undefined,
  amounts: Amounts,
): Element {
  const { seller, buyer } = input;
  const vatBase = sum(amounts.vat.map((v) => v.base));
  const date = (code: string, iso: string) =>
    el("DateText", { functionCode: code, format: "ddMMyy" }, isoToTeif(iso)!);
  const id = (name: string, party: Party) => {
    const [type, value] = identify(party);
    return el(name, { type }, value);
  };
  const optional = (name: string, value: string | undefined) =>
    value ? el(name, {}, value) : undefined;
  const partner = (code: string, party: Party) => {
    const person =
      (party.kind ??
        ("cin" in party || "residencePermit" in party
          ? "person"
          : "company")) === "person";
    const a = party.address;
    return el("PartnerDetails", { functionCode: code }, [
      el("Nad", {}, [
        id("PartnerIdentifier", party),
        el(
          "PartnerName",
          { nameType: person ? "Physical" : "Qualification" },
          party.name,
        ),
        a &&
          el("PartnerAdresses", { lang: "fr" }, [
            el("AdressDescription", {}, describe(a)),
            optional("Street", a.street),
            optional("CityName", a.city),
            optional("PostalCode", a.postalCode),
            el("Country", { codeList: "ISO_3166-1" }, a.country ?? "TN"),
          ]),
      ]),
    ]);
  };
  const moa = (code: string, millimes: bigint) =>
    el("Moa", { currencyCodeList: "ISO_4217", amountTypeCode: code }, [
      el("Amount", { currencyIdentifier: "TND" }, formatMillimes(millimes)),
    ]);
  const amount = (code: string, millimes: bigint) =>
    el("AmountDetails", {}, [moa(code, millimes)]);
  const tax = (rate: number, code = "I-1602", name = "TVA"): Element[] => [
    el("TaxTypeName", { code }, name),
    el("TaxDetails", {}, [el("TaxRate", {}, String(rate))]),
  ];

  return el("TEIF", { version: "1.8.8", controlingAgency: "TTN" }, [
    el("InvoiceHeader", {}, [
      id("MessageSenderIdentifier", seller),
      id("MessageRecieverIdentifier", buyer),
    ]),
    el("InvoiceBody", {}, [
      el("Bgm", {}, [
        el("DocumentIdentifier", {}, input.number),
        corrects === undefined
          ? el("DocumentType", { code: "I-11" }, "Facture")
          : el("DocumentType", { code: "I-12" }, "Facture d'avoir"),
        corrects === undefined
          ? undefined
          : el("DocumentReferences", {}, [
              el("DocumentReference", {}, [
                el("Reference", { refID: "I-89" }, corrects),
              ]),
            ]),
      ]),
      el("Dtm", {}, [
        date("I-31", input.issued),
        input.due ? date("I-32", input.due) : undefined,
      ]),
      el("PartnerSection", {}, [
        partner("I-62", seller),
        partner("I-64", buyer),
      ]),
      el(
        "LinSection",
        {},
        input.lines.map((line, i) =>
          el("Lin", {}, [
            el("ItemIdentifier", {}, String(i + 1)),
            el("LinImd", { lang: "fr" }, [
              el("ItemCode", {}, line.code ?? String(i + 1)),
              el("ItemDescription", {}, line.label),
            ]),
            el("LinQty", {}, [
              el(
                "Quantity",
                { measurementUnit: line.unit ?? "UNIT" },
                formatMillimes(BigInt(Math.round(line.qty * 1000))),
              ),
            ]),
            el("LinTax", {}, tax(line.vat)),
            el("LinMoa", {}, [
              el("MoaDetails", {}, [moa("I-183", BigInt(line.price))]),
              el("MoaDetails", {}, [moa("I-171", amounts.nets[i]!)]),
            ]),
          ]),
        ),
      ),
      el("InvoiceMoa", {}, [
        amount("I-176", amounts.net),
        amount("I-182", vatBase),
        amount("I-181", amounts.tax),
        amount("I-180", amounts.total),
      ]),
      el("InvoiceTax", {}, [
        ...amounts.vat.map((v) =>
          el("InvoiceTaxDetails", {}, [
            el("Tax", {}, tax(v.rate)),
            amount("I-177", v.base),
            amount("I-178", v.amount),
          ]),
        ),
        amounts.stamp > 0n
          ? el("InvoiceTaxDetails", {}, [
              el("Tax", {}, tax(0, "I-1601", "Droit de timbre")),
              amount("I-178", amounts.stamp),
            ])
          : undefined,
      ]),
    ]),
  ]);
}
