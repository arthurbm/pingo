import { drops as tones, variables } from "@pingo/mascot";

/** The drops and the two themes, to see each gesture in every one of them. */
const drop = (label: string, chosen: keyof typeof tones) => ({
  colors: Object.fromEntries(
    Object.entries(tones[chosen]).map(([tone, color]) => [
      variables[tone as keyof typeof variables],
      color,
    ])
  ),
  label,
});

export const drops = [
  drop("Laranja", "orange"),
  drop("Creme", "cream"),
  drop("Sol", "sun"),
  drop("Goiaba", "guava"),
  drop("Menta", "mint"),
  drop("Céu", "sky"),
];

/** From prototypes/palettes.css. */
export const themes = [
  { colors: {}, label: "Mel" },
  {
    colors: {
      "--bg": "#161719",
      "--control": "#303237",
      "--fg": "#f5f5f6",
      "--line": "#393c41",
      "--notice": "#ffcd89",
      "--on": "#17181a",
      "--panel": "#202124",
      "--soft": "#abb0b9",
      "--solid": "#f1f2f4",
      "--text": "#e2e3e6",
      "--tint": "#2a2c30",
      "--toast": "#303237",
      "--toast-line": "#555961",
      "--toast-text": "#f2f3f5",
      "--tools": "#1f2023",
    },
    label: "Grafite",
  },
];
