# Pingo's look

The colors, the font and the curves that the app and the landing page share. A change here shows in both. Plain CSS and font files, with no build and no framework.

```css
@import "@pingo/theme/font.css";
@import "@pingo/theme/mel.css";
@import "@pingo/theme/motion.css";
```

- **`mel.css`** gives an element with `data-theme="mel"` the Mel colors and the orange drop. With another `data-drop` it gives the action color of that drop. The app adds Grafite and the tones of five more drops in [`themes.css`](../../apps/web/src/appearance/themes.css). [A test of the app](../../apps/web/test/themes.test.ts) checks the contrast of every combination, and that the orange is the one of [`packages/mascot`](../mascot/README.md).
- **`font.css`** declares Atkinson Hyperlegible Next, a variable font from 200 to 800. `fonts/latin.woff2` covers Portuguese and English, and `fonts/latin-ext.woff2` the other European languages.
- **`motion.css`** has the three curves. How long a movement takes belongs to each project.

The font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), under the [SIL Open Font License](fonts/LICENSE).
