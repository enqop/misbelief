/** A small HTML reader. It knows enough of the real rules to say what a browser would run. */
import type { TreeNode } from "./types.ts";

export interface Element { tag: string; attributes: Record<string, string>; children: (Element | string)[]; start: number; end: number }
/** Something the browser would run as code, and where it was found. */
export interface Script { code: string; where: string }

const VOID = new Set("img br hr input meta link".split(" "));
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);?/gi, (all, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? all;
    const code = name[1]?.toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
  });
}

export function parseHtml(source: string): Element {
  const root: Element = { tag: "body", attributes: {}, children: [], start: 0, end: 0 };
  const stack = [root];
  const top = () => stack.at(-1) as Element;
  let i = 0;
  const addText = (value: string) => { if (value) top().children.push(decode(value)); };
  while (i < source.length) {
    if (source.startsWith("<!--", i)) {
      const close = source.indexOf("-->", i);
      i = close < 0 ? source.length : close + 3;
      continue;
    }
    const closing = /^<\/([a-z][^\s>/]*)[^>]*>?/i.exec(source.slice(i));
    if (closing) {
      const tag = (closing[1] as string).toLowerCase();
      const at = stack.findLastIndex((element) => element.tag === tag);
      if (at > 0) stack.length = at;
      i += closing[0].length;
      continue;
    }
    if (/^<[a-z]/i.test(source.slice(i, i + 2))) {
      const start = i;
      i++;
      let tag = "";
      while (i < source.length && !/[\s/>]/.test(source[i] as string)) tag += source[i++];
      const element: Element = { tag: tag.toLowerCase(), attributes: {}, children: [], start, end: i };
      while (i < source.length && source[i] !== ">") {
        if (/[\s/]/.test(source[i] as string)) { i++; continue; }
        let name = "";
        while (i < source.length && !/[\s/>=]/.test(source[i] as string)) name += source[i++];
        if (name === "") { i++; continue; }
        while (/\s/.test(source[i] ?? "")) i++;
        let value = "";
        if (source[i] === "=") {
          i++;
          while (/\s/.test(source[i] ?? "")) i++;
          const quote = source[i];
          if (quote === '"' || quote === "'") {
            i++;
            while (i < source.length && source[i] !== quote) value += source[i++];
            i++;
          } else while (i < source.length && !/[\s>]/.test(source[i] as string)) value += source[i++];
        }
        element.attributes[name.toLowerCase()] ??= decode(value);
      }
      i++;
      element.end = Math.min(i, source.length);
      top().children.push(element);
      if (element.tag === "script" || element.tag === "style") {
        const close = source.toLowerCase().indexOf(`</${element.tag}`, i);
        const stop = close < 0 ? source.length : close;
        if (stop > i) element.children.push(source.slice(i, stop));
        i = close < 0 ? source.length : (source.indexOf(">", close) + 1 || source.length);
      } else if (!VOID.has(element.tag)) stack.push(element);
      continue;
    }
    let next = source.indexOf("<", i + 1);
    if (next < 0) next = source.length;
    addText(source.slice(i, next));
    i = next;
  }
  return root;
}

/** Browsers drop tabs and new lines anywhere in an address, and spaces and control characters in front. */
export function scheme(address: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: this is what the URL standard strips
  const clean = address.replace(/[\t\n\r]/g, "").replace(/^[\u0000-\u0020]+/, "");
  return /^([a-z][a-z0-9+.-]*):/i.exec(clean)?.[1]?.toLowerCase() ?? "";
}

export function all(element: Element): Element[] {
  return element.children.flatMap((child) => (typeof child === "string" ? [] : [child, ...all(child)]));
}
export function textOf(element: Element): string {
  return element.children.map((child) => (typeof child === "string" ? child : textOf(child))).join("");
}

export function scripts(root: Element): Script[] {
  return all(root).flatMap((element) => {
    const found: Script[] = [];
    if (element.tag === "script")
      found.push({ code: element.attributes.src ?? textOf(element), where: "a <script> element" });
    for (const [name, value] of Object.entries(element.attributes)) {
      if (/^on\w/.test(name)) found.push({ code: value, where: `the ${name} attribute of <${element.tag}>` });
      if (["href", "src", "action", "formaction"].includes(name) && scheme(value) === "javascript")
        found.push({ code: value, where: `the ${name} of <${element.tag}>, which runs when it is opened` });
      if (name === "srcdoc") found.push(...scripts(parseHtml(value)));
    }
    return found;
  });
}

export function htmlTree(root: Element, source: string): TreeNode {
  let cursor = root.start;
  const show = (element: Element): TreeNode => ({
    label: `<${[element.tag, ...Object.entries(element.attributes).map(([name, value]) => `${name}="${value}"`)].join(" ")}>`,
    start: element.start,
    end: element.end,
    children: element.children.map((child) => {
      if (typeof child !== "string") { cursor = child.end; return show(child); }
      const at = source.indexOf(child.trim(), cursor);
      const start = at < 0 ? cursor : at;
      return { label: element.tag === "script" ? `code: ${child}` : `text: ${child}`, start, end: start + child.trim().length, children: [] };
    }),
  });
  return show(root);
}
