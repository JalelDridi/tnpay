import { describe, expect, it } from "vitest";
import { check, createInvoice, tnd } from "./index";
import { MESSAGES } from "./messages";

const clean = createInvoice({
  number: "2026-0042",
  issued: "2026-12-23",
  seller: {
    taxId: "1234567XAM000",
    name: "Studio Exemple",
    address: { city: "Bizerte" },
  },
  buyer: { taxId: "7654321YAM000", name: "Société Exemple" },
  lines: [{ label: "Site web", qty: 1, price: tnd(1650), vat: 19 }],
  stampDuty: tnd(1),
}).toXml();

/** The clean file with one change. Fails when the text to change is absent. */
const change = (from: string | RegExp, to: string, xml = clean) => {
  const changed = xml.replace(from, to);
  expect(changed).not.toBe(xml);
  return changed;
};
const codes = (xml: string) => check(xml).map((i) => i.code);
const PAYMENT = (inner: string) =>
  change(
    "<LinSection>",
    `<PytSection><PytSectionDetails>${inner}</PytSectionDetails></PytSection><LinSection>`,
  );
const ISSUED = ">231226</DateText>";
const nested = (depth: number) =>
  "<SubLin>".repeat(depth) + "</SubLin>".repeat(depth);

/** One file for each code that check() can report, and nothing else in it. */
const CASES: Record<string, string> = {
  FILE_EMPTY: " \n",
  FILE_TOO_LARGE: clean + " ".repeat(5_000_000),
  XML_MALFORMED: change("</InvoiceBody>", ""),
  XML_DOCTYPE: change("<TEIF", '<!DOCTYPE TEIF [<!ENTITY a "b">]><TEIF'),
  XML_TOO_DEEP: change("</Lin>", `${nested(20_000)}</Lin>`),
  ENCODING: change('encoding="UTF-8"', 'encoding="ISO-8859-1"'),
  NOT_TEIF: "<Invoice/>",
  NAMESPACE: change("<TEIF ", '<TEIF xmlns="urn:x" '),
  SIGNED_FILE: change(
    "</TEIF>",
    '<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"/></TEIF>',
  ),
  ELEMENT_UNKNOWN: change("<LinSection>", "<Total>1</Total><LinSection>"),
  ELEMENT_MISSING: change(/<LinQty>[^]*<\/LinQty>/, ""),
  ELEMENT_ORDER: change(
    /(<ItemCode>.*<\/ItemCode>)\s*(<ItemDescription>.*<\/ItemDescription>)/,
    "$2$1",
  ),
  ELEMENT_REPEATED: change(
    "<ItemCode>1</ItemCode>",
    "<ItemCode>1</ItemCode><ItemCode>2</ItemCode>",
  ),
  TEXT_UNEXPECTED: change("<Bgm>", "<Bgm>hello"),
  ATTRIBUTE_UNKNOWN: change("<Bgm>", '<Bgm id="1">'),
  ATTRIBUTE_MISSING: change(' controlingAgency="TTN"', ""),
  VALUE_EMPTY: change(">2026-0042<", "><"),
  VALUE_TOO_LONG: change(">2026-0042<", `>${"9".repeat(71)}<`),
  VALUE_NOT_ALLOWED: change('code="I-11"', 'code="I-99"'),
  AMOUNT_FORMAT: change(/(I-182">\s*<Amount[^>]*>)1650.000/, "$11650,000"),
  TAX_ID_SEPARATORS: change(/(I-62[^]*?)1234567XAM000/, "$11234567x/A/M/000"),
  TAX_ID_NOT_IN_SCHEMA: change("1234567XAM000", "1234567XAE001"),
  TAX_ID_FORMAT: change("1234567XAM000", "1234567IAM000"),
  PARTNER_TAX_ID: change(/(I-64[^]*?)7654321YAM000/, "$17654321"),
  CIN_FORMAT: change('"I-01">1234567XAM000', '"I-02">1234567'),
  RESIDENCE_PERMIT_FORMAT: change('"I-01">1234567XAM000', '"I-03">12345678'),
  PAYMENT_CODE: PAYMENT(
    "<PytPai><PaiConditionCode>I-121</PaiConditionCode><PaiMeansCode>I-138</PaiMeansCode></PytPai>",
  ),
  DATE_FORMAT: change(ISSUED, ">20261223</DateText>"),
  DATE_IMPOSSIBLE: change(ISSUED, ">310226</DateText>"),
  PERIOD_REVERSED: change(
    "</Dtm>",
    '<DateText functionCode="I-36" format="ddMMyy-ddMMyy">311226-011226</DateText></Dtm>',
  ),
  RATE_NOT_NUMBER: change(/(<LinTax>[^]*?<TaxRate>)19/, "$119%"),
  AMOUNTS_SWAPPED: change(
    /(<InvoiceTax>[^]*?)1650.000([^]*?)313.500/,
    "$1313.500$21650.000",
  ),
  TAX_MISMATCH: change(/(<InvoiceTax>[^]*?)1650.000/, "$11600.000"),
  TOTAL_MISMATCH: change("1964.500", "1964.000"),
  NET_MISMATCH: change(
    /(<LinMoa>[^]*?)1650.000([^]*?)1650.000/,
    "$11650.000$21600.000",
  ),
  NO_ISSUE_DATE: change('functionCode="I-31"', 'functionCode="I-33"'),
  NO_SELLER: change('functionCode="I-62"', 'functionCode="I-65"'),
  NO_BUYER: change('functionCode="I-64"', 'functionCode="I-65"'),
  NO_TOTAL: change("I-180", "I-173"),
};

describe("check", () => {
  it("finds nothing in a correct file", () => {
    expect(check(clean)).toEqual([]);
  });

  it("has a case for every code", () => {
    const expected = Object.keys(MESSAGES).filter(
      (c) => !c.startsWith("INPUT_"),
    );
    expect(Object.keys(CASES).sort()).toEqual(expected.sort());
  });

  it.each(Object.entries(CASES))("reports %s, alone", (code, xml) => {
    for (const lang of ["en", "fr"] as const) {
      const issues = check(xml, { lang });
      expect(issues.map((i) => i.code)).toEqual([code]);
      const { message, fix, path } = issues[0]!;
      expect(path).toMatch(/^\//);
      expect(message + fix).not.toContain("undefined");
      expect(message).toMatch(/[.:!?]$/);
      expect(fix).toMatch(/\.$/);
    }
  });

  it("says the same thing differently in each language", () => {
    for (const xml of Object.values(CASES)) {
      const [en] = check(xml);
      const [fr] = check(xml, { lang: "fr" });
      expect(fr!.message).not.toBe(en!.message);
      expect(fr!.fix).not.toBe(en!.fix);
    }
  });

  it("reports everything at once, in file order, with positions", () => {
    let xml = change('controlingAgency="TTN"', 'controlingAgency="X"');
    xml = change(ISSUED, ">20261223</DateText>", xml);
    xml = change("1964.500", "1", xml);
    const issues = check(xml);
    expect(issues.map((i) => i.code)).toEqual([
      "VALUE_NOT_ALLOWED",
      "DATE_FORMAT",
      "TOTAL_MISMATCH",
    ]);
    const date = issues[1]!;
    const written = xml.split("\n")[date.line! - 1]!;
    expect(written.slice(date.column! - 1)).toMatch(/^DateText/);
    expect(date).toMatchObject({
      path: "/TEIF/InvoiceBody/Dtm/DateText",
      value: "20261223",
      fix: "Write 231226.",
    });
  });

  it("accepts a BOM, comments, CDATA and a schema location", () => {
    let xml = change("<Bgm>", "<!-- note --><Bgm>");
    xml = change(">Site web<", "><![CDATA[Site & web]]><", xml);
    xml = change(
      "<TEIF ",
      '<TEIF xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="teif.xsd" ',
      xml,
    );
    expect(check(`\uFEFF${xml}`)).toEqual([]);
  });

  it("refuses xsi:type and prefixed elements, as the schema does", () => {
    const xsi = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
    expect(codes(change("<Bgm>", `<Bgm ${xsi} xsi:type="X">`))).toEqual([
      "ATTRIBUTE_UNKNOWN",
    ]);
    expect(codes(change("<Dtm>", '<Dtm><t:Note xmlns:t="urn:t"/>'))).toEqual([
      "NAMESPACE",
    ]);
  });

  it("explains the mistake when amounts are swapped but the base is rounded", () => {
    // 342.860 at 12% was worked out from a price that included the tax.
    let xml = change(/(<InvoiceTax>[^]*?<TaxRate>)19/, "$112");
    xml = change(
      /(<InvoiceTax>[^]*?)1650.000([^]*?)313.500/,
      "$1342.860$22857.140",
      xml,
    );
    expect(codes(xml)).toContain("AMOUNTS_SWAPPED");
  });

  it("refuses half of a character pair", () => {
    const xml = change(">Site web<", ">Site \uD800<");
    const line = xml.split("\n").findIndex((l) => l.includes("Site")) + 1;
    const [issue, ...others] = check(xml);
    expect(issue).toMatchObject({ code: "XML_MALFORMED", line });
    expect(others).toEqual([]);
  });

  it("cuts long values and never throws on rubbish", () => {
    const [issue] = check(change(">231226<", `>${"9".repeat(200)}<`));
    expect([...issue!.value!]).toHaveLength(100);
    for (const text of [
      "<",
      "<a",
      "a",
      "<a>&b;</a>",
      "\u0000",
      "<a/><b/>",
      "{}",
    ]) {
      expect(check(text)).toHaveLength(1);
    }
    expect(check(undefined as unknown as string)).toHaveLength(1);
  });
});
