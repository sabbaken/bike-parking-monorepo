import { MigrationInterface, QueryRunner } from 'typeorm';

export class MergedSpots1735000012000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The spot that stands on the map for this one too, see parking-sync/merge-spots.ts.
    // It counts only while that spot is published: once it is gone, this one is on the map again.
    await queryRunner.query(`
      ALTER TABLE parking_spots ADD COLUMN merged_into uuid REFERENCES parking_spots(id);
      CREATE INDEX parking_spots_merged_into_idx ON parking_spots (merged_into) WHERE merged_into IS NOT NULL;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE parking_spots DROP COLUMN merged_into;',
    );
  }
}
