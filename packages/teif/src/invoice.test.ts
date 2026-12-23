import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  check,
  createCreditNote,
  createInvoice,
  InvoiceInputError,
  tnd,
  type InvoiceInput,
  type VatRate,
} from "./index";

export const sample: InvoiceInput = {
  number: "2026-0042",
  issued: "2026-12-23",
  due: "2027-01-22",
  seller: {
    taxId: "1234567XAM000",
    name: "Studio Exemple",
    address: {
      street: "1 rue de l'Exemple",
      city: "Bizerte",
      postalCode: "7000",
    },
  },
  buyer: { taxId: "7654321YAM000", name: "Société Exemple" },
  lines: [
    { label: "Site web", qty: 1, price: tnd(1200), vat: 19 },
    { label: "Maintenance", qty: 3, price: tnd(150), vat: 19 },
  ],
  stampDuty: tnd(1),
};

const codesOf = (change: Partial<InvoiceInput>) => {
  try {
    createInvoice({ ...sample, ...change });
    return [];
  } catch (error) {
    if (!(error instanceof InvoiceInputError)) throw error;
    return error.issues.map((i) => `${i.path} ${i.code}`);
  }
};

describe("createInvoice", () => {
  it("adds up the totals in millimes", () => {
    expect(createInvoice(sample).totals).toEqual({
      net: 1_650_000,
      vat: [{ rate: 19, base: 1_650_000, amount: 313_500 }],
      stampDuty: 1_000,
      total: 1_964_500,
    });
  });

  it("writes the document", () => {
    expect(createInvoice(sample).toXml()).toMatchSnapshot();
  });

  it("writes a credit note that names the invoice it corrects", () => {
    const xml = createCreditNote({ ...sample, corrects: "2026-0039" }).toXml();
    expect(xml).toContain('<DocumentType code="I-12">');
    expect(xml).toContain('<Reference refID="I-89">2026-0039</Reference>');
    expect(xml).toMatchSnapshot();
    expect(check(xml)).toEqual([]);
    expect(() => createCreditNote({ ...sample, corrects: "" })).toThrow(
      InvoiceInputError,
    );
  });

  it.each([
    [0.1, 3_000, 300],
    [33.333, 5, 167], // 166.665
    [0.001, 499, 0], // 0.499
    [0.5, 1, 1], // 0.5 rounds up
    [1.005, 1_000, 1_005],
  ])("%d × %d millimes is %d", (qty, price, net) => {
    const lines = [{ label: "x", qty, price, vat: 0 as const }];
    expect(createInvoice({ ...sample, lines }).totals.net).toBe(net);
  });

  it("keeps names intact and refuses control characters", () => {
    const name = 'Café & <Frères> "الياسمين" 🌿';
    const buyer = { taxId: "7654321YAM000", name };
    const xml = createInvoice({ ...sample, buyer }).toXml();
    expect(xml).toContain("Café &amp; &lt;Frères&gt; &quot;الياسمين&quot; 🌿");
    expect(check(xml)).toEqual([]);
    expect(codesOf({ number: "A\u0000B" })).toEqual([
      "number INPUT_CHARACTERS",
    ]);
    expect(codesOf({ number: "A\uD800" })).toEqual(["number INPUT_CHARACTERS"]);
  });

  it("does not change after the input changes", () => {
    const input = structuredClone(sample);
    const invoice = createInvoice(input);
    const before = invoice.toXml();
    input.number = "other";
    expect(invoice.toXml()).toBe(before);
  });

  it("accepts every kind of customer", () => {
    const buyers: [InvoiceInput["buyer"], string, string][] = [
      [{ cin: "01234567", name: "A" }, 'type="I-02"', "Physical"],
      [{ residencePermit: "012345678", name: "A" }, 'type="I-03"', "Physical"],
      [{ foreignId: "FR-1", name: "A" }, 'type="I-04"', "Qualification"],
      [{ taxId: "1234567XFM000", name: "A" }, 'type="I-01"', "Qualification"],
      [
        { taxId: "1234567XAE001", name: "A", kind: "person" },
        "I-01",
        "Physical",
      ],
    ];
    for (const [buyer, type, nameType] of buyers) {
      const xml = createInvoice({ ...sample, buyer }).toXml();
      expect(xml).toContain(type);
      expect(xml).toMatch(new RegExp(`I-64[^]*nameType="${nameType}"`));
      expect(check(xml)).toEqual([]);
    }
  });

  it("lists every reason at once", () => {
    const line = sample.lines[0]!;
    expect(
      codesOf({
        number: " ",
        issued: "2026-02-30",
        seller: {
          ...sample.seller,
          taxId: "1234567X/A/M/000",
          name: "x".repeat(201),
        },
        buyer: { cin: "123", name: "A" },
        stampDuty: 0.5,
        lines: [
          { ...line, qty: 0 },
          { ...line, qty: 1.0005 },
          { ...line, price: -1 },
          { ...line, vat: 18 as VatRate },
        ],
      }),
    ).toEqual([
      "number INPUT_REQUIRED",
      "issued INPUT_DATE",
      "seller.name INPUT_TOO_LONG",
      "seller.taxId TAX_ID_SEPARATORS",
      "buyer.cin CIN_FORMAT",
      "lines[0].qty INPUT_QTY",
      "lines[1].qty INPUT_QTY",
      "lines[2].price INPUT_AMOUNT",
      "lines[3].vat INPUT_VAT",
      "stampDuty INPUT_AMOUNT",
    ]);
  });

  it("refuses the rest of the bad input", () => {
    const { seller } = sample;
    const where = (address: object) =>
      codesOf({ seller: { ...seller, address } });
    expect(codesOf({ lines: [] })).toEqual(["lines INPUT_REQUIRED"]);
    expect(codesOf({ due: "2026-12-01" })).toEqual(["due INPUT_DUE_EARLY"]);
    expect(codesOf({ due: "soon" })).toEqual(["due INPUT_DATE"]);
    expect(where({})).toEqual(["seller.address.description INPUT_REQUIRED"]);
    expect(where({ city: "Paris", country: "France" })).toEqual([
      "seller.address.country INPUT_COUNTRY",
    ]);
    expect(codesOf({ seller: { ...seller, taxId: "1234567XFM000" } })).toEqual([
      "seller.taxId TAX_ID_NOT_IN_SCHEMA",
    ]);
    expect(codesOf({ buyer: { taxId: "123", name: "A" } })).toEqual([
      "buyer.taxId TAX_ID_FORMAT",
    ]);
    expect(codesOf({ buyer: { residencePermit: "1", name: "A" } })).toEqual([
      "buyer.residencePermit RESIDENCE_PERMIT_FORMAT",
    ]);
    const huge = {
      label: "x",
      qty: 1000,
      price: Number.MAX_SAFE_INTEGER,
      vat: 0 as const,
    };
    expect(codesOf({ lines: [huge] })).toEqual(["lines INPUT_AMOUNT"]);
  });

  it("explains the refusal in French", () => {
    expect(() =>
      createInvoice({ ...sample, lines: [] }, { lang: "fr" }),
    ).toThrow("Ce champ est obligatoire.");
  });

  it("always makes a file its own checker finds nothing in", () => {
    const text = (max: number) =>
      fc
        .string({ unit: "grapheme", minLength: 1, maxLength: max })
        .filter((s) => s.trim() !== "" && [...s].length <= max)
        // eslint-disable-next-line no-control-regex
        .filter((s) => !/[\u0000-\u001F\uFFFE\uFFFF]/.test(s));
    const line = fc.record({
      label: text(40),
      qty: fc.integer({ min: 1, max: 5_000_000 }).map((n) => n / 1000),
      price: fc.integer({ min: 0, max: 100_000_000 }),
      vat: fc.constantFrom<VatRate>(0, 7, 13, 19),
    });
    fc.assert(
      fc.property(
        text(20),
        fc.array(line, { minLength: 1, maxLength: 8 }),
        fc.integer({ min: 0, max: 5_000 }),
        (number, lines, stampDuty) => {
          const invoice = createInvoice({
            ...sample,
            number,
            lines,
            stampDuty,
          });
          const { net, vat, total } = invoice.totals;
          const taxes = vat.reduce((sum, v) => sum + v.amount, 0);
          expect(total).toBe(net + taxes + stampDuty);
          expect(check(invoice.toXml())).toEqual([]);
        },
      ),
      { numRuns: 200 },
    );
  });
});
