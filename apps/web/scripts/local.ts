/** Where the local server keeps its data. */
export const LOCAL_STATE = process.env.PINGO_STATE ?? ".cloudflare/state";

export const LOCAL_PORT = Number(process.env.PINGO_PORT ?? 5173);

/** Names the local identity database. Deployed ones are found by name. */
export const LOCAL_DATABASE = "00000000-0000-4000-8000-000000000001";

/**
 * Runs SQL in the local identity database, through the server that has it open.
 * `cf d1 --local` would open the same file from a second process, and then
 * whichever of the two writes while the other does fails with `SQLITE_BUSY`.
 */
export const askLocalDatabase = async (statement: {
  readonly params: readonly string[];
  readonly sql: string;
}): Promise<unknown> => {
  const response = await fetch(
    `http://localhost:${LOCAL_PORT}/cdn-cgi/local/explorer/api/d1/database/${LOCAL_DATABASE}/raw`,
    {
      body: JSON.stringify(statement),
      headers: { "content-type": "application/json" },
      method: "POST",
    }
  );
  if (!response.ok) {
    throw new Error(`The local database answered ${response.status}.`);
  }
  const { result } = (await response.json()) as { result: unknown };
  return result;
};
