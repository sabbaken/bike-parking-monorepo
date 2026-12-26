export const androidFoldable = {
  "android-foldable-inner": { label: "Android Foldable Inner", width: 1840, height: 2208, foldable: "inner" },
  "android-foldable-outer": { label: "Android Foldable Outer", width: 1080, height: 2092, foldable: "outer" },
};

// Google Play asks for these aspect ratios. The emulator's display is resized, so that the app really has this shape.
export const foldablePosters = [
  {
    device: "android-foldable-inner", theme: "map", name: "01-android-foldable-inner-1x1",
    captureName: "android-foldable-inner-1x1",
    width: 1840, height: 1840, captureWidth: 1840, captureHeight: 1840,
  },
  {
    device: "android-foldable-inner", theme: "spot", name: "02-android-foldable-inner-4x3",
    captureName: "android-foldable-inner-4x3",
    width: 2400, height: 1800, captureWidth: 2400, captureHeight: 1800,
  },
  {
    device: "android-foldable-outer", theme: "map", name: "03-android-foldable-outer-map-10x16",
    captureName: "android-foldable-outer-10x16",
    width: 1500, height: 2400, captureWidth: 1080, captureHeight: 1728,
  },
  {
    device: "android-foldable-outer", theme: "add", name: "04-android-foldable-outer-add-10x16",
    captureName: "android-foldable-outer-10x16",
    width: 1500, height: 2400, captureWidth: 1080, captureHeight: 1728,
  },
];
