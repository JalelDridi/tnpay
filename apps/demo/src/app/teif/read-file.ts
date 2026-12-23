export type FileProblem = "too-large" | "not-utf8";

const MAX_BYTES = 20_000_000;

/** Reads a file as text. El Fatoora expects UTF-8, so say when it is not. */
export async function readInvoiceFile(
  file: File,
): Promise<{ text: string; problem?: FileProblem }> {
  if (file.size > MAX_BYTES) return { text: "", problem: "too-large" };
  const bytes = await file.arrayBuffer();
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    const [a, b] = new Uint8Array(bytes);
    const encoding =
      a === 0xff && b === 0xfe
        ? "utf-16le"
        : a === 0xfe && b === 0xff
          ? "utf-16be"
          : "windows-1252";
    const text = new TextDecoder(encoding).decode(bytes);
    // When the file declares another encoding, check() already explains it.
    const declared = /^<\?xml[^>]*encoding=["']([^"']+)/.exec(text)?.[1];
    return declared && !/^utf-?8$/i.test(declared)
      ? { text }
      : { text, problem: "not-utf8" };
  }
}
