import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserNickname1735000002000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user" ADD COLUMN nickname text;
      UPDATE "user" SET nickname = 'Велосипедист ' || left(id::text, 8);
      ALTER TABLE "user" ALTER COLUMN nickname SET NOT NULL;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "user" DROP COLUMN nickname');
  }
}
