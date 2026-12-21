export type MdNode =
  | { type: "element"; tag: string; props: Record<string, unknown>; children: MdNode[] }
  | { type: "text"; value: string };

export function markdownToNodes(source: string): MdNode[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const nodes: MdNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const fence = /^(```+|~~~+)(.*)$/.exec(line);
    if (fence) {
      const marker = fence[1]!;
      const lang = fence[2]!.trim();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.startsWith(marker)) {
        body.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length) i += 1;
      nodes.push({
        type: "element",
        tag: "box",
        props: { variant: "code", language: lang || undefined },
        children: [{ type: "text", value: body.join("\n") }],
      });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      nodes.push({
        type: "element",
        tag: "heading",
        props: { level: heading[1]!.length },
        children: parseInline(heading[2]!),
      });
      i += 1;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      nodes.push({ type: "element", tag: "divider", props: {}, children: [] });
      i += 1;
      continue;
    }
    if (/^\s*\|.+\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i + 1]!)) {
      const table = readTable(lines, i);
      nodes.push(table.node);
      i = table.end;
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const list = readList(lines, i);
      nodes.push(list.node);
      i = list.end;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i]!)) {
        quote.push(lines[i]!.replace(/^\s*>\s?/, ""));
        i += 1;
      }
      nodes.push({
        type: "element",
        tag: "box",
        props: { variant: "quote" },
        children: markdownToNodes(quote.join("\n")),
      });
      continue;
    }
    const para: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !/^(#{1,6})\s+/.test(lines[i]!) &&
      !/^(```+|~~~+)/.test(lines[i]!) &&
      !/^\s*[-*+]\s+/.test(lines[i]!) &&
      !/^\s*\d+\.\s+/.test(lines[i]!) &&
      !/^\s*\|.+\|\s*$/.test(lines[i]!)
    ) {
      para.push(lines[i]!);
      i += 1;
    }
    nodes.push({
      type: "element",
      tag: "text",
      props: { variant: "body" },
      children: parseInline(para.join(" ")),
    });
  }
  return nodes;
}

function readList(lines: string[], start: number): { node: MdNode; end: number } {
  const ordered = /^\s*\d+\.\s+/.test(lines[start]!);
  const items: MdNode[] = [];
  let i = start;
  while (i < lines.length && (ordered ? /^\s*\d+\.\s+/.test(lines[i]!) : /^\s*[-*+]\s+/.test(lines[i]!))) {
    const text = lines[i]!.replace(ordered ? /^\s*\d+\.\s+/ : /^\s*[-*+]\s+/, "");
    items.push({
      type: "element",
      tag: "text",
      props: { variant: "body" },
      children: parseInline(text),
    });
    i += 1;
  }
  return {
    node: {
      type: "element",
      tag: "stack",
      props: { variant: ordered ? "ol" : "ul", gap: 6 },
      children: items,
    },
    end: i,
  };
}

function readTable(lines: string[], start: number): { node: MdNode; end: number } {
  const rows: string[][] = [];
  let i = start;
  while (i < lines.length && /^\s*\|.+\|\s*$/.test(lines[i]!)) {
    if (!/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i]!)) {
      rows.push(
        lines[i]!
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => cell.trim()),
      );
    }
    i += 1;
  }
  return {
    node: {
      type: "element",
      tag: "table",
      props: { rows },
      children: [],
    },
    end: i,
  };
}

export function parseInline(text: string): MdNode[] {
  const nodes: MdNode[] = [];
  let i = 0;
  let buf = "";
  const flush = () => {
    if (buf) {
      nodes.push({ type: "text", value: buf });
      buf = "";
    }
  };
  while (i < text.length) {
    if (text.startsWith("**", i) || text.startsWith("__", i)) {
      const token = text.slice(i, i + 2);
      const end = text.indexOf(token, i + 2);
      if (end !== -1) {
        flush();
        nodes.push({
          type: "element",
          tag: "text",
          props: { weight: "bold", inline: true },
          children: parseInline(text.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }
    if ((text[i] === "*" || text[i] === "_") && text[i + 1] !== text[i]) {
      const token = text[i]!;
      const end = text.indexOf(token, i + 1);
      if (end !== -1) {
        flush();
        nodes.push({
          type: "element",
          tag: "text",
          props: { italic: true, inline: true },
          children: parseInline(text.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        flush();
        nodes.push({
          type: "element",
          tag: "text",
          props: { variant: "code", inline: true },
          children: [{ type: "text", value: text.slice(i + 1, end) }],
        });
        i = end + 1;
        continue;
      }
    }
    const link = /^\[([^\]]+)\]\(([^)]+)\)/.exec(text.slice(i));
    if (link) {
      flush();
      nodes.push({
        type: "element",
        tag: "text",
        props: { href: link[2], inline: true },
        children: [{ type: "text", value: link[1]! }],
      });
      i += link[0].length;
      continue;
    }
    buf += text[i];
    i += 1;
  }
  flush();
  return nodes;
}
