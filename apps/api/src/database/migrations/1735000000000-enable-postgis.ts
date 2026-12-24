import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnablePostgis1735000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS postgis');
  }

  async down(): Promise<void> {
    // The database can provide PostGIS independently of this application.
  }
}
