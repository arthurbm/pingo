/** The little of a page that the app's rules touch while they load and run. */
const kept = new Map<string, string>();
Object.assign(globalThis, {
  document: Object.assign(new EventTarget(), {
    documentElement: { dataset: {} },
    querySelector: () => null,
    visibilityState: "visible",
  }),
  localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    removeItem: (key: string) => kept.delete(key),
    setItem: (key: string, value: string) => kept.set(key, value),
  },
  location: new URL("https://pingo.test/"),
  matchMedia: () => ({ matches: true }),
  window: new EventTarget(),
});
