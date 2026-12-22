import { expect, test } from "./browsers.ts";

test("a ping on the phone appears on the computer", async ({
  desktop,
  phone,
}) => {
  const phonePage = await phone.newPage();
  const desktopPage = await desktop.newPage();
  await Promise.all([phonePage.goto("/"), desktopPage.goto("/")]);
  await expect(desktopPage.getByRole("status")).toHaveText("No pings yet.");
  await expect(phonePage.getByRole("status")).toHaveText("Nenhum ping ainda.");

  await phonePage.getByRole("button", { name: "Enviar ping" }).tap();

  await expect(desktopPage.getByRole("status")).toHaveText("1 ping.");
  await expect(phonePage.getByRole("status")).toHaveText("1 ping.");
  await desktopPage.reload();
  await expect(desktopPage.getByRole("status")).toHaveText("1 ping.");
});
