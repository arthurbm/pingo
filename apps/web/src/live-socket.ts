import { LIVE_PATH, OWNER_PARAMETER } from "@pingo/domain";
import { Layer } from "effect";
import { Socket } from "effect/socket";

/**
 * The live connection of a personal browser starts before the app does. The
 * server can then answer while the device reads its notes and the page draws,
 * instead of after that.
 */

/** Where the live connection of a page of this owner is. */
export const liveAddress = (owner: string) => {
  const url = new URL(LIVE_PATH, location.origin.replace("http", "ws"));
  url.searchParams.set(OWNER_PARAMETER, owner);
  return url.href;
};

let early: WebSocket | undefined;

/** Keeps what comes until somebody listens, and then hands it over in order. */
const keepUntilHeard = (socket: WebSocket) => {
  const waiting: MessageEvent[] = [];
  const keep = (event: MessageEvent) => waiting.push(event);
  socket.addEventListener("message", keep);
  const listen = socket.addEventListener.bind(socket);
  socket.addEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean
  ) => {
    listen(type, listener, options);
    if (type === "message") {
      socket.removeEventListener("message", keep);
      for (const event of waiting.splice(0)) {
        if (typeof listener === "function") {
          listener.call(socket, event);
        } else {
          listener.handleEvent(event);
        }
      }
    }
  };
};

export const connectEarly = (owner: string) => {
  early = new WebSocket(liveAddress(owner));
  keepUntilHeard(early);
};

/** Opens a connection, or takes the one that started early. Only once. */
export const liveSockets = Layer.succeed(Socket.WebSocketConstructor)(
  (address) => {
    const started = early;
    early = undefined;
    // One that failed meanwhile told nobody, so another one finds out why.
    return started &&
      started.url === address &&
      started.readyState <= WebSocket.OPEN
      ? started
      : new WebSocket(address);
  }
);
