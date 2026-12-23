# @tnpay/teif Implementation Plan

> **For agentic workers:** execute inline with superpowers:executing-plans (free RAM was under the 2 GB limit for subagents).

**Goal:** a typed library that creates and checks TEIF 1.8.8 invoices, and a web checker at `/teif`.

**Architecture:** `check()` parses with `saxes` into a small tree with positions, walks it against a hand-written structure table, then runs rules on the tree. `createInvoice()` validates input, computes in BigInt millimes and writes XML. The page imports the library and runs in the browser.

**Tech Stack:** TypeScript, saxes 6, Vitest, fast-check, tsup, Next.js 16, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-tnpay-teif-design.md`

## Global Constraints

- Web-standard APIs only in `packages/teif/src`. One runtime dependency besides `@tnpay/core`: `saxes`.
- Never commit TTN's XSD or the comparison project's fixtures. Committed samples are invented.
- Never say "valid", "ready" or "accepted"; the clean state is "No problems found".
- `bash check.sh` before each commit. No merge and no npm release before Jalel approves README and page wording.

## Review Focus

- A real file with `xsi:noNamespaceSchemaLocation` or a BOM: accepted. A default namespace: an error, as in Java. (Task 2)
- Thousands of nested `SubLin`: an error, never a stack overflow. (Task 2)
- Prices and quantities such as 0.1 × 3 or 33.333 × 0.005: exact, rounded half up. (Task 1)
- Names with `&`, `<`, Arabic or emoji: survive a round trip; control characters are refused. (Task 1)
- A file in Windows-1252 dropped on the page: an encoding message, not garbage. (Task 4)

### Task 1: Create invoices

**Files:** `packages/teif/{package.json,tsconfig.json,tsup.config.ts}`, `src/{index,invoice,types,tax-id,decimal,xml-write,messages}.ts`, `src/invoice.test.ts`

**Produces:** `createInvoice(input: InvoiceInput, options?: { lang?: Lang }): Invoice`, `createCreditNote(input: InvoiceInput & { corrects: string }, options?)`, `Invoice { totals: Totals; toXml(): string }`, `InvoiceInputError { issues: Issue[] }`, `Issue`, `Lang = "en" | "fr"`

- [ ] Tests: the design's example gives net 1650000, VAT 313500, stamp 1000, total 1964500; credit note carries I-12 and I-89; each bad input gives its issue; rounding; escaping
- [ ] Implement, run `pnpm vitest run packages/teif`, commit

### Task 2: Check files

**Files:** `src/{check,xml-read,structure,schema,rules}.ts`, `src/check.test.ts`

**Produces:** `check(xml: string, options?: { lang?: Lang }): Issue[]`

- [ ] Tests: one per issue code, in both languages; the clean invoice gives `[]`; property test that any created invoice gives `[]`; the Review Focus cases
- [ ] Implement in the spec's order (reading, signed, structure, identifiers, extra rules, totals, essentials), commit

### Task 3: Compare with Java

**Files:** `packages/teif/scripts/parity.ts`, `package.json` script `test:parity`, `.github/workflows/ci.yml`, `.gitignore`

- [ ] Download fixtures at a pinned commit into `packages/teif/.cache`, run every `unsigned` entry, fail when Java rejects and we accept, or when we reject what Java accepts without a listed reason
- [ ] One-time: compare `schema.ts` with the XSD, element by element, outside the repository; commit

### Task 4: Web checker

**Files:** `apps/demo/src/app/(shop)/layout.tsx` (moved checkout layout and pages, unchanged), `apps/demo/src/app/teif/{layout,page,checker}.tsx`, `teif.css`, `samples.ts`, `apps/demo/e2e/teif.spec.ts`

- [ ] e2e: mistakes sample shows its issues, fixed sample shows "No problems found", French works, a dropped file is checked, no request carries the invoice number, no sideways scroll at 360 px
- [ ] Implement, look at it in light, dark and mobile, commit

### Task 5: Texts and release preparation

**Files:** `packages/teif/README.md`, root `README.md`, `CLAUDE.md`, `.changeset/teif-first-release.md`

- [ ] Write them, run `check.sh`, demo build and e2e, get one fresh review of the branch, open the pull request, show Jalel
