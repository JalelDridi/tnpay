import { SaxesParser } from "saxes";
import type { IssueCode, Params, Place } from "./messages";

export interface Node {
  /** As written, prefix included. */
  name: string;
  uri: string;
  attributes: { name: string; uri: string; value: string }[];
  children: Node[];
  text: string;
  path: string;
  line: number;
  column: number;
}

/** A problem that stops the reading. */
export class ReadError extends Error {
  constructor(
    readonly code: IssueCode,
    readonly place: Place,
    readonly params: Params = {},
  ) {
    super(code);
  }
}

const MAX_CHARACTERS = 5_000_000;
/** The format needs about 10 levels; sub-lines can add some. */
const MAX_DEPTH = 100;

export function readXml(input: string): { root: Node; encoding?: string } {
  const xml = input.replace(/^\uFEFF/, "");
  if (xml.trim() === "") throw new ReadError("FILE_EMPTY", { path: "/" });
  if (xml.length > MAX_CHARACTERS) {
    throw new ReadError(
      "FILE_TOO_LARGE",
      { path: "/" },
      { max: MAX_CHARACTERS / 1_000_000 },
    );
  }

  // The parser lets half of a character pair through; XML does not allow it.
  const broken = /\p{Surrogate}/u.exec(xml);
  if (broken) {
    const line = xml.slice(0, broken.index).split("\n").length;
    const detail = "disallowed character.";
    throw new ReadError("XML_MALFORMED", { path: "/", line }, { detail });
  }

  const parser = new SaxesParser({ xmlns: true, position: true });
  const stack: Node[] = [];
  let root: Node | undefined;
  let encoding: string | undefined;
  let start = { line: 1, column: 1 };
  const here = (): Place => ({
    path: stack.at(-1)?.path ?? "/",
    line: parser.line,
    column: parser.column + 1,
  });

  parser.on("error", (error) => {
    const detail = error.message.replace(/^\d+:\d+:\s*/, "").replace(/\.$/, "");
    throw new ReadError("XML_MALFORMED", here(), { detail: `${detail}.` });
  });
  parser.on("doctype", () => {
    throw new ReadError("XML_DOCTYPE", here());
  });
  parser.on("xmldecl", (declaration) => {
    encoding = declaration.encoding;
  });
  parser.on("opentagstart", (tag) => {
    // The parser has just read the character that follows the name.
    const column = parser.column - [...tag.name].length;
    start = { line: parser.line, column: Math.max(1, column) };
  });
  parser.on("opentag", (tag) => {
    const parent = stack.at(-1);
    if (stack.length >= MAX_DEPTH) {
      throw new ReadError("XML_TOO_DEEP", { path: parent!.path, ...start });
    }
    const node: Node = {
      name: tag.name,
      uri: tag.uri,
      attributes: Object.values(tag.attributes).map((a) => ({
        name: a.name,
        uri: a.uri,
        value: a.value,
      })),
      children: [],
      text: "",
      path: `${parent?.path ?? ""}/${tag.name}`,
      ...start,
    };
    if (parent) parent.children.push(node);
    else root = node;
    stack.push(node);
  });
  const addText = (text: string) => {
    const node = stack.at(-1);
    if (node) node.text += text;
  };
  parser.on("text", addText);
  parser.on("cdata", addText);
  parser.on("closetag", () => {
    stack.pop();
  });

  parser.write(xml).close();
  return { root: root!, ...(encoding === undefined ? {} : { encoding }) };
}
