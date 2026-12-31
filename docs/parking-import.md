# Parking import

## Importing parking spots from open data

Parking spots are loaded from OpenStreetMap: the service downloads a country file from [Geofabrik](https://download.geofabrik.de), keeps the bike parking spots and deletes the file. Countries are processed one at a time, so you need enough disk space for the largest file (Poland is about 2 GB). The list of countries is defined in `apps/api/src/parking-sync/osm-provider.ts`.

```sh
pnpm parking:sync PL --dry-run  # show changes without saving anything
pnpm parking:sync PL            # import now
pnpm parking:sync --merge-only  # only merge nearby spots, without importing
docker compose -f infra/compose.yaml --profile sync up -d --build parking-sync  # update once a month
```

Apply the migrations before running it. Once an hour, the service checks which countries are due for an update, and it retries a failed import after a day. The run history is stored in `parking_sync_runs`.

- A point within 10 m of an existing parking spot is linked to it; the rest are published immediately.
- Coordinates corrected by a moderator and archived status are not changed.
- A parking spot that disappears from the source is archived if it has no photos, author or other source. If it comes back, it is published again.
- If more than 10% of a country's parking spots are missing, the run is cancelled. Check the source and confirm the changes with the `--allow-mass-removal` flag.
- A country removed from the list stays on the map but is no longer updated.

### Merging nearby spots

After every import, and at least once a day, the same service merges published parking spots within 7.5 m of each other into one point on the map, whatever their source. The spots themselves stay in the database: `parking_spots.merged_into` points to the one shown for all of them. A spot added by a user is preferred, then one with photos.

- The merged point shows the photos of all its spots. New photos go to the shown spot, and the photo limits are shared.
- When the shown spot is archived, the others return to the map immediately. Moved spots are merged or separated on the next run.
- Moderators see all the spots under "nearby" and edit each one separately.

### Parking density

When the map is zoomed out (below `minParkingZoom` in `packages/contracts/src/parking.ts`), it shows how many parking spots there are in each cell of a grid instead of the spots. Right after every merge, the same service counts them for every such zoom and saves the result to `parking_density_cells`, so the numbers can be about a day old. `--merge-only` updates them too.

- Only the spots shown on the map are counted: merged ones count once, archived ones don't count.
- `GET /parking/density` only reads the saved cells. Until the service has run for the first time, it returns nothing.
- The grid is defined in `apps/api/src/parking/density-grid.ts`. After changing it, run `pnpm parking:sync --merge-only`.

A new source implements `ParkingProvider` and is added to the list in `apps/api/src/parking-sync/main.ts`. OpenStreetMap data is distributed under the [ODbL](https://www.openstreetmap.org/copyright) license. The source is shown on the parking spot card, and the license link is in the app under "Settings → Licenses" and in the terms of use on the website.

To check the rules against an empty database: `TEST_DATABASE_URL=postgres://… pnpm --filter @bike-parking/api test:e2e`.
