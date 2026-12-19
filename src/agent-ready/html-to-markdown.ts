/**
 * Lightweight, zero-dependency HTML-to-Markdown converter and HTTP Accept
 * content-negotiation helper for Cloudflare Workers.
 */

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr",
]);

const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);

const SKIP_TAGS = new Set([
  "script", "style", "noscript", "template", "svg", "nav", "header",
  "footer", "form", "select", "option", "textarea", "button", "input",
  "output", "audio", "video", "iframe", "canvas", "dialog",
]);

const SKIP_CLASSES = new Set([
  "composer-card", "composer-section", "skip-link", "directory-filters",
  "directory-result-count", "directory-empty", "modal",
]);

const SKIP_IDS = new Set(["voiceModal", "guestUsagePanel", "authModal"]);

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rarr: "→",
  larr: "←",
  hellip: "…",
  copy: "©",
  middot: "·",
  bull: "•",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  times: "×",
};

interface ElementNode {
  type: "element";
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

interface TextNode {
  type: "text";
  value: string;
}

type HtmlNode = ElementNode | TextNode;

/**
 * Returns true when an HTTP `Accept` header explicitly requests `text/markdown`
 * with equal-or-higher quality than `text/html` (and beats `text/html` on ties
 * when listed first). Wildcard media ranges never trigger Markdown.
 */
export function prefersMarkdown(acceptHeader: string | null): boolean {
  if (!acceptHeader) return false;
  let markdownQuality = -1;
  let markdownIndex = Number.POSITIVE_INFINITY;
  let htmlQuality = -1;
  let htmlIndex = Number.POSITIVE_INFINITY;

  const parts = acceptHeader.split(",");
  for (let index = 0; index < parts.length; index++) {
    const raw = parts[index].trim();
    if (!raw) continue;
    const segments = raw.split(";").map((segment) => segment.trim());
    const mediaType = segments[0].toLowerCase();
    if (mediaType !== "text/markdown" && mediaType !== "text/html") continue;

    let quality = 1;
    let validQuality = true;
    for (let i = 1; i < segments.length; i++) {
      const match = /^q\s*=\s*(.+)$/i.exec(segments[i]);
      if (!match) continue;
      const parsed = Number(match[1]);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
        validQuality = false;
        break;
      }
      quality = parsed;
    }
    if (!validQuality) continue;

    if (mediaType === "text/markdown" && quality > markdownQuality) {
      markdownQuality = quality;
      markdownIndex = index;
    } else if (mediaType === "text/html" && quality > htmlQuality) {
      htmlQuality = quality;
      htmlIndex = index;
    }
  }

  if (markdownQuality <= 0) return false;
  if (htmlQuality < 0) return true;
  if (markdownQuality > htmlQuality) return true;
  if (markdownQuality < htmlQuality) return false;
  return markdownIndex < htmlIndex;
}

export function estimateMarkdownTokens(markdown: string): number {
  if (!markdown) return 0;
  return Math.ceil(markdown.length / 4);
}

export function decodeHtmlEntities(input: string): string {
  if (!input.includes("&")) return input;
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[lower] ?? match;
  });
}

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(raw)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[name] = decodeHtmlEntities(value);
  }
  return attrs;
}

function parseHtml(html: string): ElementNode {
  const root: ElementNode = { type: "element", tag: "#root", attrs: {}, children: [] };
  const stack: ElementNode[] = [root];
  const len = html.length;
  let pos = 0;

  while (pos < len) {
    const lt = html.indexOf("<", pos);
    if (lt === -1) {
      const text = html.slice(pos);
      if (text) stack[stack.length - 1].children.push({ type: "text", value: text });
      break;
    }
    if (lt > pos) {
      stack[stack.length - 1].children.push({ type: "text", value: html.slice(pos, lt) });
    }

    // HTML comment
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      pos = end === -1 ? len : end + 3;
      continue;
    }

    // Doctype or processing instruction
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      const end = html.indexOf(">", lt + 2);
      pos = end === -1 ? len : end + 1;
      continue;
    }

    // Closing tag
    if (html[lt + 1] === "/") {
      const gt = html.indexOf(">", lt + 2);
      if (gt === -1) break;
      const closeTag = html.slice(lt + 2, gt).trim().toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === closeTag) {
          stack.length = i;
          break;
        }
      }
      pos = gt + 1;
      continue;
    }

    // Opening tag
    const tagMatch = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(lt));
    if (!tagMatch) {
      stack[stack.length - 1].children.push({ type: "text", value: "<" });
      pos = lt + 1;
      continue;
    }

    const tag = tagMatch[1].toLowerCase();
    let cursor = lt + tagMatch[0].length;
    let quote: string | null = null;
    while (cursor < len) {
      const ch = html[cursor];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      cursor++;
    }
    if (cursor >= len) break;

    const rawAttrs = html.slice(lt + tagMatch[0].length, cursor);
    const selfClosing = rawAttrs.trimEnd().endsWith("/") || VOID_TAGS.has(tag);
    const attrs = parseAttributes(selfClosing ? rawAttrs.replace(/\/\s*$/, "") : rawAttrs);
    const node: ElementNode = { type: "element", tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    pos = cursor + 1;

    if (!selfClosing) {
      if (RAW_TEXT_TAGS.has(tag)) {
        const closeRe = new RegExp(`</${tag}\\s*>`, "i");
        const remaining = html.slice(pos);
        const closeMatch = closeRe.exec(remaining);
        if (closeMatch) {
          if (closeMatch.index > 0) {
            node.children.push({ type: "text", value: remaining.slice(0, closeMatch.index) });
          }
          pos += closeMatch.index + closeMatch[0].length;
        } else {
          node.children.push({ type: "text", value: remaining });
          pos = len;
        }
      } else {
        stack.push(node);
      }
    }
  }

  return root;
}

