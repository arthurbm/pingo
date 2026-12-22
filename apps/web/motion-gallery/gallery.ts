import type { Gesture, Performance } from "@pingo/mascot";
import { gestureNames, gestures, timingOf } from "@pingo/mascot";
import { showFace } from "@pingo/mascot/live";
import { calm } from "../src/motion.ts";
import type { Phone } from "./moments.ts";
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

const phone = make(
  "iframe",
  "h-[46rem] w-[23.5rem] flex-none rounded-[2rem] border-8 border-control bg-bg"
);
phone.title = "Telefone";

const wait = (millis: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, millis);
  });

/** A new phone, once its editor accepts text and his face can move. */
const restart = async (): Promise<Phone> => {
  const loaded = new Promise((resolve) => {
    phone.addEventListener("load", resolve, { once: true });
  });
  phone.src = "/motion-gallery/phone.html";
  await loaded;
  const window = phone.contentWindow as Phone["window"];
  paint();
  while (!window.document.querySelector("[data-pingo=scene][data-live]")) {
    if (calm.matches && window.document.querySelector("textarea[name=body]")) {
      break;
    }
    // biome-ignore lint/performance/noAwaitInLoops: it asks again until it is there.
    await wait(50);
  }
  const isThere = (element: HTMLElement) =>
    element.checkVisibility({ visibilityProperty: true });
  const nameOf = (element: HTMLElement) =>
    element.getAttribute("aria-label") ?? element.textContent ?? "";
  return {
    tap: (name) => {
      const named = Array.from(
        window.document.querySelectorAll<HTMLElement>("a, button")
      ).filter(
        (element) => isThere(element) && nameOf(element).startsWith(name)
      );
      const target =
        named[0] ?? window.document.querySelector<HTMLElement>(name);
      target?.click();
      return Promise.resolve();
    },
    type: async (text) => {
      const field = Array.from(
        window.document.querySelectorAll<HTMLElement>("textarea[name=body]")
      ).find(isThere);
      field?.focus();
      for (const letter of text) {
        window.document.execCommand("insertText", false, letter);
        // biome-ignore lint/performance/noAwaitInLoops: a person types one letter at a time.
        await wait(45);
      }
    },
    wait,
    window,
  };
};

const chosen = { drop: 0, theme: 0 };
const paint = () => {
  const colors = {
    ...themes[chosen.theme]?.colors,
    ...drops[chosen.drop]?.colors,
  };
  for (const page of [document, phone.contentDocument]) {
    page?.documentElement.setAttribute(
      "style",
      Object.entries(colors)
        .map(([name, value]) => `${name}: ${value}`)
        .join("; ")
    );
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
const said = make("p", "min-h-12 max-w-80 text-soft");
const momentButtons = moments.map(({ label, play, what }) =>
  button(label, `${plain} text-left`, async () => {
    playing += 1;
    const turn = playing;
    said.textContent = what;
    const ready = await restart();
    await wait(500);
    if (turn === playing) {
      await play(ready);
    }
  })
);

const heading = (text: string) =>
  make("h2", "mb-4 font-bold text-2xl text-fg", text);
document
  .querySelector("#gallery")
  ?.append(
    make(
      "main",
      "mx-auto grid max-w-300 gap-10 p-6",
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
          "flex flex-wrap items-start gap-6",
          phone,
          make(
            "div",
            "grid min-w-64 max-w-96 flex-1 gap-2",
            said,
            ...momentButtons
          )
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
    pose: (gesture: Gesture, seconds: number) =>
      tiles.find((tile) => tile.gesture === gesture)?.play(gesture, seconds),
  },
});
