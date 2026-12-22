const GROUPS = 8;

/**
 * What counts as one address. A home or a phone gets a whole /64 of IPv6, and
 * could otherwise use a new address for every request.
 */
export const networkOf = (request: { readonly headers: Headers }) => {
  const address = request.headers.get("cf-connecting-ip") ?? "";
  if (!address.includes(":")) {
    return address;
  }
  const [start = "", end] = address.split("::");
  const before = start.split(":").filter(Boolean);
  const after = end?.split(":").filter(Boolean) ?? [];
  const zeros = Array.from(
    { length: GROUPS - before.length - after.length },
    () => "0"
  );
  return [...before, ...zeros, ...after]
    .slice(0, GROUPS / 2)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
};
