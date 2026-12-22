# Pingo's face

The living Pingo for any page: his still drawing, his gestures and the rule that only one of him moves at a time. It knows nothing of the app or of a framework, and it is private to this repository.

```ts
import { drops, makePingo } from "@pingo/mascot";

// One for the whole page. It gives the turn to one face at a time.
const pingo = makePingo();

// A square element. He appears still, and moves once the rest has loaded.
const face = pingo.mount(document.querySelector("#pingo"), {
  colors: drops.mint,
  follows: true,
  ground: true,
  idles: "first",
});

face.play("saved");
face.change({ colors: drops.sky, holds: "waiting" });
face.dispose();
```

- **Gestures** and their times are in `src/gestures.ts`. `play` does one once, and `holds` shows one and keeps its last pose.
- **Colors** come from the `--drop*` variables listed in `src/tones.ts`, wherever the page sets them, or from `colors`. Without either he is orange. He repaints when an attribute of `<html>` changes, such as the theme.
- **When it loads.** `makePingo({ waits: true })` keeps him still until `startMotion()`, for a page with something more urgent to do. What moves him is a separate file of about 30 KB compressed.
- **Reduced motion** shows one still pose for each gesture, and no flight.
- **Drawn by the page.** `stillFace(id)` and `paper` are plain data, so a server or a framework can draw them. Then mount with `still: "given"`, and hide that drawing while the element has `data-live`.
- **Flight.** `pingo.fly(plane, part)` takes an element along when the face of that `part` plays `flight`.
- **Behind a dialog.** `pingo.cover(dialog)` stops every Pingo it does not contain until the function it returns is called.
