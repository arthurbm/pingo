import { execFileSync } from "node:child_process";

/** The commit of a folder, which says so when something was changed since. */
export const commitIn = (folder: string) =>
  execFileSync(
    "git",
    ["describe", "--always", "--dirty", "--abbrev=40", "--exclude=*"],
    { cwd: folder, encoding: "utf8" }
  ).trim();
