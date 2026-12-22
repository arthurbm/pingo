import type { Html } from "effect/ui/html";

const shapes = {
  back: "M19 12H5m6-7-7 7 7 7",
  book: "M12 6q-3-2.5-9-2v14.5q6-.5 9 2 3-2.5 9-2V4q-6-.5-9 2v14.5",
  briefcase:
    "M4 8h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8M8.5 8V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V8M2.5 13h19",
  bulb: "M9 18h6M10 21h4M8.5 15.5a6.5 6.5 0 1 1 7 0Q15 16 15 18H9q0-2-.5-2.5",
  check: "M4 13l5 5 11-12",
  clock: "M3 11a9 9 0 1 1 2 7m-2-8V5m0 5h5M12 7v5l3 2",
  close: "M6 6l12 12M6 18 18 6",
  computer: "M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M12 18v3m-4 0h8",
  copy: "M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2M15 5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2",
  drop: "M12 3q-6.5 6.5-6.5 11.2a6.5 6.5 0 0 0 13 0Q18.5 9.5 12 3M9 15a3 3 0 0 0 3 3",
  down: "M6 9l6 6 6-6",
  forward: "M9 6l6 6-6 6",
  inbox:
    "M3 13l2.8-8h12.4l2.8 8v5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18zM3 13h5l1.5 2.5h5L16 13h5",
  leave: "M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9",
  list: "M4 6h16M4 12h16M4 18h10",
  lock: "M5 12a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM8 10V7a4 4 0 1 1 8 0v3",
  pen: "M13 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-7M10 14l1-4 7.5-7.5q1.5-1.5 3 0t0 3L14 13z",
  phone:
    "M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2M11 18.5h2",
  plus: "M12 4v16M4 12h16",
  restore: "M4 9h10.5a5.5 5.5 0 0 1 0 11H8M8 4.5 3.5 9 8 13.5",
  search: "M20.5 20.5l-5-5M17.5 10.4a7.1 7.1 0 1 0-14.2 0 7.1 7.1 0 0 0 14.2 0",
  trash:
    "M4 6.5h16M9 6.5V4.8A1.3 1.3 0 0 1 10.3 3.5h3.4A1.3 1.3 0 0 1 15 4.8v1.7M6 6.5l.8 12a2 2 0 0 0 2 1.9h6.4a2 2 0 0 0 2-1.9l.8-12M10 10.5v6M14 10.5v6",
  versions:
    "M9 8h9.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 9 8M4 16V4.5A1.5 1.5 0 0 1 5.5 3H15M11 12.5h5.5M11 16h3.5",
};

export type IconName = keyof typeof shapes;

/** A decorative icon. The control around it carries the name. */
export const Icon = <M>(h: Html.H<M>, name: IconName) =>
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
