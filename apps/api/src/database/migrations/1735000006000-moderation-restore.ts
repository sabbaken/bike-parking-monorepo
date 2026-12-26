import { MigrationInterface, QueryRunner } from 'typeorm';

export class ModerationRestore1735000006000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE moderation_actions
        DROP CONSTRAINT moderation_actions_action_check,
        ADD CONSTRAINT moderation_actions_action_check
          CHECK (action IN ('publish','reject','archive','edit_coordinates','approve','hide','restore'));
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // NOT VALID keeps the restore decisions that are already in the log.
    await queryRunner.query(`
      ALTER TABLE moderation_actions
        DROP CONSTRAINT moderation_actions_action_check,
        ADD CONSTRAINT moderation_actions_action_check
          CHECK (action IN ('publish','reject','archive','edit_coordinates','approve','hide')) NOT VALID;
    `);
  }
}
