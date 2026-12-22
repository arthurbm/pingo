import type { Html } from "effect/ui/html";

const shapes = {
  back: "M19 12H5m6-7-7 7 7 7",
  check: "M4 13l5 5 11-12",
  clock: "M3 11a9 9 0 1 1 2 7m-2-8V5m0 5h5M12 7v5l3 2",
  close: "M6 6l12 12M6 18 18 6",
  copy: "M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2M15 5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2",
  list: "M4 6h16M4 12h16M4 18h10",
  pen: "M13 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-7M10 14l1-4 7.5-7.5q1.5-1.5 3 0t0 3L14 13z",
  plus: "M12 4v16M4 12h16",
};

/** A decorative icon. The control around it carries the name. */
export const Icon = <M>(h: Html.H<M>, name: keyof typeof shapes) =>
  h.svg
    .class("size-5 flex-none")
    .attrs({
      "aria-hidden": "true",
      fill: "none",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "1.75",
      viewBox: "0 0 24 24",
    })
    .children(h.path.attr("d", shapes[name]));
