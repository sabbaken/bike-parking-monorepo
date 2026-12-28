import { MigrationInterface, QueryRunner } from 'typeorm';

export class PhotoPlaceholder1735000010000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The blurhash and its size, shown while the photo is loading. Older photos have none.
    await queryRunner.query(
      'ALTER TABLE parking_photos ADD COLUMN placeholder jsonb;',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE parking_photos DROP COLUMN placeholder;',
    );
  }
}
