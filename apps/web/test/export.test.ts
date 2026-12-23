import type { Note } from "@pingo/domain";
import { expect, it } from "vitest";
import { exportFiles } from "../src/export/export-files.ts";

const NOW = Date.UTC(2026, 11, 22, 15);
const places = { active: "Notas", archived: "Arquivo", trashed: "Lixeira" };
let count = 0;
const note = (change: Partial<Note>): Note => {
  count += 1;
  return {
    body: "texto",
    collection: null,
    editedAt: NOW,
    id: `00000000-0000-4000-8000-${String(count).padStart(12, "0")}`,
    revision: 1,
    title: "",
    ...change,
  };
};
const filesOf = (notes: readonly Note[], trash: readonly Note[] = []) =>
  exportFiles(
    { collections: [], labels: [], notes, pins: [], trash },
    { empty: "Nota vazia", now: NOW, places }
  );
const namesOf = (...titles: readonly string[]) =>
  filesOf(titles.map((title) => note({ title })))
    .slice(1)
    .map(({ path }) => path.slice("Notas/".length));

it("names each file so that Windows, macOS and Linux all take it", () => {
  expect(
    namesOf(
      "Ata: reunião 10/12",
      'O que é "isto"? <b>*',
      "a\\b|c\td\ne",
      "CON",
      "nul.txt",
      "..fim. . ",
      "???",
      "  ",
      "👩‍💻 família 日本語",
      "de\u202Etrás\u0000 pra frente"
    )
  ).toEqual([
    "Ata- reunião 10-12.md",
    "O que é isto b.md",
    "a-b-c d e.md",
    "_CON.md",
    "_nul.txt.md",
    "fim.md",
    // With nothing left of the title, the text says what it is.
    "texto.md",
    "texto (2).md",
    "👩‍💻 família 日本語.md",
    "detrás pra frente.md",
  ]);
  // 255 bytes is what Linux takes, and an emoji is never cut in half.
  for (const long of ["ã", "👩‍💻", "e\u0301\u0300", "x"]) {
    const [name = ""] = namesOf(long.repeat(200));
    expect(new TextEncoder().encode(name).length).toBeLessThan(220);
    expect(
      name.slice(0, -".md".length).replaceAll(long.normalize("NFC"), "")
    ).toBe("");
  }
});

it("never gives two notes one name, whatever the system tells apart", () => {
  const names = namesOf(
    "Ata",
    "ata",
    "ATA (2)",
    "Ata?",
    "ação",
    "ac\u0327a\u0303o",
    "Ata"
  );

  expect(names).toEqual([
    "Ata.md",
    "ata (2).md",
    "ATA (2) (2).md",
    "Ata (3).md",
    "ação.md",
    "ação (2).md",
    "Ata (4).md",
  ]);
});

it("keeps everything but the text in the JSON file", () => {
  const work = "10000000-0000-4000-8000-000000000000";
  const pinned = note({
    collection: work,
    labels: ["prompts"],
    title: " Título ",
  });
  const archived = note({ archived: true, body: "\n\n# Ideia\n" });
  const trashed = note({ body: "", eraseAt: NOW + 1000, title: "fora" });
  const [json, ...files] = exportFiles(
    {
      collections: [
        {
          color: "blue",
          favorite: true,
          icon: "briefcase",
          id: work,
          name: "Trabalho",
          sharedUntil: 5,
          symbol: "code",
        },
      ],
      labels: ["prompts", "sem nota"],
      notes: [archived, pinned],
      pins: [pinned.id],
      trash: [trashed],
    },
    { empty: "Nota vazia", now: NOW, places }
  );

  expect(files.map(({ path, text }) => [path, text])).toEqual([
    ["Arquivo/Ideia.md", "\n\n# Ideia\n"],
    ["Notas/Título.md", "texto"],
    ["Lixeira/fora.md", ""],
  ]);
  expect(json?.path).toBe("pingo.json");
  expect(JSON.parse(json?.text ?? "")).toEqual({
    collections: [
      {
        color: "blue",
        favorite: true,
        icon: "code",
        id: work,
        name: "Trabalho",
      },
    ],
    exportedAt: "2026-12-22T15:00:00.000Z",
    format: "pingo-export",
    labels: ["prompts", "sem nota"],
    notes: [
      {
        collection: null,
        editedAt: "2026-12-22T15:00:00.000Z",
        file: "Arquivo/Ideia.md",
        id: archived.id,
        labels: [],
        state: "archived",
        title: "",
      },
      {
        collection: work,
        editedAt: "2026-12-22T15:00:00.000Z",
        file: "Notas/Título.md",
        id: pinned.id,
        labels: ["prompts"],
        pin: 1,
        state: "active",
        title: " Título ",
      },
      {
        collection: null,
        editedAt: "2026-12-22T15:00:00.000Z",
        eraseAt: "2026-12-22T15:00:01.000Z",
        file: "Lixeira/fora.md",
        id: trashed.id,
        labels: [],
        state: "trashed",
        title: "fora",
      },
    ],
    version: 1,
  });
});
