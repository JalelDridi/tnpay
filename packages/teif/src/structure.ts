import type { IssueCode, Params } from "./messages";
import type { Child, Type, Value } from "./schema";
import type { Node } from "./xml-read";

export type Report = (
  code: IssueCode,
  node: Node,
  value?: string,
  params?: Params,
) => void;

const XMLNS = "http://www.w3.org/2000/xmlns/";
const XSI = "http://www.w3.org/2001/XMLSchema-instance";
const XSI_ALLOWED = /:(?:schemaLocation|noNamespaceSchemaLocation)$/;

export function checkStructure(node: Node, type: Type, report: Report): void {
  checkAttributes(node, type, report);
  if (type.text) {
    // Elements inside a value: report them, the text alone means nothing.
    for (const child of node.children) {
      report("ELEMENT_UNKNOWN", child, undefined, {
        name: child.name,
        parent: node.name,
        allowed: "—",
      });
    }
    if (node.children.length === 0) {
      checkValue(node.name, node.text, type.text, node, report);
    }
    return;
  }
  if (node.text.trim() !== "") {
    report("TEXT_UNEXPECTED", node, node.text.trim(), { name: node.name });
  }
  checkChildren(node, type.children ?? [], report);
}

function checkAttributes(node: Node, type: Type, report: Report) {
  for (const { name, uri, value } of node.attributes) {
    if (uri === XMLNS || (uri === XSI && XSI_ALLOWED.test(name))) continue;
    const rule = uri === "" ? type.attributes[name] : undefined;
    if (!rule) {
      report("ATTRIBUTE_UNKNOWN", node, value, { name, parent: node.name });
    } else {
      checkValue(`${node.name}/@${name}`, value, rule, node, report);
    }
  }
  for (const [name, rule] of Object.entries(type.attributes)) {
    if (!rule.required || node.attributes.some((a) => a.name === name))
      continue;
    report("ATTRIBUTE_MISSING", node, undefined, {
      name,
      parent: node.name,
      allowed: rule.oneOf?.join(", ") ?? "",
    });
  }
}

function checkValue(
  name: string,
  value: string,
  rule: Value,
  node: Node,
  report: Report,
) {
  if (rule.amount) {
    if (!/^-?[0-9]{1,15}(?:\.[0-9]{1,5})?$/.test(value)) {
      report("AMOUNT_FORMAT", node, value);
    }
  } else if (rule.oneOf) {
    if (!rule.oneOf.includes(value)) {
      const allowed = rule.oneOf.join(", ");
      report("VALUE_NOT_ALLOWED", node, value, { name, allowed });
    }
  } else {
    const length = [...value].length;
    if (length < (rule.min ?? 0))
      report("VALUE_EMPTY", node, undefined, { name });
    if (rule.max !== undefined && length > rule.max) {
      report("VALUE_TOO_LONG", node, value, { name, length, max: rule.max });
    }
  }
}

function checkChildren(node: Node, expected: Child[], report: Report) {
  const allowed = expected.map((e) => e.name).join(", ");
  const params = (name: string) => ({ name, parent: node.name, allowed });
  const seen = new Set<string>();
  let position = 0;
  for (const child of node.children) {
    if (child.uri !== "") {
      report("NAMESPACE", child, undefined, { name: child.name });
      continue;
    }
    const index = expected.findIndex((e) => e.name === child.name);
    const rule = expected[index];
    if (!rule) {
      report("ELEMENT_UNKNOWN", child, undefined, params(child.name));
      continue;
    }
    if (seen.has(child.name) && !rule.many) {
      report("ELEMENT_REPEATED", child, undefined, params(child.name));
    } else if (index < position) {
      report("ELEMENT_ORDER", child, undefined, params(child.name));
    } else {
      position = index;
    }
    seen.add(child.name);
    checkStructure(child, rule.type, report);
  }
  for (const { name, required } of expected) {
    if (required && !seen.has(name)) {
      report("ELEMENT_MISSING", node, undefined, params(name));
    }
  }
}
