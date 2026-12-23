/**
 * Compares check() with the recorded answers of the reference Java validator
 * (Xerces running TTN's schema), captured by ayoubgaouet/tn-einvoice-validator.
 * Its sample files are downloaded, never committed: some come from TTN, and
 * some show what look like real people. Run with: pnpm test:parity
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { check } from "../src/index";

const COMMIT = "1eae69110bf8ea4929d3613c06077e355c7c84f1";
const SOURCE = `https://raw.githubusercontent.com/ayoubgaouet/tn-einvoice-validator/${COMMIT}/tests/Fixtures/`;
const CACHE = new URL(`../.cache/${COMMIT}/`, import.meta.url);

/**
 * Files Java accepts and we refuse, with the only error allowed. The schema
 * lacks these rules; the TEIF guide states them. One exception: a partner with
 * no functionCode slips past a quirk of the schema, which requires it.
 */
const STRICTER: Record<string, string> = {
  "date-bad-hour.xml": "DATE_IMPOSSIBLE",
  "date-impossible.xml": "DATE_IMPOSSIBLE",
  "date-month-13.xml": "DATE_IMPOSSIBLE",
  "date-not-numeric.xml": "DATE_FORMAT",
  "date-period-reversed.xml": "PERIOD_REVERSED",
  "encoding-iso8859.xml": "ENCODING",
  "partner-missing-function-code.xml": "ATTRIBUTE_MISSING",
  "payment-condition-unknown.xml": "PAYMENT_CODE",
  "payment-means-unknown.xml": "PAYMENT_CODE",
  "payment-terms-unknown.xml": "PAYMENT_CODE",
  "percentage-not-numeric.xml": "RATE_NOT_NUMBER",
  "tax-rate-not-numeric.xml": "RATE_NOT_NUMBER",
};

async function fetchText(path: string): Promise<string> {
  const file = new URL(path.replace("/", "-"), CACHE);
  try {
    return await readFile(file, "utf8");
  } catch {
    const response = await fetch(SOURCE + path);
    if (!response.ok) throw new Error(`${response.status} for ${path}`);
    const text = await response.text();
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, text);
    return text;
  }
}

interface Entry {
  profile: string;
  java_valid: boolean;
}
const manifest = JSON.parse(await fetchText("java-parity.json")) as {
  fixtures: Record<string, Entry>;
};
const entries = Object.entries(manifest.fixtures).filter(
  ([, entry]) => entry.profile === "unsigned",
);

it("has files to compare", () => {
  expect(entries.length).toBeGreaterThan(40);
});

it.concurrent.each(entries)("%s", async (name, { java_valid }) => {
  const xml = await fetchText(`valid/${name}`).catch(() =>
    fetchText(`invalid/${name}`),
  );
  const errors = check(xml)
    .filter((i) => i.severity === "error")
    .map((i) => i.code);
  if (!java_valid) expect(errors).not.toEqual([]);
  else
    expect([...new Set(errors)]).toEqual(
      STRICTER[name] ? [STRICTER[name]] : [],
    );
});
