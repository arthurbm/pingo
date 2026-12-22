import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import decode from "jsqr";

/** Every pixel of a picture, which only a browser here can tell. */
const pixelsOf = async (page: Page, picture: Buffer) => {
  const { data, height, width } = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes]));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0);
    const all = context?.getImageData(0, 0, image.width, image.height).data;
    // Millions of numbers, which take twenty seconds to arrive one by one.
    const reader = new FileReader();
    const read = new Promise((resolve) => {
      reader.addEventListener("load", resolve);
    });
    reader.readAsDataURL(new Blob(all ? [all] : []));
    await read;
    return {
      data: String(reader.result).split(",")[1] ?? "",
      height: image.height,
      width: image.width,
    };
  }, picture.toString("base64"));
  return {
    data: new Uint8ClampedArray(Buffer.from(data, "base64")),
    height,
    width,
  };
};

/** What the QR code on screen says, read from the picture of the whole page. */
export const scan = async (page: Page) => {
  await expect(page.getByRole("img", { name: "QR code" })).toBeVisible();
  const { data, height, width } = await pixelsOf(page, await page.screenshot());
  // Not every reader tries a light code on a dark page, so this one does not.
  const found = decode(data, width, height, {
    inversionAttempts: "dontInvert",
  });
  expect(found, "a QR code that can be read").not.toBeNull();
  return found?.data ?? "";
};