function findFirst(node: HtmlNode, predicate: (el: ElementNode) => boolean): ElementNode | null {
  if (node.type !== "element") return null;
  if (predicate(node)) return node;
  for (const child of node.children) {
    const found = findFirst(child, predicate);
    if (found) return found;
  }
  return null;
}

function findAll(node: HtmlNode, predicate: (el: ElementNode) => boolean, out: ElementNode[] = []): ElementNode[] {
  if (node.type !== "element") return out;
  if (predicate(node)) out.push(node);
  for (const child of node.children) findAll(child, predicate, out);
  return out;
}

function plainText(node: HtmlNode): string {
  if (node.type === "text") return decodeHtmlEntities(node.value);
  return node.children.map(plainText).join("");
}

function shouldSkip(el: ElementNode): boolean {
  if (SKIP_TAGS.has(el.tag)) return true;
  if ("hidden" in el.attrs) return true;
  if (el.attrs["aria-hidden"] === "true") return true;
  if (el.attrs.id && SKIP_IDS.has(el.attrs.id)) return true;
  if (el.attrs.class) {
    for (const cls of el.attrs.class.split(/\s+/)) {
      if (SKIP_CLASSES.has(cls)) return true;
    }
  }
  return false;
}

function collapseInlineWhitespace(text: string): string {
  return text.replace(/\s+/g, " ");
}

function renderInline(nodes: readonly HtmlNode[]): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += collapseInlineWhitespace(decodeHtmlEntities(node.value));
      continue;
    }
    if (shouldSkip(node)) continue;
    switch (node.tag) {
      case "br":
        out += "\n";
        break;
      case "strong":
      case "b": {
        const inner = renderInline(node.children).trim();
        if (inner) out += `**${inner}**`;
        break;
      }
      case "em":
      case "i": {
        const inner = renderInline(node.children).trim();
        if (inner) out += `*${inner}*`;
        break;
      }
      case "code": {
        const inner = plainText(node).replace(/\s+/g, " ").trim();
        if (inner) out += `\`${inner.replace(/`/g, "\\`")}\``;
        break;
      }
      case "a": {
        const label = renderInline(node.children).trim();
        const href = (node.attrs.href || "").trim();
        if (!label) break;
        if (!href || href.startsWith("#") || /^javascript:/i.test(href)) {
          out += label;
        } else {
          out += `[${label}](${href})`;
        }
        break;
      }
      case "img": {
        const alt = (node.attrs.alt || "").trim();
        if (alt) out += alt;
        break;
      }
      default:
        out += renderInline(node.children);
        break;
    }
  }
  return out;
}

function renderTable(table: ElementNode): string {
  const rows = findAll(table, (el) => el.tag === "tr");
  const matrix: string[][] = [];
  for (const row of rows) {
    if (shouldSkip(row)) continue;
    const cells = row.children.filter(
      (child): child is ElementNode => child.type === "element" && (child.tag === "th" || child.tag === "td"),
    );
    if (cells.length === 0) continue;
    matrix.push(cells.map((cell) => renderInline(cell.children).trim().replace(/\|/g, "\\|").replace(/\n+/g, " ")));
  }
  if (matrix.length === 0) return "";
  const colCount = Math.max(...matrix.map((row) => row.length));
  const normalizeRow = (row: string[]) => {
    const padded = row.slice();
    while (padded.length < colCount) padded.push("");
    return `| ${padded.join(" | ")} |`;
  };
  const header = normalizeRow(matrix[0]);
  const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
  const body = matrix.slice(1).map(normalizeRow);
  return [header, separator, ...body].join("\n");
}

function renderList(list: ElementNode, depth: number): string {
  const ordered = list.tag === "ol";
  const items = list.children.filter((child): child is ElementNode => child.type === "element" && child.tag === "li");
  const indent = "  ".repeat(depth);
  const lines: string[] = [];
  let index = 1;

  for (const item of items) {
    if (shouldSkip(item)) continue;
    const nestedLists: ElementNode[] = [];
    const inlineParts: HtmlNode[] = [];
    for (const child of item.children) {
      if (child.type === "element" && (child.tag === "ul" || child.tag === "ol")) {
        nestedLists.push(child);
      } else {
        inlineParts.push(child);
      }
    }
    const text = renderInline(inlineParts).replace(/\s+/g, " ").trim();
    const bullet = ordered ? `${index}. ` : "- ";
    if (text) {
      lines.push(`${indent}${bullet}${text}`);
      index++;
    }
    for (const nested of nestedLists) {
      const rendered = renderList(nested, depth + 1);
      if (rendered) lines.push(rendered);
    }
  }
  return lines.join("\n");
}

