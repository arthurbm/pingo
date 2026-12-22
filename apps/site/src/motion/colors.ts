import { drops, variables } from "@pingo/mascot";

/**
 * The drops a person can choose in the app, with the color that each one gives
 * to a button. Both come from the approved palette, so text stays readable.
 */
const colors = [
  { name: "orange", solid: "#ff9857" },
  { name: "guava", solid: "#ffb39f" },
  { name: "sun", solid: "#f5d882" },
  { name: "mint", solid: "#9cdec0" },
  { name: "sky", solid: "#90ccee" },
  { name: "cream", solid: "#f8dca9" },
] as const;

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
      at = (at + 1) % colors.length;
      const color = colors[at];
      if (!color || at === 0) {
        clear();
        return;
      }
      const tones = Object.entries(drops[color.name]) as [
        keyof typeof variables,
        string,
      ][];
      for (const [tone, value] of tones) {
        root.style.setProperty(variables[tone], value);
      }
      root.style.setProperty("--solid", color.solid);
      root.dataset.drop = color.name;
    },
  };
};
