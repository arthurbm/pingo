# Pingo's look

The colors, the font and the curves that every Pingo page shares. Plain CSS and font files, with no build and no framework.

```css
@import "@pingo/theme/font.css";
@import "@pingo/theme/mel.css";
@import "@pingo/theme/motion.css";
```

- **`mel.css`** gives an element with `data-theme="mel"` the Mel colors and the orange drop. The variables have the names the app already uses, so [#20](https://github.com/arthurbm/pingo/issues/20) can replace the copy in `apps/web/src/styles.css` with an import.
- **`font.css`** declares Atkinson Hyperlegible Next, a variable font from 200 to 800. `fonts/latin.woff2` covers Portuguese and English, and `fonts/latin-ext.woff2` the other European languages.
- **`motion.css`** has the three curves.

The font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), under the [SIL Open Font License](fonts/LICENSE).
