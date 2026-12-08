/**
 * Minimal XML tree, serializer and reader.
 *
 * The serializer emits Canonical XML 1.0 (C14N 20010315) directly: no XML
 * declaration, no insignificant whitespace, attributes in canonical order and
 * empty elements written as start/end tag pairs. Because every document we
 * send is already canonical, signing never needs a general canonicalizer.
 */

export interface XmlElement {
  readonly name: string;
  readonly attributes?: Readonly<Record<string, string>>;
  readonly children: readonly XmlNode[];
}

export type XmlNode = XmlElement | string;

export type XmlChild =
  | XmlNode
  | number
  | null
  | undefined
  | false
  | readonly XmlChild[];

type Attributes = Readonly<Record<string, string>>;

/** Builds an element. `null`, `undefined` and `false` children are dropped. */
export function el(
  name: string,
  attributesOrChild?: Attributes | XmlChild,
  ...children: XmlChild[]
): XmlElement {
  return isAttributes(attributesOrChild)
    ? { name, attributes: attributesOrChild, children: flatten(children) }
    : { name, children: flatten([attributesOrChild, ...children]) };
}

/** Builds a leaf only when the value is present; optional layout fields. */
export function opt(
  name: string,
  value: string | number | null | undefined,
): XmlElement | null {
  return value === undefined || value === null || value === "" ? null : el(name, String(value));
}

export function serialize(node: XmlNode): string {
  if (typeof node === "string") return escapeText(node);
  const attributes = canonicalAttributes(node.attributes);
  const content = node.children.map(serialize).join("");
  return `<${node.name}${attributes}>${content}</${node.name}>`;
}

function canonicalAttributes(attributes: Attributes | undefined): string {
  if (!attributes) return "";
  const isNamespace = (key: string) => key === "xmlns" || key.startsWith("xmlns:");
  const entries = Object.entries(attributes);
  // C14N: namespace declarations first, then attributes sorted by name.
  // Our documents never carry prefixed (namespaced) attributes.
  return [
    ...entries.filter(([key]) => isNamespace(key)).sort(byKey),
    ...entries.filter(([key]) => !isNamespace(key)).sort(byKey),
  ].map(([key, value]) => ` ${key}="${escapeAttribute(value)}"`).join("");
}

function byKey([a]: [string, string], [b]: [string, string]): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\r", "&#xD;");
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\t", "&#x9;")
    .replaceAll("\n", "&#xA;")
    .replaceAll("\r", "&#xD;");
}

function isAttributes(value: unknown): value is Attributes {
  return typeof value === "object" && value !== null &&
    !Array.isArray(value) && !("children" in value);
}

function flatten(children: readonly XmlChild[]): XmlNode[] {
  const out: XmlNode[] = [];
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) out.push(...flatten(child));
    else if (typeof child === "number") out.push(String(child));
    else out.push(child as XmlNode);
  }
  return out;
}

// --- Reading -----------------------------------------------------------------
// SEFAZ responses are small, flat and schema-bound, so targeted extraction is
// simpler and faster than a full DOM.

const prefix = "(?:[\\w.-]+:)?";

/** Text content of the first `<tag>` found, ignoring namespace prefixes. */
export function textOf(xml: string, tag: string): string | undefined {
  const match = new RegExp(
    `<${prefix}${tag}(?:\\s[^>]*)?>([^<]*)</${prefix}${tag}>`,
  ).exec(xml);
  return match ? unescapeXml(match[1]) : undefined;
}

/** Every outer `<tag>...</tag>` block, ignoring namespace prefixes. */
export function blocksOf(xml: string, tag: string): string[] {
  const pattern = new RegExp(
    `<${prefix}${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${prefix}${tag}>`,
    "g",
  );
  return xml.match(pattern) ?? [];
}

/** Inner XML of the first `<tag>` block. */
export function innerOf(xml: string, tag: string): string | undefined {
  const match = new RegExp(
    `<${prefix}${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${prefix}${tag}>`,
  ).exec(xml);
  return match?.[1];
}

export function unescapeXml(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&#xD;", "\r")
    .replaceAll("&amp;", "&");
}
