# Parking import

## Importing parking spots from open data

Parking spots are loaded from OpenStreetMap: the service downloads a country file from [Geofabrik](https://download.geofabrik.de), keeps the bike parking spots and deletes the file. Countries are processed one at a time, so you need enough disk space for the largest file (Poland is about 2 GB). The list of countries is defined in `apps/api/src/parking-sync/osm-provider.ts`.

```sh
pnpm parking:sync PL --dry-run  # show changes without saving anything
pnpm parking:sync PL            # import now
pnpm parking:sync --merge-only  # only merge nearby spots, without importing
docker compose -f infra/compose.yaml --profile jobs up -d --build --wait  # start the local queue worker
```

Apply migrations before using the manual commands. For a host-based API, start the database with `pnpm infra:up`. For the Compose stack, the worker waits for the API to finish migrations.

The Nest BullMQ worker uses Redis to store its schedule and jobs. Each country is scheduled for midnight UTC on the first day of each month. A failed import is retried up to twice, one day apart. Import history is stored in `parking_sync_runs`. The queue runs one job at a time, and maintenance takes priority over pending imports.

- A point within 10 m of an existing parking spot is linked to it; the rest are published immediately.
- Coordinates corrected by a moderator and archived status are not changed.
- A parking spot that disappears from the source is archived if it has no photos, author or other source. If it comes back, it is published again.
- If more than 10% of a country's parking spots are missing, the run is cancelled. Check the source and confirm the changes with the `--allow-mass-removal` flag.
- A country removed from the list stays on the map but is no longer updated.

### Merging nearby spots

After every successful import and on a daily schedule, the worker merges published parking spots within 7.5 m of each other into one point on the map, whatever their source. The spots themselves stay in the database: `parking_spots.merged_into` points to the one shown for all of them. A spot added by a user is preferred, then one with photos.

- The merged point shows the photos of all its spots. New photos go to the shown spot, and the photo limits are shared.
- When the shown spot is archived, the others return to the map immediately. Moved spots are merged or separated on the next run.
- Moderators see all the spots under "nearby" and edit each one separately.

### Parking density

When the map is zoomed out (below `minParkingZoom` in `packages/contracts/src/parking.ts`), it shows how many parking spots there are in each cell of a grid instead of the spots. After a successful merge, the worker queues a separate job that counts them for every such zoom and saves the result to `parking_density_cells`, so the numbers can be about a day old. `--merge-only` updates them too.

- Only the spots shown on the map are counted: merged ones count once, archived ones don't count.
- `GET /parking/density` only reads the saved cells. The daily schedule queues a merge immediately when first registered in Redis. Until the first density job completes, an empty table returns no cells.
- The grid is defined in `apps/api/src/parking/density-grid.ts`. After changing it, run `pnpm parking:sync --merge-only`.

A new source implements `ParkingProvider` and is registered with the job scheduler in `apps/api/src/parking-jobs/parking-jobs.module.ts`. OpenStreetMap data is distributed under the [ODbL](https://www.openstreetmap.org/copyright) license. The source is shown on the parking spot card, and the license link is in the app under "Settings → Licenses" and in the terms of use on the website.

To check the rules against an empty database: `TEST_DATABASE_URL=postgres://… pnpm --filter @bike-parking/api test:e2e`.
