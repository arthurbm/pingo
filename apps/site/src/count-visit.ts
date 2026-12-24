import { DOMAIN } from "../domain.ts";
import { COUNTER, COUNTER_SITE } from "./visits.ts";

/**
 * Lets Cloudflare count the visit, only on the public address: neither a copy,
 * a trial nor the app is counted. It runs once the page has loaded, so nobody
 * waits for it, and the page does not depend on it.
 */
const count = () => {
  const script = document.createElement("script");
  script.type = "module";
  script.src = COUNTER;
  script.dataset.cfBeacon = JSON.stringify({ token: COUNTER_SITE });
  document.head.append(script);
};

if (location.hostname === DOMAIN) {
  if (document.readyState === "complete") {
    count();
  } else {
    addEventListener("load", count, { once: true });
  }
}
