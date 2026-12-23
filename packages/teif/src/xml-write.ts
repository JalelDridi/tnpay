export type Attributes = Record<string, string>;
export interface Element {
  name: string;
  attributes: Attributes;
  content: string | Element[];
}

/** Children that are undefined are left out, so optional parts read inline. */
export function el(
  name: string,
  attributes: Attributes,
  content: string | (Element | undefined)[],
): Element {
  return {
    name,
    attributes,
    content:
      typeof content === "string"
        ? content
        : content.filter((child) => child !== undefined),
  };
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "\r": "&#13;",
};
const escape = (text: string) => text.replace(/[&<>"\r]/g, (c) => ESCAPES[c]!);

/** Characters XML 1.0 cannot carry, even escaped. */
export const FORBIDDEN =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|\p{Surrogate}/u;

function render(node: Element, indent: string): string {
  const attributes = Object.entries(node.attributes)
    .map(([key, value]) => ` ${key}="${escape(value)}"`)
    .join("");
  const open = `${indent}<${node.name}${attributes}>`;
  if (typeof node.content === "string") {
    return `${open}${escape(node.content)}</${node.name}>`;
  }
  const children = node.content.map((c) => render(c, `${indent}  `));
  return [open, ...children, `${indent}</${node.name}>`].join("\n");
}

export const toXml = (root: Element) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n${render(root, "")}\n`;
