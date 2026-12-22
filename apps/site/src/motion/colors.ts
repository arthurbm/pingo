import { drops, variables } from "@pingo/mascot";

/**
 * The drops a person can choose in the app. `@pingo/theme` has the color that
 * each one gives to a button, so text stays readable.
 */
const names = ["orange", "guava", "sun", "mint", "sky", "cream"] as const;

/** The button of Céu here is still this blue. The app moved to another one. */
const SKY = "#90ccee";

/** Paints the page with the drop of the moment, one after the other. */
export const makePaint = (root: HTMLElement) => {
  let at = 0;
  const clear = () => {
    for (const variable of Object.values(variables)) {
      root.style.removeProperty(variable);
    }
    root.style.removeProperty("--solid");
    delete root.dataset.drop;
  };
  return {
    clear,
    next: () => {
      at = (at + 1) % names.length;
      const name = names[at];
      if (!name || at === 0) {
        clear();
        return;
      }
      const tones = Object.entries(drops[name]) as [
        keyof typeof variables,
        string,
      ][];
      for (const [tone, value] of tones) {
        root.style.setProperty(variables[tone], value);
      }
      if (name === "sky") {
        root.style.setProperty("--solid", SKY);
      } else {
        root.style.removeProperty("--solid");
      }
      root.dataset.drop = name;
    },
  };
};