function renderBlocks(nodes: readonly HtmlNode[]): string[] {
  const blocks: string[] = [];
  let inlineBuffer: HtmlNode[] = [];

  const flushInline = () => {
    if (inlineBuffer.length === 0) return;
    const text = renderInline(inlineBuffer).replace(/[ \t]+\n/g, "\n").trim();
    if (text) blocks.push(text);
    inlineBuffer = [];
  };

  for (const node of nodes) {
    if (node.type === "text") {
      if (node.value.trim()) inlineBuffer.push(node);
      continue;
    }
    if (shouldSkip(node)) continue;

    switch (node.tag) {
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6": {
        flushInline();
        const level = Number(node.tag[1]);
        const text = renderInline(node.children).replace(/\s+/g, " ").trim();
        if (text) blocks.push(`${"#".repeat(level)} ${text}`);
        break;
      }
      case "p": {
        flushInline();
        const text = renderInline(node.children).replace(/[ \t]+\n/g, "\n").trim();
        if (text) blocks.push(text);
        break;
      }
      case "ul":
      case "ol": {
        flushInline();
        const listMd = renderList(node, 0);
        if (listMd) blocks.push(listMd);
        break;
      }
      case "table": {
        flushInline();
        const tableMd = renderTable(node);
        if (tableMd) blocks.push(tableMd);
        break;
      }
      case "details": {
        flushInline();
        const summary = node.children.find(
          (child): child is ElementNode => child.type === "element" && child.tag === "summary",
        );
        const rest = node.children.filter((child) => child !== summary);
        const summaryText = summary ? renderInline(summary.children).replace(/\s+/g, " ").trim() : "";
        const bodyBlocks = renderBlocks(rest);
        if (summaryText) blocks.push(`### ${summaryText}`);
        blocks.push(...bodyBlocks);
        break;
      }
      case "pre": {
        flushInline();
        const codeText = plainText(node).replace(/^\n+|\n+$/g, "");
        if (codeText) blocks.push(`\`\`\`\n${codeText}\n\`\`\``);
        break;
      }
      case "blockquote": {
        flushInline();
        const inner = renderBlocks(node.children).join("\n\n");
        if (inner) {
          blocks.push(inner.split("\n").map((line) => (line ? `> ${line}` : ">")).join("\n"));
        }
        break;
      }
      case "hr": {
        flushInline();
        blocks.push("---");
        break;
      }
      case "section":
      case "article":
      case "main":
      case "div":
      case "aside":
      case "figure":
      case "figcaption":
      case "dl":
      case "dt":
      case "dd": {
        flushInline();
        blocks.push(...renderBlocks(node.children));
        break;
      }
      default:
        inlineBuffer.push(node);
        break;
    }
  }

  flushInline();
  return blocks;
}

function escapeYamlString(value: string): string {
  return JSON.stringify(value.replace(/\s+/g, " ").trim());
}

/**
 * Converts a full HTML page into clean, structured Markdown suitable for AI agents.
 */
export function htmlToMarkdown(html: string): string {
  const doc = parseHtml(html);

  const titleNode = findFirst(doc, (el) => el.tag === "title");
  const title = titleNode ? plainText(titleNode).replace(/\s+/g, " ").trim() : "";

  const descNode = findFirst(
    doc,
    (el) => el.tag === "meta" && (el.attrs.name || "").toLowerCase() === "description" && Boolean(el.attrs.content),
  );
  const description = descNode ? descNode.attrs.content.replace(/\s+/g, " ").trim() : "";

  const canonicalNode = findFirst(
    doc,
    (el) => el.tag === "link" && (el.attrs.rel || "").toLowerCase().split(/\s+/).includes("canonical") && Boolean(el.attrs.href),
  );
  const canonical = canonicalNode ? canonicalNode.attrs.href.trim() : "";

  const mainNode = findFirst(doc, (el) => el.tag === "main")
    ?? findFirst(doc, (el) => el.tag === "body")
    ?? doc;

  const bodyBlocks = renderBlocks(mainNode.children);
  const hasH1 = bodyBlocks.some((block) => block.startsWith("# "));
  if (!hasH1 && title) {
    bodyBlocks.unshift(`# ${title}`);
  }

  const frontmatter: string[] = [];
  if (title) frontmatter.push(`title: ${escapeYamlString(title)}`);
  if (description) frontmatter.push(`description: ${escapeYamlString(description)}`);
  if (canonical) frontmatter.push(`canonical: ${escapeYamlString(canonical)}`);

  const sections: string[] = [];
  if (frontmatter.length > 0) {
    sections.push(`---\n${frontmatter.join("\n")}\n---`);
  }
  if (bodyBlocks.length > 0) {
    sections.push(bodyBlocks.join("\n\n"));
  }

  return `${sections.join("\n\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}
