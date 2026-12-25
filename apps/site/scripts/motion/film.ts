import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";

/** One picture for about every tenth of a second. */
const EVERY_MS = 100;

/**
 * Films the page until the answer is called, which puts the pictures together
 * on sheets, in order and numbered. Only the sheets stay. Needs `ffmpeg`.
 */
export const film = async (page: Page) => {
  const folder = mkdtempSync(join(tmpdir(), "pingo-film-"));
  const session = await page.context().newCDPSession(page);
  let count = 0;
  let last = 0;
  session.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const at = (metadata.timestamp ?? 0) * 1000;
    if (at - last >= EVERY_MS) {
      last = at;
      const name = `${String(count).padStart(5, "0")}.jpg`;
      writeFileSync(join(folder, name), Buffer.from(data, "base64"));
      count += 1;
    }
    // Rejected only when the page is already closing.
    session.send("Page.screencastFrameAck", { sessionId }).catch(() => null);
  });
  await session.send("Page.startScreencast", {
    everyNthFrame: 1,
    format: "jpeg",
    quality: 70,
  });

  return async (sheets: string, isWide: boolean) => {
    await session.send("Page.stopScreencast");
    const [columns, rows, width] = isWide ? [6, 5, 330] : [10, 3, 200];
    const number =
      "drawtext=text='%{n}':x=4:y=4:fontsize=16:fontcolor=lime:box=1:boxcolor=black";
    const { error, status } = spawnSync(
      "ffmpeg",
      [
        ...["-loglevel", "error", "-y", "-i", join(folder, "%05d.jpg")],
        "-vf",
        `scale=${width}:-2,${number},tile=${columns}x${rows}:padding=4`,
        ...["-fps_mode", "passthrough", `${sheets}-%02d.jpg`],
      ],
      { stdio: "inherit" }
    );
    rmSync(folder, { recursive: true });
    if (error || status !== 0) {
      throw new Error("No sheets. Is `ffmpeg` installed?");
    }
  };
};
