import type { Gesture, Performance } from "@pingo/mascot";
import { gestureNames, gestures, timingOf } from "@pingo/mascot";
import { showFace } from "@pingo/mascot/live";
import { calm } from "../src/motion.ts";
import type { Device } from "./moments.ts";
import { moments } from "./moments.ts";
import { drops, themes } from "./tones.ts";

/**
 * A page to look at every gesture and every movement. It uses plain elements,
 * so nothing of the app can hide a mistake in the app.
 */
const words: Record<Gesture, readonly [string, string]> = {
  blocked: ["Travou", "Um susto e a exclamação."],
  copied: ["Copiou", "Pisca um olho."],
  done: ["Festa", "Só para algo raro."],
  flight: ["Voando", "A cara durante a volta de avião."],
  glance: ["Olhadinha", "Olha para o que mudou na página e volta."],
  idle: ["À toa", "Pisca, olha em volta e, aos 10 s, espia. Segue o mouse."],
  look: ["Procurando", "Espera ou não achou nada."],
  nap: ["Soneca", "Boceja, respira três vezes e para."],
  rest: ["Parado", "A mesma cara do desenho fixo."],
  saved: ["Guardou", "Só depois da resposta do servidor."],
  waiting: ["Sem conexão", "Um suspiro sob a nuvem cortada."],
  working: ["Enviando", "Acompanha o avião duas vezes."],
  writing: ["Escrevendo", "Uma linha só, com os olhos na ponta."],
};

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  look: string,
  ...children: readonly (Node | string)[]
) => {
  const element = document.createElement(tag);
  element.className = look;
  element.append(...children);
  return element;
};
const button = (label: string, look: string, act: () => void) => {
  const element = make("button", look, label);
  element.type = "button";
  element.addEventListener("click", act);
  return element;
};
const plain =
  "min-h-11 rounded-xl bg-control px-4 font-semibold text-fg aria-pressed:bg-solid aria-pressed:text-on";

/** Plays one gesture in one face, without the rule of a single moving Pingo. */
const playIn = (part: string, large: HTMLElement, small: HTMLElement) => {
  let perform: (performance: Performance) => void = () => undefined;
  const stage = {
    watch: (_: string, watcher: typeof perform) => {
      perform = watcher;
      return () => undefined;
    },
  };
  for (const [host, ground] of [
    [large, true],
    [small, false],
  ] as const) {
    showFace(host, { follows: ground, ground, part, stage }).see(true);
  }
  let turn = 0;
  return (gesture: Gesture, at?: number) => {
    turn += 1;
    const { calm: pose, starts = 0 } = timingOf(gesture);
    const still = at ?? (calm.matches ? pose : undefined);
    perform({
      from: still ?? starts,
      gesture,
      moving: still === undefined,
      turn,
    });
  };
};

const tiles = gestureNames.map((gesture) => {
  const [label, what] = words[gesture];
  const large = make("span", "relative mx-auto mt-8 mb-5 block size-40");
  const small = make("span", "relative block size-11 flex-none");
  const play = playIn(gesture, large, small);
  const tile = make(
    "section",
    "rounded-2xl bg-panel p-4",
    large,
    make(
      "div",
      "flex items-center gap-3",
      small,
      make(
        "div",
        "min-w-0 flex-1",
        make("h3", "font-bold text-fg", label),
        make("p", "text-sm text-soft leading-5", what)
      ),
      button("Tocar", plain, () => play(gesture))
    )
  );
  tile.dataset.gesture = gesture;
  return { gesture, play, tile };
});

const frame = make("iframe", "flex-none border-control bg-bg");
frame.title = "Aparelho";
const looks = {
  computer: "h-176 w-full max-w-280 rounded-2xl border-8",
  phone: "h-184 w-94 rounded-[2rem] border-8",
};

const wait = (millis: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, millis);
  });

type Page = Device["window"];
const isThere = (element: HTMLElement) =>
  element.checkVisibility({ visibilityProperty: true });

