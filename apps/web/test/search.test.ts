import { expect, it } from "vitest";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { find, passage } from "#search/find";
import { chosenFrom, hitsIn, shownFrom, stepFrom } from "#search/results";

/** Notes by their text, the last one newest. The text is the ID too. */
const bookOf = (bodies: readonly string[]): NoteBook => ({
  access: "open",
  collections: [],
  complete: true,
  connection: "live",
  labels: [],
  labelsFull: false,
  limited: false,
  device: "kept",
  inbox: true,
  left: [],
  notes: new Map(
    bodies.map((body, index): [string, LocalNote] => [
      body,
      {
        archived: false,
        body,
        collection: null,
        copyOf: null,
        draft: false,
        editedAt: index,
        eraseAt: null,
        held: null,
        preserved: false,
        id: body,
        labels: [],
        reach: [null],
        state: { _tag: "Confirmed" },
        title: "",
      },
    ])
  ),
  pins: [],
  trash: new Map(),
});
const idsOf = (notes: readonly LocalNote[]) => notes.map(({ id }) => id);

const REUNIAO = "Reunião:\n\n  levar  o CAFÉ\t#123 ";
const LONG = `${"palavra comum ".repeat(800)}o Trem das onze ${"depois disso ".repeat(200)}`;
const BOOK = bookOf([
  REUNIAO,
  LONG,
  "vaga de C# sênior",
  "curso de C++",
  "issue #1234",
  "seis",
  "sete",
  "oito",
]);

it.each([
  ["c#", ["vaga de C# sênior"]],
  ["C++", ["curso de C++"]],
  ["#1234", ["issue #1234"]],
  ["#123", ["issue #1234", REUNIAO]],
  ["SENIOR", ["vaga de C# sênior"]],
  ["trem DAS on", [LONG]],
  ["reuniao: levar o cafe", [REUNIAO]],
  ["nada disso", []],
])("finds %s without case, accents or line breaks", (query, found) => {
  expect(idsOf(find(BOOK.notes, query))).toEqual(found);
});

it("shows the part of a long text that matched, as it was written", () => {
  expect(passage(LONG, "trem das on")).toMatchObject({
    deep: true,
    match: "Trem das on",
  });
  expect(passage("Ação e reação", "acao")).toEqual({
    after: " e reação",
    before: "",
    deep: false,
    match: "Ação",
  });
  // The accents as separate characters, as a Mac writes them.
  expect(passage("Ac\u0327a\u0303o!", "acao")).toMatchObject({
    after: "!",
    match: "Ac\u0327a\u0303o",
  });
});

it("shows only the newest before anything is typed", () => {
  expect(hitsIn(BOOK, " ")).toHaveLength(6);
  expect(hitsIn(undefined, "")).toBeNull();
});

it("keeps the highlight on its note while others come and go", () => {
  const asked = { active: null, held: ["nota b", "nota a"], query: "nota" };
  const more = bookOf(["nota a", "nota b", "nota c", "outra"]);
  expect(idsOf(shownFrom(more, asked))).toEqual(["nota b", "nota a", "nota c"]);
  expect(chosenFrom(more, asked)).toBe("nota b");

  const less = bookOf(["nota a", "nota c"]);
  expect(chosenFrom(less, asked)).toBeNull();
  // The arrows go on from where it was.
  expect(stepFrom(less, asked, 1)).toBe("nota a");
});

it("steps through the results and around the ends", () => {
  const book = bookOf(["nota a", "nota b", "nota c"]);
  const held = hitsIn(book, "nota");
  const step = (active: string | null, by: -1 | 1) =>
    stepFrom(book, { active, held, query: "nota" }, by);

  expect(step(null, 1)).toBe("nota b");
  expect(step("nota b", 1)).toBe("nota a");
  expect(step("nota a", 1)).toBe("nota c");
  expect(step("nota c", -1)).toBe("nota a");
  expect(stepFrom(bookOf([]), { active: null, held: [], query: "" }, 1)).toBe(
    null
  );
});
