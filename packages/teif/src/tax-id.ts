/** What the schema accepts for the seller (sender and partner I-62). */
const SCHEMA = /^[0-9]{7}[A-HJ-NP-TV-Z][ABDNP][CMNP]000$/;
/** The wider set: the guide adds VAT code F, category E and establishments. */
const GUIDE = /^[0-9]{7}[A-HJ-NP-TV-Z][ABDFNP](?:[CMNP]000|E(?!000)[0-9]{3})$/;

export const isSchemaTaxId = (value: string) => SCHEMA.test(value);
export const isGuideTaxId = (value: string) =>
  GUIDE.test(value) || SCHEMA.test(value);

/** "1234567x / A / M / 000" → "1234567XAM000", if that gives a tax number. */
export function repairTaxId(value: string): string | undefined {
  const bare = value.replace(/[\s/.\-_]/g, "").toUpperCase();
  return bare !== value && isGuideTaxId(bare) ? bare : undefined;
}
