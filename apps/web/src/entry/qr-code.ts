import type { Html } from "effect/ui/html";
import { generate } from "lean-qr/nano";

/** The empty border every reader needs, in modules. */
const QUIET = 4;

/**
 * A QR code, made here so that no other service sees what it holds. Dark on
 * light whatever the theme, because many readers do not see the inverse.
 */
export const QrCode = <M>(
  h: Html.H<M>,
  content: string,
  label: string,
  /** Nobody can use it any more. */
  dead = false
) => {
  const code = generate(content);
  const at = Array.from({ length: code.size }, (_, index) => index);
  const path = at
    .flatMap((y) =>
      at
        .filter((x) => code.get(x, y))
        .map((x) => `M${x + QUIET} ${y + QUIET}h1v1h-1z`)
    )
    .join("");
  const size = code.size + QUIET * 2;
  return h.svg
    .class(
      "block w-full rounded-2xl bg-fg text-bg transition-opacity duration-swap ease-out",
      dead && "opacity-40"
    )
    .attrs({
      "aria-hidden": dead ? "true" : undefined,
      "aria-label": label,
      "data-plane": "code",
      role: "img",
      "shape-rendering": "crispEdges",
      viewBox: `0 0 ${size} ${size}`,
    })
    .children(h.path.attrs({ d: path, fill: "currentColor" }));
};
