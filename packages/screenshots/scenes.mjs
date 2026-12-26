import { spotId } from "./fixture.mjs";

export const appId = "com.bikeparking.app";

// Labels come from packages/i18n/src/locales/en.ts. A string is a button to tap, `url` opens a screen of the app:
// map markers are drawn by the native maps and can't be tapped reliably.
export const scenes = [
  { name: "01-map", steps: ["Continue", "Allow access", "Skip"], ready: "Add parking spot" },
  { name: "02-spot", steps: [{ url: `bikeparking://parking/${spotId}` }], ready: "Directions" },
  { name: "03-add", steps: ["Close", "Add parking spot"], ready: "Move the map to place the marker on the parking spot." },
];
