import { expect, it } from "vitest";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { find, lineOf, passage } from "#search/find";
import { findNear, nearWordIn, readWords } from "#search/near";
import { chosenFrom, hitsIn, shownFrom, stepFrom } from "#search/results";

/** Notes by their text, the last one newest. The text is the ID too. */
const bookOf = (bodies: readonly string[]): NoteBook => ({
  access: "open",
  collections: [],
  complete: true,
  connection: "live",
  labels: [],
  labelsFull: false,
  limited: null,
  device: "kept",
  inbox: true,
  copied: true,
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
  expect(passage(lineOf(LONG), "trem das on")).toMatchObject({
    deep: true,
    match: "Trem das on",
  });
  expect(passage(lineOf("Ação e reação"), "acao")).toEqual({
    after: " e reação",
    before: "",
    deep: false,
    match: "Ação",
  });
  // The accents as separate characters, as a Mac writes them.
  expect(passage(lineOf("Ac\u0327a\u0303o!"), "acao")).toMatchObject({
    after: "!",
    match: "Ac\u0327a\u0303o",
  });
});

it("shows only the newest before anything is typed", () => {
  expect(hitsIn(BOOK, " ")?.exact).toHaveLength(6);
  expect(hitsIn(undefined, "")).toBeNull();
});

it("keeps the highlight on its note while others come and go", () => {
  const asked = {
    active: null,
    held: { exact: ["nota b", "nota a"], near: [] },
    query: "nota",
  };
  const more = bookOf(["nota a", "nota b", "nota c", "outra"]);
  expect(idsOf(shownFrom(more, asked).exact)).toEqual([
    "nota b",
    "nota a",
    "nota c",
  ]);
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
  const nothing = { exact: [], near: [] };
  expect(
    stepFrom(bookOf([]), { active: null, held: nothing, query: "" }, 1)
  ).toBe(null);
});

/** With every word of the notes read, as a moment after the search opens. */
const wordsRead = (book: NoteBook) => {
  for (const _ of readWords(book.notes)) {
    // A pause that nobody here needs.
  }
  return book;
};
const near = (book: NoteBook, query: string) =>
  idsOf(findNear(book.notes, query) ?? []);

const NEAR = wordsRead(
  bookOf([
    "Ata: reunião com o CLIENTE.",
    "o cliente pediu a escola",
    "vaga de C# sênior",
    "curso de C++",
    "issue #123 e ABC-123",
    "pão",
    "guarda-chuva",
  ])
);

it.each([
  // One letter wrong, missing or extra, and two that changed places.
  ["reuniso", ["Ata: reunião com o CLIENTE."]],
  ["renião", ["Ata: reunião com o CLIENTE."]],
  ["reuuniao", ["Ata: reunião com o CLIENTE."]],
  ["esocla", ["o cliente pediu a escola"]],
  ["wscola", ["o cliente pediu a escola"]],
  ["Clietne", ["o cliente pediu a escola", "Ata: reunião com o CLIENTE."]],
  ["guarda-chvua", ["guarda-chuva"]],
  ["pao!", []],
  ["pso", ["pão"]],
  // Two mistakes are another word.
  ["esoclz", []],
  // Every other word has to be there.
  ["clietne escola", ["o cliente pediu a escola"]],
  ["vaga de c# sneior", ["vaga de C# sênior"]],
  ["vaga de c+ sneior", []],
  // A code means only itself.
  ["C@", []],
  ["#132", []],
  ["#12", []],
  ["ABD-123", []],
  ["sênior", []],
  ["cliente ata", []],
])("offers for %s the notes with a word one mistake away", (query, found) => {
  expect(near(NEAR, query)).toEqual(found);
});

it("offers no word of a note that left, was erased or lost its access", () => {
  const words = ["Clínica do Dr. Prado", "clinico geral"];
  const before = wordsRead(bookOf(words));
  expect(near(before, "cliniac")).toEqual(["Clínica do Dr. Prado"]);

  // Until its own words are read, a new version of the notes offers none.
  const after = bookOf(words.slice(1));
  expect(findNear(after.notes, "cliniac")).toBeUndefined();
  expect(near(wordsRead(after), "cliniac")).toEqual([]);
  expect(near(wordsRead(bookOf([])), "cliniac")).toEqual([]);

  // Results that were already on screen go with their note.
  const held = hitsIn(before, "cliniac");
  expect(held).toEqual({ exact: [], near: ["Clínica do Dr. Prado"] });
  const asked = { active: null, held, query: "cliniac" };
  expect(shownFrom(after, asked)).toEqual({ exact: [], near: [] });
  expect(chosenFrom(after, asked)).toBeNull();
});

it("marks the word that is near, whole and as it was written", () => {
  const [first, second] = wordsRead(
    bookOf(["preparar o relatório para a reunião", "Pára-choque"])
  ).notes.values();
  const mark = (note: LocalNote | undefined, query: string) => {
    const word = note && nearWordIn(note, query);
    return note && word && passage(lineOf(note.body), word, true).match;
  };
  expect(mark(first, "pata")).toBe("para");
  expect(passage(lineOf(first?.body ?? ""), "para", true).before).toBe(
    "preparar o relatório "
  );
  expect(mark(first, "relatorio da reuinao")).toBe("reunião");
  expect(mark(second, "pata")).toBe("Pára");
});

it("keeps what nearly matches below what matches, and the highlight on its note", () => {
  const book = wordsRead(bookOf(["escola a", "escala b", "escala c"]));
  const held = hitsIn(book, "escala");
  expect(held).toEqual({ exact: ["escala c", "escala b"], near: ["escola a"] });
  const asked = { active: null, held, query: "escala" };
  expect(chosenFrom(book, asked)).toBe("escala c");
  expect(stepFrom(book, asked, -1)).toBe("escola a");
  expect(stepFrom(book, { ...asked, active: "escala b" }, 1)).toBe("escola a");

  // An exact match arrives while the highlight is on a near one.
  const typo = { active: null, held: hitsIn(book, "escila"), query: "escila" };
  expect(chosenFrom(book, typo)).toBe("escala c");
  const more = bookOf(["escola a", "escala b", "escala c", "escila d"]);
  expect(idsOf(shownFrom(more, typo).exact)).toEqual(["escila d"]);
  expect(idsOf(shownFrom(more, typo).near)).toEqual([
    "escala c",
    "escala b",
    "escola a",
  ]);
  expect(chosenFrom(more, typo)).toBe("escala c");
  expect(stepFrom(more, typo, -1)).toBe("escila d");
});
