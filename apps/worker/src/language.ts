const PORTUGUESE = /^pt\b/iu;
const SUPPORTED = /^(?:pt|en)\b/iu;

export type Language = "en" | "pt-BR";

/** The first of the wanted languages, in order, that Pingo has. */
export const languageFrom = (wanted: readonly string[]): Language => {
  const found =
    wanted.map((tag) => tag.trim()).find((tag) => SUPPORTED.test(tag)) ?? "en";
  return PORTUGUESE.test(found) ? "pt-BR" : "en";
};

/** The tags of an `Accept-Language` header. */
export const acceptedLanguages = (header: string | null) =>
  (header ?? "").split(",");