/** What a person does, as the app hears it from a real one. */
const handsOn = (page: Page): Device => {
  const { document: paper } = page;
  const nameOf = (element: HTMLElement) =>
    (element.getAttribute("aria-label") ?? element.textContent ?? "").trim();
  const find = (name: string) => {
    const named = Array.from(
      paper.querySelectorAll<HTMLElement>(
        "a, button, [role=menuitem], [role=radio]"
      )
    ).filter((element) => isThere(element) && nameOf(element).startsWith(name));
    if (named[0]) {
      return named[0];
    }
    try {
      return paper.querySelector<HTMLElement>(name);
    } catch {
      return null;
    }
  };
  const at = (element: Element, x = 0.5, y = 0.5) => {
    const box = element.getBoundingClientRect();
    return {
      bubbles: true,
      button: 0,
      cancelable: true,
      clientX: box.left + box.width * x,
      clientY: box.top + box.height * y,
      composed: true,
      isPrimary: true,
      pointerId: 1,
      pointerType: "mouse",
    };
  };
  const pointer = (kind: string, element: Element, more = {}) =>
    element.dispatchEvent(
      new PointerEvent(kind, { ...at(element), buttons: 1, ...more })
    );
  const click = async (name: string) => {
    let element = find(name);
    for (let tries = 0; !element && tries < 20; tries += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: it asks again until it is there.
      await wait(50);
      element = find(name);
    }
    if (element?.matches("[aria-haspopup=menu], [role=menuitem]")) {
      // The kit opens a menu for the first of these, and closes it for the next.
      element.click();
    } else if (element) {
      pointer("pointerdown", element);
      pointer("pointerup", element, { buttons: 0 });
      pointer("click", element, { buttons: 0, detail: 1 });
    }
  };
  return {
    choose: async (card, action) => {
      await click(`${card} [title="Mais ações"]`);
      await wait(350);
      await click(action);
    },
    click,
    drag: async (card, cards) => {
      const element = paper.querySelector(card);
      const grip = element?.querySelector("[data-sortable-handle]");
      if (!(element && grip)) {
        return;
      }
      const start = at(grip);
      const far = element.getBoundingClientRect().width * cards;
      pointer("pointerdown", grip, start);
      const STEPS = 60;
      for (let step = 1; step <= STEPS; step += 1) {
        const part = step / STEPS;
        // biome-ignore lint/performance/noAwaitInLoops: a hand moves a little at a time.
        await wait(16);
        paper.dispatchEvent(
          new PointerEvent("pointermove", {
            ...start,
            buttons: 1,
            clientX: start.clientX + far * part * part * (3 - 2 * part),
            clientY: start.clientY + 26 * Math.sin(Math.PI * part),
          })
        );
      }
      await wait(250);
      paper.dispatchEvent(
        new PointerEvent("pointerup", {
          ...start,
          clientX: start.clientX + far,
        })
      );
    },
    press: async (selector, key) => {
      const element = paper.querySelector<HTMLElement>(selector);
      element?.focus();
      const event = { bubbles: true, cancelable: true, key };
      element?.dispatchEvent(new KeyboardEvent("keydown", event));
      if (key === "Enter") {
        element?.click();
      }
      element?.dispatchEvent(new KeyboardEvent("keyup", event));
      await wait(0);
    },
    tap: click,
    type: async (text) => {
      const field = Array.from(
        paper.querySelectorAll<HTMLElement>("textarea[name=body]")
      ).find(isThere);
      field?.focus();
      for (const letter of text) {
        paper.execCommand("insertText", false, letter);
        // biome-ignore lint/performance/noAwaitInLoops: a person types one letter at a time.
        await wait(45);
      }
    },
    wait,
    window: page,
  };
};

/** What says that a device is ready: it takes text, or shows its notes. */
const READY = {
  computer: "[data-item], [data-pingo=scene]",
  phone: "[data-pingo=scene][data-live]",
  work: '[data-plane="code"]',
};

