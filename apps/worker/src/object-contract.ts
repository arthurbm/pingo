/**
 * After a deployment, Cloudflare runs the old and the new version at once for a
 * while: about a minute at most when measured, and up to 5 minutes for an active
 * object by its documentation. See ADR 0001. A Worker of one version can then
 * reach an object of the other.
 *
 * Each would miss a check that the other one leaves to it. So neither uses what
 * comes from another contract, and the page gets a 503. It takes that for a lost
 * connection: it keeps its text and sends the same request again. Every request
 * may be repeated, because the object may have done it already.
 *
 * Raise the number when the Worker or the object starts to rely on something
 * new from the other: a header, what one means, or a check that moved. A method
 * that the other side lacks fails by itself.
 */
const CONTRACT = "owner-object-2";

/** The object names its contract here. */
const CONTRACT_HEADER = "x-pingo-contract";

/**
 * Addresses a request to an object of this contract. It is the host name,
 * because the Worker before this passes on any header that a browser invents,
 * and never another host.
 */
export const toObject = (request: Request) => {
  const url = new URL(request.url);
  url.hostname = CONTRACT;
  return new Request(url, request);
};

export const isForThisObject = ({ url }: Request) =>
  new URL(url).hostname === CONTRACT;

export const signed = (answer: Response) => {
  answer.headers.set(CONTRACT_HEADER, CONTRACT);
  return answer;
};

export const isSigned = ({ headers }: Response) =>
  headers.get(CONTRACT_HEADER) === CONTRACT;

export const otherVersion = () => new Response(null, { status: 503 });
