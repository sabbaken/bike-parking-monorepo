# Store screenshots and images

The package works in two steps:

1. `pnpm screenshots` captures the app in English: the map, a parking spot card and the new spot form.
2. `pnpm screenshots:store` turns these captures into images for the App Store and Google Play in all of the app's languages. You don't need to capture again for each language.

The app is built in Release mode, and a local mock (`fixture.mjs`) responds instead of the API: the user is already signed in, and the parking spots, photos and location are always the same. The base map is loaded from Apple and Google, so you need an internet connection.

## What to install

- Xcode with iPhone, iPad and iPhone Duo simulators. The script uses the already installed `iPhone 18 Pro`, `iPad Pro 13-inch (M5)` and `iPhone Duo`, which are shared by all projects and development, and doesn't create new ones. Capturing installs a Release build and erases Bike Parking data on the simulator, so run `pnpm ios` and sign in again afterwards. Other apps are not affected.
- [Maestro](https://docs.maestro.dev/get-started/installing-maestro). The script looks for it in `~/.maestro/bin` and `PATH`; set `SCREENSHOTS_MAESTRO` to use a different path.
- Google Chrome for the images. Set `SCREENSHOTS_CHROME` to use a different path.
- For iPhone Duo: [devicehubctl](https://github.com/ChrisThoma/devicehubctl#install) in `packages/screenshots/tmp/bin/`, in `PATH` or at the path from `SCREENSHOTS_DEVICEHUBCTL`. The terminal needs macOS Accessibility access, and the screen must be unlocked during capture.
- For Android: the SDK, a JDK and `GOOGLE_MAPS_ANDROID_KEY` in `apps/mobile/.env`. The key must allow the `com.bikeparking.app` package with the SHA-1 of the debug signature.

In Android Studio, create two emulators with Google Play. App data on them is erased.

| Name | Profile | Used for | Name override |
| --- | --- | --- | --- |
| `Bike_Parking_Screenshots` | Pixel 2, no notch | phone and both tablets, the script changes the screen size | `SCREENSHOTS_ANDROID_AVD` |
| `Bike_Parking_Foldable_Screenshots` | Pixel Fold | foldable formats | `SCREENSHOTS_ANDROID_FOLDABLE_AVD` |

Close these emulators before running the script. Port 4599 must be free. Before the Android build, the script runs `expo prebuild` so that the maps key gets into `apps/mobile/android`.

## Capturing

```sh
pnpm screenshots                  # everything
pnpm screenshots ios              # iPhone and iPad
pnpm screenshots iphone           # or ipad
pnpm screenshots duo              # or iphone-duo-outer, iphone-duo-inner
pnpm screenshots android          # everything for Android
pnpm screenshots android-phone
pnpm screenshots android-tablets  # or tablet-7, tablet-10
pnpm screenshots android-foldable # or google-play-foldable: only the frames for the images
```

The captures are saved in `output/screenshots/en/<device>/`: `01-map.jpg`, `02-spot.jpg`, `03-add.jpg`. A set is replaced only if all three frames were captured. Logs and source PNGs from each run are kept in `tmp/`.

## Images

```sh
pnpm screenshots:store            # everything
pnpm screenshots:store iphone     # or ipad, duo, android, android-phone, android-tablets, google-play-foldable
pnpm screenshots:store creative   # covers and ads, requires the iPhone captures
```

The result is saved in `output/store/<language>/`, and you can see all the images at once in `index.html`.

| Folder | Size |
| --- | --- |
| `iphone` | 1206 × 2622 |
| `ipad` | 2064 × 2752 |
| `iphone-duo-outer` | 1398 × 2034 |
| `iphone-duo-inner` | 2007 × 2853 or 2853 × 2007 |
| `Android` | 1440 × 2560 |
| `tablet-7` | 1080 × 1920 |
| `tablet-10` | 1440 × 2560 |
| `google-play-foldable` | 1840 × 1840, 2400 × 1800 and two 1500 × 2400 |
| `creative` | `header.png` 3840 × 1646, `search-results.png` 3840 × 2560, `search-results-square.jpg` 1080 × 1080, `google-play-feature-graphic.png` 1024 × 500, `google-play-app-icon.png` 512 × 512, `tiktok-outro.png` 1080 × 1920 |

The texts and image order are in `store-copy.mjs`. When you add a new app language, add an entry there, otherwise the build stops with an error.

## Data sources

- Coordinates in `parkings.json`: © OpenStreetMap contributors, ODbL.
- Photos in `assets/photos`: Wikimedia Commons, CC0. [spot-1](https://commons.wikimedia.org/wiki/File:Improved_stands_bicycle_parking.jpg), [spot-2](https://commons.wikimedia.org/wiki/File:Safe_loops_bicycle_parkint.png), [draft-1](https://commons.wikimedia.org/wiki/File:Bicycle_Parking_in_Berlin_on_2026-06-01.jpg), [draft-2](https://commons.wikimedia.org/wiki/File:Bicycle_Parking_in_Berlin_on_2026-06-01_at_17-32-01.jpg).
