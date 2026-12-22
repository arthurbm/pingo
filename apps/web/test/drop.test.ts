import { orange, variables } from "@pingo/mascot";
import { expect, it } from "vitest";
import styles from "../src/styles.css?raw";

it("paints the first drop in the same tones as his package", () => {
  const painted = Object.entries(variables).map(([tone, variable]) => [
    tone,
    styles.split(`${variable}: `)[1]?.split(";")[0],
  ]);
  expect(Object.fromEntries(painted)).toEqual(orange);
});
