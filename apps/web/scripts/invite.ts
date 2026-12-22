import { INVITE } from "../../worker/src/invite.ts";
import { deployments, isDeployment } from "../deployments.ts";
import { ask, fail, findDatabase } from "./cf.ts";
import { askLocalDatabase } from "./local.ts";

const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const [environment, email, ...rest] = process.argv.slice(2);
if (
  !((environment === "local" || isDeployment(environment)) && email) ||
  rest.length > 0
) {
  fail("Usage: pnpm invite <local|development|production> <email>");
}
if (!ADDRESS.test(email ?? "")) {
  fail("That is not an email address.");
}

const invite = () => {
  if (!isDeployment(environment)) {
    return askLocalDatabase({ params: [email ?? ""], sql: INVITE }).catch(() =>
      fail("The local server did not answer. Start `pnpm dev` first.")
    );
  }
  const { database } = deployments[environment];
  return ask(
    "d1",
    "raw",
    findDatabase(database) ??
      fail(`There is no ${environment} database. Deploy it first.`),
    "--sql",
    INVITE,
    "--params",
    email ?? ""
  );
};

const [result] = (await invite()) as { results: { rows: number[][] } }[];
const used = result?.results.rows[0]?.[0];
if (used === undefined) {
  fail("The database did not confirm the invitation.");
}
console.log(
  used
    ? "This person already joined. Nothing changed."
    : `Invited to ${environment}. They can now sign in with Google.`
);
