import { makeIssue } from "./messages";
import { checkRules } from "./rules";
import { TEIF } from "./schema";
import { checkStructure, type Report } from "./structure";
import type { Issue, Lang } from "./types";
import { ReadError, readXml } from "./xml-read";

export interface CheckOptions {
  /** Language of the messages. Default: en. */
  lang?: Lang;
}

/**
 * Lists every problem found in an unsigned TEIF file, in file order. An empty
 * list means no problems were found, not that TTN will accept the file.
 * Never throws because of the file's content.
 */
export function check(xml: string, options: CheckOptions = {}): Issue[] {
  const lang = options.lang ?? "en";
  const issues: Issue[] = [];
  const report: Report = (code, node, value, params = {}) => {
    const { path, line, column } = node;
    const place = {
      path,
      line,
      column,
      ...(value === undefined ? {} : { value }),
    };
    issues.push(makeIssue(code, place, params, lang));
  };

  let file: ReturnType<typeof readXml>;
  try {
    file = readXml(String(xml));
  } catch (error) {
    if (!(error instanceof ReadError)) throw error;
    return [makeIssue(error.code, error.place, error.params, lang)];
  }

  const { root, encoding } = file;
  if (encoding !== undefined && encoding.toUpperCase() !== "UTF-8") {
    report("ENCODING", root, encoding, { encoding });
  }
  if (root.uri !== "") {
    report("NAMESPACE", root, undefined, { name: root.name });
    return issues;
  }
  if (root.name !== "TEIF") {
    report("NOT_TEIF", root, undefined, { name: root.name });
    return issues;
  }
  const signature = root.children.find((c) => /(?:^|:)Signature$/.test(c.name));
  if (signature) {
    report("SIGNED_FILE", signature);
    return issues;
  }

  checkStructure(root, TEIF, report);
  checkRules(root, report);
  return issues.sort((a, b) => a.line! - b.line! || a.column! - b.column!);
}
