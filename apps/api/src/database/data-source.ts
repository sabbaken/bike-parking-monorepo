import { join } from 'node:path';
import { DataSource, DataSourceOptions } from 'typeorm';

export const databaseOptions: DataSourceOptions = {
  type: 'postgres',
  url: process.env.DATABASE_URL,
  host: process.env.PGHOST ?? '127.0.0.1',
  port: Number(process.env.PGPORT ?? 5432),
  username: process.env.PGUSER ?? 'bike_parking',
  password: process.env.PGPASSWORD ?? 'bike_parking',
  database: process.env.PGDATABASE ?? 'bike_parking',
  entities: [join(__dirname, '../**/*.entity{.js,.ts}')],
  migrations: [join(__dirname, 'migrations/*{.js,.ts}')],
  synchronize: false,
};

export default new DataSource(databaseOptions);
