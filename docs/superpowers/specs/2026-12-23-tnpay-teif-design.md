# @tnpay/teif: create and check Tunisian e-invoices

Status: approved by Jalel on 23 December 2026. Visual version: https://claude.ai/artifact/9WdZ3C2j4aJyiKtHPYqSQB

## Why

- Jalel is looking for a full-stack or backend job. This must be something a recruiter can try in ten seconds and an engineer can respect in ten minutes.
- Tunisian companies must issue e-invoices in TEIF through El Fatoora (TTN). Press reports say penalties start in January 2028 (official text not read).
- npm searches on 23 December 2026 found one package covering TEIF (`omnitax-engines`, 148 downloads a month, no type declarations). France has several popular packages.

## Decided by Jalel (23 December 2026)

- Tunisia first. France may be version 2.
- Inside the tnpay repository, as `@tnpay/teif`.

## Goals

1. `createInvoice()` builds a correct TEIF 1.8.8 invoice or credit note from typed input.
2. `check()` lists every problem in a TEIF file at once, in French or English, with the fix.
3. A public web checker that never uploads the file.

## Not in version 1

Signing, signature verification, sending to TTN, PDF, Factur-X, Arabic messages, discounts, withholding tax, FODEC and other taxes, currencies other than TND, export invoices, a command-line tool. `check()` still accepts unsigned files that use these where the schema does.

## It fails if

- it says a file is fine when the reference Java validator rejects it;
- it promises acceptance by TTN, or suggests a link with TTN;
- an invoice leaves the browser.

## Approaches considered

|                                           | Trade-off                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| **A. Tunisia: create and check (chosen)** | Small and uncrowded. Says nothing about French rules yet.                |
| B. Tunisia and France                     | Better for Paris, but longer before anything can be shown.               |
| C. Sign and send as well                  | Blocked: needs an electronic certificate and a company account with TTN. |

## Sources and trust

- Schema: TEIF 1.8.8, read from `ayoubgaouet/tn-einvoice-validator` (MIT), which states its `.xsd11.xsd` files are TTN's originals. We have not obtained them from TTN. The README says so.
- Codes and rules the schema lacks: the same project's `Referentials.php` and README, which cite the TEIF V2.0 guide.
- Comparison files: that project's `tests/Fixtures`, including `java-parity.json` (captured verdicts of the Java validator). Never copy them into this repository: some come from TTN and some show what look like a real name and ID number. The comparison test downloads them from a pinned commit into a git-ignored cache. Credit the project in the README. Fixtures we commit are invented.
- Do not ship TTN's XSD files: their licence is unknown. Structure rules are written as TypeScript data.

## Public API

```ts
import { createInvoice, createCreditNote, check, tnd } from "@tnpay/teif";

const invoice = createInvoice({
  number: "2026-0042",
  issued: "2026-12-23", // YYYY-MM-DD
  due: "2027-01-22", // optional
  seller: { taxId: "1234567XAM000", name, address },
  buyer: { taxId: "7654321YAM000", name, address }, // or { cin } | { residencePermit } | { foreignId }
  lines: [
    {
      code: "WEB",
      label: "Site web",
      qty: 1,
      unit: "UNIT",
      price: tnd(1200),
      vat: 19,
    },
  ],
  stampDuty: tnd(1), // optional, never added silently
});
invoice.totals; // { net, vat: [{ rate, base, amount }], stampDuty, total } in millimes
invoice.toXml();

createCreditNote({ ...sameFields, corrects: "2026-0039" });

const issues = check(xml, { lang: "fr" }); // Issue[]; default "en"
```

```ts
interface Issue {
  code: string; // stable, e.g. "TAX_ID_FORMAT"
  severity: "error" | "warning";
  path: string; // /TEIF/InvoiceBody/Bgm/DocumentIdentifier
  line?: number;
  column?: number;
  value?: string; // the offending value, cut at 100 characters
  message: string;
  fix: string;
}
```

- An error means the reference validator or a cited rule rejects the file, or that we cannot check it. A warning means it may pass but looks wrong. A file is valid when no issue is an error.
- `check()` never throws on bad input. `createInvoice()` throws `InvoiceInputError` carrying all `issues` found.
- `kind: "company" | "person"` is optional on seller and buyer and sets `nameType` (`Qualification` or `Physical`). Default: person for `cin` and `residencePermit`, company otherwise.
- `address`: `{ description?, street?, city?, postalCode?, country }`, country as two ISO letters, default `TN`. The schema requires `AdressDescription`, so it falls back to street, postal code and city joined.

## Creating an invoice

