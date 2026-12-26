import { MigrationInterface, QueryRunner } from 'typeorm';

export class SubmittedPosition1735000005000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Where the author was. Only moderators may see it. Older spots have no record.
    await queryRunner.query(`
      ALTER TABLE parking_spots
        ADD COLUMN submitted_position geometry(Point, 4326),
        ADD COLUMN submitted_accuracy double precision;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE parking_spots DROP COLUMN submitted_position, DROP COLUMN submitted_accuracy;
    `);
  }
}
