/**
 * The structure of an unsigned TEIF 1.8.8 file, written by hand from the
 * published schema. Children are listed in the order the format requires.
 */

export interface Value {
  min?: number;
  max?: number;
  oneOf?: readonly string[];
  amount?: true;
}
export interface Child {
  name: string;
  type: Type;
  required: boolean;
  many: boolean;
}
export interface Type {
  attributes: Record<string, Value & { required: boolean }>;
  /** Text content, or child elements, never both. */
  text?: Value;
  children?: Child[];
}

const upTo = (max: number): Value => ({ max });
const filled = (max: number): Value => ({ min: 1, max });
const oneOf = (...values: string[]): Value => ({ oneOf: values });
const codes = (prefix: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `I-${prefix}${from + i}`);

const must = (value: Value) => ({ ...value, required: true });
const may = (value: Value) => ({ ...value, required: false });
const LANG = { lang: may(oneOf("fr", "en", "ar", "or")) };

const text = (value: Value, attributes: Type["attributes"] = {}): Type => ({
  attributes,
  text: value,
});
/** "Name" is required once, "Name?" optional, "Name+" one or more, "Name*" any. */
const group = (
  children: Record<string, Type>,
  attributes: Type["attributes"] = {},
): Type => ({
  attributes,
  children: Object.entries(children).map(([key, type]) => ({
    name: key.replace(/[?+*]$/, ""),
    type,
    required: !/[?*]$/.test(key),
    many: /[+*]$/.test(key),
  })),
});

const IDENTIFIER = oneOf(...codes("0", 1, 4));
const REFERENCES = [...codes("8", 1, 9), "I-80"];

const dates = group({
  "DateText+": text(filled(20), {
    functionCode: must(oneOf(...codes("3", 1, 8))),
    format: must(oneOf("ddMMyy", "ddMMyyHHmm", "ddMMyy-ddMMyy")),
  }),
});
const reference = group({
  Reference: text(filled(200), {
    refID: must(oneOf(...REFERENCES, ...codes("81", 1, 7))),
  }),
  "ReferenceDate?": dates,
});
const freeText = group({
  "FreeTextDetail+": group(
    { "FreeTexts+": text(upTo(500)) },
    { subjectCode: must(oneOf(...codes("4", 1, 8))) },
  ),
});
const location = text(upTo(200), {
  functionCode: must(oneOf(...codes("5", 1, 9))),
});
const moa = group(
  {
    Amount: text({ amount: true }, { currencyIdentifier: must({}) }),
    "AmountDescription?": text(upTo(500), LANG),
  },
  {
    currencyCodeList: must(oneOf("ISO_4217")),
    amountTypeCode: must(oneOf(...codes("", 171, 188))),
  },
);
const amount = group({ Moa: moa, "RffDtm?": reference });
const tax = group({
  TaxTypeName: text(filled(200), {
    code: must(oneOf(...codes("16", 1, 9), "I-160", ...codes("160", 1, 3))),
  }),
  "TaxCategory?": text(upTo(6)),
  TaxDetails: group({
    TaxRate: text(filled(5)),
    "TaxRateBasis?": text(upTo(35)),
  }),
});
const taxDetails = group({ Tax: tax, "AmountDetails+": amount });
const allowance = group(
  {
    "AllowanceIdentifier?": text(upTo(35)),
    "SpecialServices?": text(upTo(200), LANG),
  },
  { allowanceCode: may(oneOf(...codes("15", 1, 5))) },
);
const country = (value: Value) =>
  text(value, { codeList: may(oneOf("ISO_3166-1")) });

const partner = group(
  {
    Nad: group({
      PartnerIdentifier: text(filled(35), { type: must(IDENTIFIER) }),
      "PartnerName?": text(upTo(200), {
        nameType: must(oneOf("Physical", "Qualification")),
      }),
      "PartnerAdresses*": group(
        {
          AdressDescription: text(upTo(500)),
          "Street?": text(upTo(35)),
          "CityName?": text(upTo(35)),
          "PostalCode?": text(upTo(17)),
          Country: country(filled(6)),
        },
        LANG,
      ),
    }),
    "Loc*": location,
    "RffSection*": reference,
    "CtaSection*": group({
      Contact: group(
        { ContactIdentifier: text(upTo(17)), ContactName: text(upTo(200)) },
        { functionCode: may(oneOf(...codes("9", 1, 4))) },
      ),
      "Communication?": group({
        ComMeansType: text(oneOf(...codes("10", 1, 4))),
        ComAdress: text(upTo(500)),
      }),
    }),
  },
  { functionCode: must(oneOf(...codes("6", 1, 8))) },
);

