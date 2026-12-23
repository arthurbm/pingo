/** Where the local server keeps its data. */
export const LOCAL_STATE = process.env.PINGO_STATE ?? ".cloudflare/state";

export const LOCAL_PORT = Number(process.env.PINGO_PORT ?? 5173);

/** Names the local identity database. Deployed ones are found by name. */
export const LOCAL_DATABASE = "00000000-0000-4000-8000-000000000001";
