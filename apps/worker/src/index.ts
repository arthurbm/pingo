import { signedInBrowser } from "./identity.ts";
import { makeWorker } from "./worker.ts";

export { OwnerObject } from "./owner-object.ts";

export default makeWorker(signedInBrowser);