const payment = group({
  "Pyt?": group({
    PaymentTearmsTypeCode: text(filled(6)),
    "PaymentTearmsDescription?": text(upTo(500)),
  }),
  "PytDtm?": dates,
  "PytMoa?": moa,
  "PytPai?": group({
    PaiConditionCode: text(filled(6)),
    PaiMeansCode: text(filled(6)),
  }),
  "PytFii?": group(
    {
      "AccountHolder?": group({
        AccountNumber: text(filled(20)),
        "OwnerIdentifier?": text(upTo(70)),
      }),
      "InstitutionIdentification?": group(
        {
          "BranchIdentifier?": text(upTo(17)),
          "InstitutionName?": text(upTo(70)),
        },
        { nameCode: must(upTo(11)) },
      ),
      "Country?": country(upTo(6)),
    },
    { functionCode: must(oneOf(...codes("14", 1, 3))) },
  ),
});

const line = group({
  ItemIdentifier: text(filled(35)),
  LinImd: group(
    { ItemCode: text(filled(35)), ItemDescription: text(upTo(500)) },
    LANG,
  ),
  "LinApi?": group({
    "ApiDetails+": group(
      { ApiCode: text(upTo(50)), ApiDescription: text(upTo(500)) },
      LANG,
    ),
  }),
  LinQty: group({
    Quantity: text(filled(35), { measurementUnit: must(upTo(8)) }),
  }),
  "LinDtm?": dates,
  LinTax: tax,
  "LinAlc?": group({
    Alc: allowance,
    Pcd: group({
      Percentage: text(filled(5)),
      PercentageBasis: text(filled(35)),
    }),
    "Ftx?": freeText,
  }),
  LinMoa: group({ "MoaDetails+": amount }),
  "LinFtx?": freeText,
});
// Sub-lines are lines.
line.children!.push({
  name: "SubLin",
  type: line,
  required: false,
  many: true,
});

export const TEIF: Type = group(
  {
    InvoiceHeader: group({
      MessageSenderIdentifier: text(filled(35), { type: must(IDENTIFIER) }),
      MessageRecieverIdentifier: text(filled(35), { type: may(IDENTIFIER) }),
    }),
    InvoiceBody: group({
      Bgm: group({
        DocumentIdentifier: text(filled(70)),
        DocumentType: text(filled(35), {
          code: may(oneOf(...codes("1", 1, 6))),
        }),
        "DocumentReferences?": group({ "DocumentReference+": reference }),
      }),
      Dtm: dates,
      PartnerSection: group({ "PartnerDetails+": partner }),
      "LocSection?": group({ "LocDetails+": location }),
      "PytSection?": group({ "PytSectionDetails+": payment }),
      "Ftx?": freeText,
      "SpecialConditions?": group({ "SpecialCondition+": text(upTo(200)) }),
      LinSection: group({ "Lin+": line }),
      InvoiceMoa: group({ "AmountDetails+": amount }),
      InvoiceTax: group({ "InvoiceTaxDetails+": taxDetails }),
      "InvoiceAlc?": group({
        "AllowanceDetails+": group({
          Alc: allowance,
          Moa: moa,
          "Ftx?": freeText,
          "TaxAlc?": taxDetails,
        }),
      }),
    }),
    "AdditionnalDocuments?": group({
      AdditionnalDocumentIdentifier: text(upTo(35)),
      AdditionnalDocumentName: text(upTo(50)),
      AdditionnalDocumentDate: dates,
    }),
    "RefTtnVal?": group({
      ReferenceTTN: text(upTo(70), { refID: must(oneOf(...REFERENCES)) }),
      ReferenceCEV: text(upTo(4000)),
      ReferenceDate: dates,
    }),
  },
  {
    version: must(oneOf(...codes("", 1, 8).map((c) => `1.8.${c.slice(2)}`))),
    controlingAgency: must(oneOf("TTN", "Tunisie TradeNet")),
  },
);
