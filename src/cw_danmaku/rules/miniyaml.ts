type Line = [number, string];

function stripComment(line: string): string {
  const out: string[] = [];
  let quote: string | null = null;
  for (const ch of line) {
    if (quote) {
      out.push(ch);
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out.push(ch);
      continue;
    }
    if (ch === "#") break;
    out.push(ch);
  }
  return out.join("").replace(/\s+$/, "");
}

function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let buf: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  for (const ch of text) {
    if (quote) {
      buf.push(ch);
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf.push(ch);
      continue;
    }
    if (ch === "[" || ch === "{") depth += 1;
    else if (ch === "]" || ch === "}") depth -= 1;
    if (ch === sep && depth === 0) {
      parts.push(buf.join(""));
      buf = [];
      continue;
    }
    buf.push(ch);
  }
  if (buf.length > 0) parts.push(buf.join(""));
  return parts.map((p) => p.trim()).filter((p) => p !== "");
}

function splitKey(content: string): [string | null, string] {
  let depth = 0;
  let quote: string | null = null;
  for (let idx = 0; idx < content.length; idx++) {
    const ch = content[idx];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "[" || ch === "{") {
      depth += 1;
      continue;
    }
    if (ch === "]" || ch === "}") {
      depth -= 1;
      continue;
    }
    if (ch === ":" && depth === 0) {
      if (idx + 1 === content.length || content[idx + 1] === " ") {
        return [content.slice(0, idx).trim(), content.slice(idx + 1).trim()];
      }
    }
  }
  return [null, content];
}

function unquote(text: string): string {
  if (
    text.length >= 2 &&
    text[0] === text[text.length - 1] &&
    (text[0] === '"' || text[0] === "'")
  ) {
    const inner = text.slice(1, -1);
    if (text[0] === "'") return inner.replace(/''/g, "'");
    return inner.replace(/\\"/g, '"').replace(/\\n/g, "\n");
  }
  return text;
}

function parseScalar(rawText: string): unknown {
  const text = rawText.trim();
  if (text === "") return null;
  if (text[0] === "{") return parseFlowMap(text);
  if (text[0] === "[") return parseFlowList(text);
  if (text[0] === '"' || text[0] === "'") return unquote(text);
  const low = text.toLowerCase();
  if (low === "null" || low === "~") return null;
  if (low === "true") return true;
  if (low === "false") return false;
  if (/^-?\d+$/.test(text)) return Number.parseInt(text, 10);
  if (/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
    const f = Number.parseFloat(text);
    if (Number.isFinite(f)) return f;
  }
  return text;
}

function parseFlowMap(text: string): Record<string, unknown> {
  const inner = text.slice(1, -1);
  const result: Record<string, unknown> = {};
  for (const part of splitTop(inner, ",")) {
    const [key, value] = splitKey(part);
    if (key === null) continue;
    result[key] = value !== "" ? parseScalar(value) : null;
  }
  return result;
}

function parseFlowList(text: string): unknown[] {
  const inner = text.slice(1, -1);
  return splitTop(inner, ",").map((part) => parseScalar(part));
}

function clean(text: string): Line[] {
  const lines: Line[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const stripped = stripComment(raw);
    if (stripped.trim() === "") continue;
    const indent = stripped.length - stripped.replace(/^ +/, "").length;
    lines.push([indent, stripped.trim()]);
  }
  return lines;
}

function parseBlock(lines: Line[], i: number, indent: number): [unknown, number] {
  if (i >= lines.length) return [null, i];
  const content = lines[i][1];
  if (content.startsWith("- ")) return parseList(lines, i, indent);
  return parseMap(lines, i, indent);
}

function parseMap(
  lines: Line[],
  i: number,
  indent: number
): [Record<string, unknown>, number] {
  const result: Record<string, unknown> = {};
  while (i < lines.length) {
    const [lineIndent, content] = lines[i];
    if (lineIndent < indent) break;
    if (lineIndent > indent) throw new Error(`缩进异常：${content}`);
    if (content.startsWith("- ")) break;
    const [key, value] = splitKey(content);
    if (key === null) throw new Error(`无法解析的行：${content}`);
    if (value !== "") {
      result[key] = parseScalar(value);
      i += 1;
    } else {
      i += 1;
      if (i < lines.length && lines[i][0] > indent) {
        const [val, nextIdx] = parseBlock(lines, i, lines[i][0]);
        result[key] = val;
        i = nextIdx;
      } else {
        result[key] = null;
      }
    }
  }
  return [result, i];
}

function parseList(lines: Line[], i: number, indent: number): [unknown[], number] {
  const result: unknown[] = [];
  while (i < lines.length) {
    const [lineIndent, content] = lines[i];
    if (lineIndent !== indent || !content.startsWith("- ")) break;
    const rest = content.slice(2).trim();
    if (rest === "") {
      i += 1;
      if (i < lines.length && lines[i][0] > indent) {
        const [item, nextIdx] = parseBlock(lines, i, lines[i][0]);
        result.push(item);
        i = nextIdx;
      } else {
        result.push(null);
      }
      continue;
    }
    const [key] = splitKey(rest);
    if (key !== null) {
      lines[i] = [indent + 2, rest];
      const [item, nextIdx] = parseMap(lines, i, indent + 2);
      result.push(item);
      i = nextIdx;
      continue;
    }
    result.push(parseScalar(rest));
    i += 1;
  }
  return [result, i];
}

export function loadMiniYaml(text: string): unknown {
  const lines = clean(text);
  if (lines.length === 0) return {};
  const [value] = parseBlock(lines, 0, lines[0][0]);
  return value;
}
