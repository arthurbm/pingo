import { expect, it } from "vitest";
import { blocksOf, piecesOf, sheetsOf } from "../src/notes/reading-blocks.ts";

/** Links as `[address]` and code as `<code>`, to see them in the text. */
const marked = (text: string) =>
  piecesOf(text)
    .map(({ href, kind, text: words }) => {
      if (kind === "link") {
        return `[${words}]${href === words ? "" : `(${href})`}`;
      }
      return kind === "code" ? `<${words}>` : words;
    })
    .join("");

it.each([
  ["veja https://a.com/b?c=1#d agora", "veja [https://a.com/b?c=1#d] agora"],
  ["Fim: https://a.com/b.", "Fim: [https://a.com/b]."],
  ["(https://a.com/b_(c)) e", "([https://a.com/b_(c)]) e"],
  ["[site](http://a.com/x)!", "[site]([http://a.com/x])!"],
  ["**https://a.com/x**", "**[https://a.com/x]**"],
  ["“https://a.com/x”", "“[https://a.com/x]”"],
  ["HTTPS://A.com", "[HTTPS://A.com](https://a.com/)"],
  ["mailto:ana@a.com, ok", "[mailto:ana@a.com], ok"],
  // Nothing else opens anything.
  ["javascript:alert(1)", "javascript:alert(1)"],
  ["data:text/html,<b>x</b>", "data:text/html,<b>x</b>"],
  ["file:///etc/passwd ftp://a.com", "file:///etc/passwd ftp://a.com"],
  ["xhttps://a.com https:// http://", "xhttps://a.com https:// http://"],
  ["https://[a mailto:", "https://[a mailto:"],
  // Code keeps its marks, and an address in it is code.
  ["use `npm i` e `https://a.com`.", "use <`npm i`> e <`https://a.com`>."],
  ["``a ` b`` e `", "<``a ` b``> e `"],
  ["um ` sozinho\ne outro `", "um ` sozinho\ne outro `"],
])("finds links and code in %s", (text, expected) => {
  expect(marked(text)).toBe(expected);
});

const FENCED = "antes\n\n```ts\nconst a = `b`;\n```\ndepois\n~~~\nx\n~~~";

it("sets fenced code apart, and leaves an open fence as text", () => {
  expect(blocksOf(FENCED).map(({ code, text }) => [code, text])).toEqual([
    [false, "antes\n\n"],
    [true, "```ts\nconst a = `b`;\n```\n"],
    [false, "depois\n"],
    [true, "~~~\nx\n~~~"],
  ]);
  expect(blocksOf("a\n```\nb")).toEqual([
    { code: false, cut: false, first: true, last: true, text: "a\n```\nb" },
  ]);
});

it.each([
  ["one long line", "uma frase qualquer. ".repeat(25_000)],
  ["many short lines", "linha\n".repeat(80_000)],
  ["one word", "x".repeat(490_000)],
  ["pairs that must not break", "🙂".repeat(120_000)],
  ["line ends of all kinds", "a\r\nb\rc\n\n".repeat(50_000)],
  ["long code", `\`\`\`\n${"const a = 1;\n".repeat(30_000)}\`\`\``],
  ["a long address", `veja https://a.com/${"x".repeat(140_000)} fim`],
])("splits %s into parts that give back the same text", (_, text) => {
  const blocks = blocksOf(text);
  expect(blocks.map((block) => block.text).join("") === text).toBe(true);
  expect(blocks.length).toBeGreaterThan(10);
  expect(
    Math.max(...blocks.map((block) => block.text.length))
  ).toBeLessThanOrEqual(12_000);
  for (const { cut, text: part } of blocks) {
    const pieces = piecesOf(part, cut);
    expect(pieces.map((piece) => piece.text).join("") === part).toBe(true);
    // Half an address would lead somewhere else.
    expect(pieces.some(({ kind }) => kind === "link")).toBe(false);
    expect(part.isWellFormed()).toBe(true);
  }
});

it("keeps a text of ordinary length in one part", () => {
  const text = `${"Uma frase. ".repeat(500)}\n\nhttps://a.com`;
  expect(blocksOf(text)).toHaveLength(1);
  expect(blocksOf("")).toHaveLength(1);
});

it("puts many bits of code together, and loses none", () => {
  const text = "um pouco:\n```\nconst a = 1;\n```\n".repeat(2000);
  const sheets = sheetsOf(text);
  expect(blocksOf(text)).toHaveLength(4000);
  expect(sheets.length).toBeLessThan(50);
  expect(
    sheets.flatMap(({ blocks }) => blocks.map((block) => block.text)).join("")
  ).toBe(text);
});