/** A new device, once it can be used and his face can move. */
const restart = async ({
  device,
  empty = false,
  pins = 0,
}: Partial<(typeof moments)[number]> = {}): Promise<Device> => {
  const kind = device ?? "phone";
  frame.className = `flex-none border-control bg-bg ${looks[device ? "computer" : "phone"]}`;
  const loaded = new Promise((resolve) => {
    frame.addEventListener("load", resolve, { once: true });
  });
  const options = [kind, empty && "empty", `pins=${pins}`].filter(Boolean);
  frame.src = `/motion-gallery/device.html?${options.join("&")}`;
  await loaded;
  const page = frame.contentWindow as Page;
  paint();
  while (!page.document.querySelector(READY[kind])) {
    if (calm.matches && page.document.querySelector("textarea[name=body]")) {
      break;
    }
    // biome-ignore lint/performance/noAwaitInLoops: it asks again until it is there.
    await wait(50);
  }
  return handsOn(page);
};

const chosen = { drop: 0, theme: 0 };
const paint = () => {
  const drop = drops[chosen.drop]?.name ?? "orange";
  const theme = themes[chosen.theme]?.name ?? "mel";
  for (const page of [document, frame.contentDocument]) {
    if (page) {
      Object.assign(page.documentElement.dataset, { drop, theme });
    }
  }
};
const choices = (
  kind: keyof typeof chosen,
  options: readonly { label: string }[]
) => {
  const buttons = options.map(({ label }, index) =>
    button(label, plain, () => {
      chosen[kind] = index;
      show();
      paint();
    })
  );
  const show = () => {
    for (const [index, choice] of buttons.entries()) {
      choice.setAttribute("aria-pressed", `${index === chosen[kind]}`);
    }
  };
  show();
  return buttons;
};

let playing = 0;
const said = make("p", "min-h-6 text-soft");
const playMoment = async (moment: (typeof moments)[number]) => {
  playing += 1;
  const turn = playing;
  said.textContent = moment.what;
  const starting = restart(moment);
  frame.scrollIntoView({ block: "center" });
  const ready = await starting;
  await wait(500);
  if (turn === playing) {
    await moment.play(ready);
  }
};
const momentButtons = (onPhone: boolean) =>
  make(
    "div",
    "flex flex-wrap gap-2",
    ...moments
      .filter(({ device }) => (device === undefined) === onPhone)
      .map((moment) => button(moment.label, plain, () => playMoment(moment)))
  );

const heading = (text: string) =>
  make("h2", "mb-4 font-bold text-2xl text-fg", text);
document
  .querySelector("#gallery")
  ?.append(
    make(
      "main",
      "mx-auto grid max-w-300 grid-cols-[minmax(0,1fr)] gap-10 p-6",
      make(
        "header",
        "grid gap-4",
        make("h1", "font-bold text-3xl text-fg", "Movimentos do Pingo"),
        make(
          "p",
          "max-w-160 text-soft",
          "Cada gesto e cada momento do app. Com “reduzir movimento” ligado no sistema, tudo vira pose parada."
        ),
        make("div", "flex flex-wrap gap-2", ...choices("drop", drops)),
        make("div", "flex flex-wrap gap-2", ...choices("theme", themes))
      ),
      make(
        "section",
        "",
        heading("Momentos"),
        make(
          "div",
          "grid gap-4",
          make("h3", "font-bold text-fg", "No computador"),
          momentButtons(false),
          make("h3", "font-bold text-fg", "No telefone"),
          momentButtons(true),
          said,
          frame
        )
      ),
      make(
        "section",
        "",
        heading("Gestos"),
        make(
          "div",
          "grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-4",
          ...tiles.map(({ tile }) => tile)
        )
      )
    )
  );
paint();
restart();
for (const { gesture, play } of tiles) {
  play(gesture, Number.isFinite(gestures[gesture].still) ? undefined : 0);
}

/** For scripts that photograph a gesture at an exact moment. */
Object.assign(window, {
  gallery: {
    play: (label: string) => {
      const moment = moments.find((known) => known.label === label);
      return moment && playMoment(moment);
    },
    pose: (gesture: Gesture, seconds: number) =>
      tiles.find((tile) => tile.gesture === gesture)?.play(gesture, seconds),
  },
});
