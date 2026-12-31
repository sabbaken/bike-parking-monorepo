import type { DataSource } from 'typeorm';
import {
  cellWidth,
  densityOriginX,
  maxDensityZoom,
} from '../parking/density-grid';
import {
  isShownSpot,
  projectedLocation,
  shownSpotsWithPhotos,
} from '../parking/merged-spots';

// Counts the parkings in every cell of the zoomed out map. Only the closest zoom reads the spots,
// each of the others sums up the cells of the previous one.
export async function updateParkingDensity(db: DataSource) {
  return db.transaction(async (manager) => {
    // The same lock as in syncRegion and mergeSpots.
    await manager.query(
      "SELECT pg_advisory_xact_lock(hashtext('parking-sync'))",
    );
    // Not TRUNCATE: it would block the map until the end of the transaction.
    await manager.query('DELETE FROM parking_density_cells');
    await manager.query(
      `INSERT INTO parking_density_cells (zoom, cell_x, cell_y, count, has_photos, latitude, longitude)
       SELECT $1::int, floor((ST_X(projected) - $2::double precision) / $3::double precision) AS cell_x,
         floor(ST_Y(projected) / $3::double precision) AS cell_y,
         count(*), bool_or(has_photos), avg(ST_Y(location)), avg(ST_X(location))
       FROM (
         SELECT s.location, ${projectedLocation('s')} AS projected, s.id IN ${shownSpotsWithPhotos} AS has_photos
         FROM parking_spots s WHERE ${isShownSpot('s')}
         -- Keeps the projection from being calculated twice.
         OFFSET 0
       ) shown
       GROUP BY 2, 3`,
      [maxDensityZoom, densityOriginX, cellWidth(maxDensityZoom)],
    );
    for (let zoom = maxDensityZoom - 1; zoom >= 0; zoom--)
      await manager.query(
        `INSERT INTO parking_density_cells (zoom, cell_x, cell_y, count, has_photos, latitude, longitude)
         SELECT $1::int, floor(cell_x / 2.0), floor(cell_y / 2.0), sum(count), bool_or(has_photos),
           sum(latitude * count) / sum(count), sum(longitude * count) / sum(count)
         FROM parking_density_cells WHERE zoom = $1::int + 1
         GROUP BY 2, 3`,
        [zoom],
      );
    const [result]: { parkings: number; cells: number }[] = await manager.query(
      `SELECT coalesce(sum(count) FILTER (WHERE zoom = 0), 0)::int AS parkings, count(*)::int AS cells
       FROM parking_density_cells`,
    );
    return result;
  });
}
