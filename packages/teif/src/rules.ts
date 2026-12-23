import { isoToTeif, isRealDate } from "./dates";
import { divideRounded, formatUnits, parseDecimal, SCALE } from "./decimal";
import type { Report } from "./structure";
import { isGuideTaxId, isSchemaTaxId, repairTaxId } from "./tax-id";
import type { Node } from "./xml-read";

const attribute = (node: Node, name: string) =>
  node.attributes.find((a) => a.uri === "" && a.name === name)?.value;

/** Every node reached by these names, one level each. */
const at = (node: Node, ...names: string[]): Node[] =>
  names.reduce<Node[]>(
    (nodes, name) =>
      nodes.flatMap((n) => n.children.filter((c) => c.name === name)),
    [node],
  );

function each(node: Node, visit: (node: Node) => void) {
  visit(node);
  for (const child of node.children) each(child, visit);
}

export function checkRules(root: Node, report: Report): void {
  checkIdentifiers(root, report);
  each(root, (node) => checkNode(node, report));
  checkTotals(root, report);
  checkEssentials(root, report);
}

function checkIdentifiers(root: Node, report: Report) {
  for (const node of at(root, "InvoiceHeader", "MessageSenderIdentifier")) {
    checkSellerId(node, report);
  }
  const loose = at(root, "InvoiceHeader", "MessageRecieverIdentifier");
  for (const partner of at(
    root,
    "InvoiceBody",
    "PartnerSection",
    "PartnerDetails",
  )) {
    const ids = at(partner, "Nad", "PartnerIdentifier");
    if (attribute(partner, "functionCode") === "I-62") {
      for (const id of ids) checkSellerId(id, report);
    } else {
      loose.push(...ids);
    }
  }
  for (const id of loose) {
    if (attribute(id, "type") === "I-01" && id.text && !isGuideTaxId(id.text)) {
      report("PARTNER_TAX_ID", id, id.text);
    }
  }
}

function checkSellerId(node: Node, report: Report) {
  const id = node.text;
  if (id === "") return; // Already reported as empty.
  switch (attribute(node, "type")) {
    case "I-01": {
      if (isSchemaTaxId(id)) return;
      const repaired = repairTaxId(id);
      if (repaired && isSchemaTaxId(repaired)) {
        report("TAX_ID_SEPARATORS", node, id, { repaired });
      } else if (isGuideTaxId(repaired ?? id)) {
        report("TAX_ID_NOT_IN_SCHEMA", node, id);
      } else {
        report("TAX_ID_FORMAT", node, id);
      }
      return;
    }
    case "I-02":
      if (!/^[0-9]{8}$/.test(id)) report("CIN_FORMAT", node, id);
      return;
    case "I-03":
      if (!/^[0-9]{9}$/.test(id)) report("RESIDENCE_PERMIT_FORMAT", node, id);
  }
}

const range = (prefix: string, to: number) =>
  Array.from({ length: to }, (_, i) => `I-${prefix}${i + 1}`);
const PAYMENT_CODES: Record<string, string[]> = {
  PaymentTearmsTypeCode: range("11", 7),
  PaiConditionCode: range("12", 4),
  PaiMeansCode: range("13", 7),
};

function checkNode(node: Node, report: Report) {
  const { name, text } = node;
  if (text === "") return; // Already reported when a value is needed.
  const codes = PAYMENT_CODES[name];
  if (codes && !codes.includes(text)) {
    report("PAYMENT_CODE", node, text, { name, allowed: codes.join(", ") });
  }
  if (
    (name === "TaxRate" || name === "Percentage") &&
    !/^-?[0-9]+(?:\.[0-9]+)?$/.test(text)
  ) {
    report("RATE_NOT_NUMBER", node, text, { name });
  }
  if (name === "DateText") checkDate(node, report);
}

const DATE_PATTERNS: Record<string, RegExp> = {
  ddMMyy: /^[0-9]{6}$/,
  ddMMyyHHmm: /^[0-9]{10}$/,
  "ddMMyy-ddMMyy": /^[0-9]{6}-[0-9]{6}$/,
};

/** Year, month, day as a sortable number, or undefined for an unreal date. */
function dayNumber(text: string): number | undefined {
  const [d, m, y] = [0, 2, 4].map((i) => Number(text.slice(i, i + 2)));
  return isRealDate(2000 + y!, m!, d!)
    ? y! * 10_000 + m! * 100 + d!
    : undefined;
}

function checkDate(node: Node, report: Report) {
  const { text } = node;
  const format = attribute(node, "format") ?? "";
  const pattern = DATE_PATTERNS[format];
  if (!pattern) return; // The format itself is already reported.
  if (!pattern.test(text)) {
    report("DATE_FORMAT", node, text, {
      format,
      repaired: (format === "ddMMyy" && repairDate(text)) || "",
    });
    return;
  }
  const first = dayNumber(text);
  const second = format === "ddMMyy-ddMMyy" ? dayNumber(text.slice(7)) : first;
  const timeIsReal =
    format !== "ddMMyyHHmm" ||
    (Number(text.slice(6, 8)) < 24 && Number(text.slice(8)) < 60);
  if (first === undefined || second === undefined || !timeIsReal) {
    report("DATE_IMPOSSIBLE", node, text);
  } else if (second < first) {
    report("PERIOD_REVERSED", node, text);
  }
}

