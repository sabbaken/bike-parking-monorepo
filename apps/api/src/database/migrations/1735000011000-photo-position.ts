import { MigrationInterface, QueryRunner } from 'typeorm';

export class PhotoPosition1735000011000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Where the author took a photo of an existing parking. Only moderators may see it.
    // Older photos and the ones sent with a new parking have no record.
    // Triggers run in the order of their names, so this one runs after user_soft_delete_content has locked the spots.
    await queryRunner.query(`
      ALTER TABLE parking_photos
        ADD COLUMN submitted_position geometry(Point, 4326),
        ADD COLUMN submitted_accuracy double precision;

      CREATE FUNCTION clear_user_photo_positions() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        UPDATE parking_photos SET submitted_position = NULL, submitted_accuracy = NULL
        WHERE author_id = OLD.id AND submitted_position IS NOT NULL;
        RETURN OLD;
      END
      $$;
      CREATE TRIGGER user_soft_delete_photo_positions BEFORE DELETE ON "user"
        FOR EACH ROW EXECUTE FUNCTION clear_user_photo_positions();
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER user_soft_delete_photo_positions ON "user";
      DROP FUNCTION clear_user_photo_positions();
      ALTER TABLE parking_photos DROP COLUMN submitted_position, DROP COLUMN submitted_accuracy;
    `);
  }
}
