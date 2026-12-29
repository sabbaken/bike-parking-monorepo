# Development

## Running locally

You need the latest stable versions of Node.js 26 and pnpm 12, plus Docker with Compose. To update your local tools with nvm and npm, run `nvm install` and then `npm install --global pnpm@latest-12`. You can override the API settings in a root `.env` file based on `.env.example`. To build the app, you also need Xcode or the Android SDK and a JDK.

```sh
pnpm install --frozen-lockfile
pnpm infra:up
pnpm migration:run
pnpm dev
```

`pnpm dev` runs the API, Metro and the website together in the Turborepo TUI; press Ctrl+C to stop all processes. Before the first run on a device or emulator, create a development build separately with the commands below. This command doesn't start the infrastructure or run migrations.

`pnpm stack:up` also runs the API in Docker and applies migrations when the container starts. If port `3000` is taken, run `API_PORT=3319 pnpm stack:up` and set the matching `EXPO_PUBLIC_API_URL` in the app. `pnpm infra:down` stops the services. PostGIS is available at `127.0.0.1:5432`, the API on port `3000` and local S3 at `127.0.0.1:4566`. LocalStack recreates the buckets whenever its container is created. PostgreSQL data is kept in a Docker volume.

### App

Copy `apps/mobile/.env.example` to `apps/mobile/.env`. For Android, provide a Maps SDK for Android key restricted to the `com.bikeparking.app` package and the SHA-1 of the debug build signature. By default, the client looks for the API at Metro's LAN address. Set `EXPO_PUBLIC_API_URL` if the API is available at a different address. A physical device must be able to reach that address.

```sh
pnpm ios      # iOS development build
pnpm android  # Android development build
pnpm mobile   # Metro for an installed development build
```

The app opens a public native map and parking spot cards. Signed-in members can submit a spot with photos and see the review results in "My spots". The app rechecks location and camera permissions after returning from the system settings.

### Store screenshots

`pnpm screenshots` captures the app on simulators, and `pnpm screenshots:store` turns the captures into images for the App Store and Google Play. See [packages/screenshots](../packages/screenshots/README.md) for details.

### Website

`pnpm web` runs only the landing page, on port `3001`. Pages: `/`, `/contacts`, `/privacy`, `/terms`. The texts are in `packages/i18n/src/locales/ru-web.ts` and `en-web.ts`. The language is taken from the menu selection, then from the browser settings, and otherwise defaults to English. To add a language, create `<code>-web.ts` next to them with the `WebTranslation` type and add it to the list in `packages/i18n/src/web.ts`: it will appear in the language menu. The privacy policy and terms are English Markdown files in `apps/web/content` and are not translated. The support email is set in `app/(site)/contacts/page.tsx`, and the store links in `app/(site)/page.tsx`.

The screenshots are placeholders for now. To use real ones, replace the files in `apps/web/public/screenshots`, keeping the names and the 1206×2622 size.

### Localization

Strings for all clients are in `packages/i18n` (i18next). To add a language, copy `src/locales/ru.ts`, translate the values, use the `Translation` type instead of `as const`, and add the language to `languages` and `resources` in `src/index.ts`. It will appear in the app settings automatically, and `pnpm typecheck` will report any missing keys. By default, the app follows the system language and falls back to English if there is no translation for it. The texts of iOS system permission prompts are stored separately in `apps/mobile/locales` and referenced under `locales` in `apps/mobile/app.json`; after changing them, you need to run `expo prebuild` and make a new build.

## Checks

```sh
pnpm check
pnpm --filter @bike-parking/api test:e2e --runInBand
```

## Google and Apple sign-in

The API uses Better Auth with the NestJS integration. The mobile app stores the session cookie in Expo SecureStore. Google and Apple open in the system browser on both platforms. Automatic account linking by email is disabled.

1. Set `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` in the root `.env`. OAuth requires a public HTTPS address for the API, including during testing. Create the secret with `openssl rand -base64 32`. Without provider settings, the guest map is available.
2. Create a Google OAuth client of type Web application and register the redirect URI `$BETTER_AUTH_URL/api/auth/callback/google`. Fill in `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`.
3. For Apple, register a Services ID linked to the `com.bikeparking.app` App ID. Register the domain and the return URL `$BETTER_AUTH_URL/api/auth/callback/apple`. Set `APPLE_OAUTH_CLIENT_ID` to the Services ID and `APPLE_OAUTH_CLIENT_SECRET` to the client JWT. Replace the JWT before it expires.
4. Set `EXPO_PUBLIC_API_URL` to the same address. For a build, set `EXPO_PUBLIC_TERMS_URL` and `EXPO_PUBLIC_PRIVACY_URL` to the links to the published documents.

The moderator role is set on the server in the `role` field of the `"user"` table. On regular sign-up, Better Auth assigns the `member` role.

## City leaderboard

`GET /leaderboard/cities` returns the cities with the most published parking spots with photos, globally or for one country (`?country=PL`). The API recalculates the list on start and every hour and answers from memory.

Cities are determined with [Geoapify Reverse Geocoding](https://www.geoapify.com/get-started-with-maps-api/). Create a key there and set it as `GEOAPIFY_API_KEY` in the root `.env`; production takes the variable of the same name. Only the coordinates of parking spots with photos are sent, once per position. Without the key, new parking spots don't get into the leaderboard.

The free plan includes 3,000 credits per day and requires attribution to Geoapify and OpenStreetMap. One run makes up to 100 requests, so a day takes about 2,400. Don't use the production key locally: the limit is shared. Cities have their own IDs in the `cities` table, linked to the OSM object from Geoapify's answer.

## Submitting a parking spot

After signing in, choose "Add parking spot", adjust the marker position and take one to three photos. Submission requires a location reading no older than 60 seconds. If its accuracy is worse than 50 m, the app asks you to place the marker manually. When a submission is retried, the draft uses the same idempotency key.

The server accepts JPEG and PNG files up to 12 MiB, re-encodes them without metadata and writes the photos and previews to the private bucket. New spots and photos get the "In review" status. For R2, set the account endpoint and bucket access with the `S3_*` variables from `.env.example`.

## Moderation

Sign in with Google or Apple and assign the `admin` role to your account in the `"user"` table by its ID. After signing in again, open "Settings" → "Moderation". The queue is split into parking spots and photos. A decision takes effect immediately and is saved in the log. In the "All submissions" mode, you can archive published parking spots and take down approved photos.

Parking spots and photos are reviewed separately. The background job handler copies a photo to the public bucket once the photo is approved and the spot is published. When a photo is taken down, the handler deletes both versions from the public bucket. Rejected materials are kept in the private bucket for 30 days.

The app loads approved photos directly from storage. The API signs links to objects in `bike-parking-public` on every parking spot request, and each link is valid for one hour. Both R2 buckets can stay private. Anyone who has a signed link can open it until it expires or the object is deleted. Photos in moderation are served by the API itself, and only to moderators.

If `S3_PUBLIC_BASE_URL` is set, the API returns permanent links to that address instead of signed ones. This is needed for local development when the device can't reach `S3_ENDPOINT`. If the bucket is exposed at that address through the Cloudflare CDN, set `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_CACHE_PURGE_TOKEN` with the [Cache Purge](https://developers.cloudflare.com/api/cache/methods/purge/) permission. The job retries the purge after a failure.

Compose configures public read access only for the processed variants in the LocalStack bucket. If the app runs on a physical device, give it a reachable S3 address in `S3_PUBLIC_BASE_URL`. For this, the LocalStack port must be reachable from the device directly or through a tunnel. For the Android emulator, you can forward the local port with `adb reverse tcp:4566 tcp:4566`.
