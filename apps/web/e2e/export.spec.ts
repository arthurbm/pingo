import { execFileSync } from "node:child_process";
import { expect, test } from "./browsers.ts";
import { backToNotes, startNote } from "./computer.ts";
import { seed } from "./people.ts";

const DATED = /^pingo-\d{4}-\d\d-\d\d\.zip$/u;

/** Python checks every sum, name and date of the file while it reads it. */
const READ = `import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
print(json.dumps({i.filename: z.read(i).hex() for i in z.infolist()}))`;

test("a phone downloads every note as it was written, and hears what is missing", async ({
  phone,
}) => {
  const body = "\uFEFF  \r\nação 👩🏽‍💻\n\n\t`x`  \n";
  await seed(phone, ["antiga", body]);
  const page = await phone.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Pingo, menu" }).tap();
  await page.getByRole("menuitem", { name: "Exportar notas" }).tap();
  const trash = page.getByRole("checkbox", { name: "Incluir a Lixeira" });
  await expect(trash).not.toBeChecked();

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar" }).tap();
  const file = await downloading;

  expect(file.suggestedFilename()).toMatch(DATED);
  await expect(page.getByText("O arquivo tem 2 notas.")).toBeVisible();
  const read = execFileSync("python3", ["-c", READ, await file.path()], {
    encoding: "utf8",
  });
  const { "pingo.json": json, ...notes } = JSON.parse(read);
  expect(notes).toEqual({
    "Notas/antiga.md": Buffer.from("antiga").toString("hex"),
    "Notas/ação 👩🏽‍💻.md": Buffer.from(body).toString("hex"),
  });
  expect(JSON.parse(Buffer.from(json, "hex").toString()).notes).toHaveLength(2);

  // Text that cannot leave this phone is not left out in silence.
  await page.route("**/api/notes/*", (route) => route.abort());
  await page.getByRole("link", { name: "Voltar às notas" }).tap();
  await (await startNote(page)).fill("no túnel");
  await backToNotes(page);
  await page.getByRole("button", { name: "Pingo, menu" }).tap();
  await page.getByRole("menuitem", { name: "Exportar notas" }).tap();
  await expect(
    page.getByText("1 nota tem texto que ainda não saiu deste aparelho.")
  ).toBeVisible();
  await page.getByRole("button", { name: "Baixar" }).tap();
  await expect(page.getByText("esse texto não está no arquivo")).toBeVisible();
});