/** Recognises 2026-12-23, 20261223 and 23/12/2026. */
function repairDate(text: string): string | undefined {
  const iso = /^(\d{4})[-/]?(\d{2})[-/]?(\d{2})$/.exec(text);
  if (iso) {
    const date = isoToTeif(`${iso[1]}-${iso[2]}-${iso[3]}`);
    if (date) return date;
  }
  const local = /^(\d{2})[-/.]?(\d{2})[-/.]?(\d{4})$/.exec(text);
  return local ? isoToTeif(`${local[3]}-${local[2]}-${local[1]}`) : undefined;
}

/** 0.001 dinar, in units of 0.00001. */
const TOLERANCE = 100n;
/** Files whose prices include tax round the base, so allow 0.010 here. */
const SWAP_TOLERANCE = 1000n;
const near = (a: bigint, b: bigint, tolerance = TOLERANCE) =>
  (a > b ? a - b : b - a) <= tolerance;

const taxOn = (amount: bigint, rate: bigint) =>
  divideRounded(amount * rate, SCALE * 100n);

/** The first amount of that type among these Moa elements. */
function amountOf(moas: Node[], code: string): bigint | undefined {
  const moa = moas.find((m) => attribute(m, "amountTypeCode") === code);
  const text = moa && at(moa, "Amount")[0]?.text;
  return text === undefined ? undefined : parseDecimal(text);
}

function checkTotals(root: Node, report: Report) {
  const body = at(root, "InvoiceBody")[0];
  const totals = body && at(body, "InvoiceMoa")[0];
  if (!body || !totals) return;
  const moas = at(totals, "AmountDetails", "Moa");
  const net = amountOf(moas, "I-176");
  const total = amountOf(moas, "I-180");

  const taxes: (bigint | undefined)[] = [];
  for (const details of at(body, "InvoiceTax", "InvoiceTaxDetails")) {
    const own = at(details, "AmountDetails", "Moa");
    const base = amountOf(own, "I-177");
    const tax = amountOf(own, "I-178");
    const rateText = at(details, "Tax", "TaxDetails", "TaxRate")[0]?.text ?? "";
    const rate = parseDecimal(rateText);
    const swapped =
      !!rate &&
      base !== undefined &&
      tax !== undefined &&
      !near(taxOn(base, rate), tax) &&
      near(taxOn(tax, rate), base, SWAP_TOLERANCE);
    // Use the real tax, so that one mistake is not reported twice.
    taxes.push(swapped ? base : tax);
    if (!rate || base === undefined || tax === undefined) continue;
    if (near(taxOn(base, rate), tax)) continue;
    const shown = {
      rate: rateText,
      base: formatUnits(base),
      tax: formatUnits(tax),
    };
    if (swapped) {
      report("AMOUNTS_SWAPPED", details, undefined, shown);
    } else {
      const expected = formatUnits(taxOn(base, rate));
      report("TAX_MISMATCH", details, undefined, { ...shown, expected });
    }
  }

  // Discounts and charges on the whole invoice change these sums.
  if (net === undefined || at(body, "InvoiceAlc").length > 0) return;

  if (total !== undefined && taxes.length > 0 && !taxes.includes(undefined)) {
    const expected = taxes.reduce<bigint>((sum, t) => sum + t!, net);
    if (!near(expected, total)) {
      report("TOTAL_MISMATCH", totals, undefined, {
        total: formatUnits(total),
        expected: formatUnits(expected),
      });
    }
  }

  const lines = at(body, "LinSection", "Lin");
  for (const code of ["I-171", "I-188"]) {
    const nets = lines.map((l) =>
      amountOf(at(l, "LinMoa", "MoaDetails", "Moa"), code),
    );
    if (nets.length === 0 || nets.includes(undefined)) continue;
    const expected = nets.reduce<bigint>((sum, n) => sum + n!, 0n);
    if (!near(expected, net)) {
      report("NET_MISMATCH", totals, undefined, {
        net: formatUnits(net),
        expected: formatUnits(expected),
      });
    }
    return;
  }
}

function checkEssentials(root: Node, report: Report) {
  const body = at(root, "InvoiceBody")[0];
  if (!body) return;
  const has = (nodes: Node[], name: string, ...codes: string[]) =>
    nodes.some((n) => codes.includes(attribute(n, name) ?? ""));
  const partners = at(body, "PartnerSection", "PartnerDetails");
  if (!has(at(body, "Dtm", "DateText"), "functionCode", "I-31")) {
    report("NO_ISSUE_DATE", body);
  }
  if (!has(partners, "functionCode", "I-62", "I-63")) report("NO_SELLER", body);
  if (!has(partners, "functionCode", "I-61", "I-64")) report("NO_BUYER", body);
  const moas = at(body, "InvoiceMoa", "AmountDetails", "Moa");
  if (!has(moas, "amountTypeCode", "I-180")) report("NO_TOTAL", body);
}
