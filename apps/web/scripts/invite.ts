import { INVITE } from "../../worker/src/invitation.ts";
import { deployments, isDeployment } from "../deployments.ts";
import { ask, findDatabase, LOCAL, migrateLocal } from "./cf.ts";
import { LOCAL_DATABASE } from "./local.ts";

const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const [environment, email, ...rest] = process.argv.slice(2);
if (
  !(environment === "local" || isDeployment(environment)) ||
  !email ||
  rest.length > 0
) {
  fail("Usage: pnpm invite <local|development|production> <email>");
}
if (!ADDRESS.test(email ?? "")) {
  fail("That is not an email address.");
}

const target = () => {
  if (!isDeployment(environment)) {
    migrateLocal();
    return [LOCAL_DATABASE, ...LOCAL];
  }
  const { database } = deployments[environment];
  return [
    findDatabase(database) ??
      fail(`There is no ${environment} database. Deploy it first.`),
  ];
};

const [result] = ask<{ results: { rows: number[][] } }[]>(
  "d1",
  "raw",
  ...target(),
  "--sql",
  INVITE,
  "--params",
  email ?? ""
);
const used = result?.results.rows[0]?.[0];
if (used === undefined) {
  fail("The database did not confirm the invitation.");
}
console.log(
  used
    ? "This person already joined. Nothing changed."
    : `Invited to ${environment}. They can now sign in with Google.`
);
