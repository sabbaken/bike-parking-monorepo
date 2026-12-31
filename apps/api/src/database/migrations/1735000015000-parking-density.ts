import { MigrationInterface, QueryRunner } from 'typeorm';

export class ParkingDensity1735000015000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Parkings counted in advance for the zoomed out map, see parking-sync/parking-density.ts.
    // The grid is defined in parking/density-grid.ts.
    await queryRunner.query(`
      CREATE TABLE parking_density_cells (
        zoom smallint NOT NULL,
        cell_x integer NOT NULL,
        cell_y integer NOT NULL,
        count integer NOT NULL CHECK (count > 0),
        has_photos boolean NOT NULL,
        latitude double precision NOT NULL,
        longitude double precision NOT NULL,
        PRIMARY KEY (zoom, cell_x, cell_y)
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE parking_density_cells;');
  }
}
