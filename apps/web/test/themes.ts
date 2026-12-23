import mel from "@pingo/theme/mel.css?raw";
import app from "../src/appearance/themes.css?raw";

/** The colors as the app loads them, with the shared ones where it asks. */
export const themes = app.replace('@import "@pingo/theme/mel.css";', () => mel);