- Money is integer millimes, using `tnd()` from `@tnpay/core`. Calculations use BigInt. `qty` is a number with at most 3 decimals.
- Line net = qty × price, rounded half up to a millime. VAT is calculated per rate on the sum of line nets, rounded half up. The specification prescribes no rounding method, so this is our choice and is documented.
- VAT rates: 0, 7, 13, 19.
- Credit notes use positive amounts and put the original number in `DocumentReferences` as I-89. This is our reading; the README marks it "to confirm with TTN".

| TEIF place                                             | Codes                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `Bgm/DocumentType`                                     | I-11 invoice, I-12 credit note                                                     |
| `Dtm`                                                  | I-31 issue date, I-32 due date, format `ddMMyy`                                    |
| `PartnerSection`                                       | I-62 seller, I-64 buyer                                                            |
| `MessageSenderIdentifier`, `MessageRecieverIdentifier` | the seller, the buyer                                                              |
| Identifier type                                        | I-01 tax number, I-02 CIN, I-03 residence permit, I-04 foreign                     |
| `LinMoa`                                               | I-183 unit price, I-171 line net                                                   |
| `InvoiceMoa`                                           | I-176 total before tax, I-182 total tax base, I-181 total tax, I-180 total to pay  |
| `InvoiceTax`                                           | I-1602 VAT with I-177 base and I-178 amount per rate; I-1601 stamp duty with I-178 |

- Element order, required fields and lengths follow the schema. Total tax (I-181) includes stamp duty. The generated XML must pass our own `check()` with no errors or warnings; a property test proves it.
- The seller's tax number must pass the schema. The buyer's may use any form the guide allows, including code F and secondary establishments, because the schema accepts those for buyers. Malformed numbers are refused for both.
- Text is XML-escaped; characters XML 1.0 forbids are rejected.

## Checking a file

1. **Reading.** Parser: `saxes` (strict, gives line and column, runs in browsers and edge). `DOCTYPE` is refused. Input over 5 million characters is refused. A declared encoding other than UTF-8 is an error. A malformed file gives one error and stops.
2. **Structure.** A TypeScript table of the schema: order, required and repeated elements, attributes, lengths, allowed codes, amount pattern.
3. **Identifiers.** Tax number for I-01 on the sender and on partner I-62: 7 digits, control letter except I, O, U, VAT code A B D N P, category C M N P, then 000. CIN 8 digits, residence permit 9. A tax number that the guide allows but the schema refuses (code F, category E, other establishments) is an error whose text explains the contradiction. Slashes get their own fix. The schema does not check other partners, so a malformed tax number there is a warning.
4. **Rules missing from the schema (errors).** Payment codes I-11, I-12, I-13; dates match their format and are real; periods are not reversed; `TaxRate` and `Percentage` are numbers.
5. **Totals (warnings), tolerance 0.001.** Total = net + taxes; tax = base × rate; net = sum of lines; base and tax swapped. A check runs only when the amounts it needs are present.
6. **Missing essentials (warnings).** The schema allows a file with no issue date, seller (I-62 or I-63), buyer (I-61 or I-64) or total to pay (I-180). Each absence gives a warning.
7. **Signed files.** Not supported: one error says to check the file before signing it, and checking stops. The signed schema has different rules, and TTN's own signed example fails it.

Our limits (DOCTYPE, size) are errors with their own codes.

## Web checker

- Route `/teif` in `apps/demo`, served at tnpay-demo.vercel.app/teif. Follows the mock-up: a readable summary on the left, answers on the right. The summary shows only the fields that could be read. A text box holds the XML.
- Paste, drop or pick a file; buttons for a sample with mistakes and a correct sample; French and English. Each issue shows its line number, and selecting it moves to that line in the text box.
- Runs in the browser. An end-to-end test checks that no request carries the content.
- Visible note: "Independent project, not affiliated with TTN. A clean result does not guarantee acceptance."
- The clean state says "No problems found", never "valid" or "ready".
- Works at 360 px wide, by keyboard, and in light and dark. `/teif` has its own layout; the checkout pages do not change.

## Testing

- Comparison test, in CI and on demand (`pnpm test:parity`), on every fixture of the unsigned profile: never accept what Java rejects. When we reject what Java accepts, the test lists the reason.
- Property tests with `fast-check`: any valid input gives XML with no issues, and totals add up.
- Snapshot of the XML for one invoice and one credit note; every issue code has a test and both languages.
- `bash check.sh` passes.

## Shipping

- Branch and pull request; changeset for 0.1.0. Jalel approves the README and page wording before the merge and npm release.
- Before release, one question goes to TTN support: which TEIF version is current, and are credit note amounts positive. Jalel sends it. Release does not wait for the answer; the README states what is unconfirmed.

## Left to the builder

File layout, internal names, exact issue codes beyond those shown, message wording (drafts, reviewed by Jalel), page styling within the existing demo.
