# Bike Parking Map

A mobile app for finding bike parking nearby. Browse the map as a guest, or sign in to add a missing spot with photos. Moderators review submissions before they go public, and the map is also filled with data from OpenStreetMap.

## What's inside

| Path | What it is |
| --- | --- |
| `apps/mobile` | iOS and Android app (React Native, Expo) |
| `apps/api` | API (NestJS, PostgreSQL with PostGIS, S3 storage) |
| `apps/web` | Landing page (Next.js) |
| `packages` | Shared contracts, queries, translations and store screenshots |
| `infra` | Docker Compose and Terraform |

## Getting started

You need Node.js 26, pnpm 12 and Docker with Compose. To build the app, you also need Xcode for iOS, or the Android SDK and a JDK for Android.

```sh
pnpm install --frozen-lockfile
cp apps/mobile/.env.example apps/mobile/.env
pnpm infra:up       # start the database and local S3
pnpm migration:run
pnpm dev            # run the API, Metro and the website
```

On the first run, build and install the app from another terminal:

```sh
pnpm ios      # or: pnpm android
```

The API runs on port 3000 and the website on port 3001. The map on Android needs a Google Maps key in `apps/mobile/.env`. To change the API settings, copy `.env.example` to `.env`.

Before pushing, run `pnpm check` for type checks, linting and tests.

## Documentation

The detailed guides are in Russian:

- [Development](docs/development.md): app setup, website, translations, sign-in, submissions and moderation
- [Parking import](docs/parking-import.md): loading data from OpenStreetMap
- [Deployment](docs/deployment.md): API releases, server setup and backups
- [Store screenshots](packages/screenshots/README.md)

## Data

Imported parking data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL.
