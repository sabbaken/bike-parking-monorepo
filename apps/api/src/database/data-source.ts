import { join } from 'node:path';
import { DataSource, DataSourceOptions } from 'typeorm';

const fallbackConnection = {
  host: process.env.PGHOST ?? '127.0.0.1',
  port: Number(process.env.PGPORT ?? 5432),
  database: process.env.PGDATABASE ?? 'bike_parking',
  password: process.env.PGPASSWORD ?? 'bike_parking',
};

export const postgresConnection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : { ...fallbackConnection, user: process.env.PGUSER ?? 'bike_parking' };

export const databaseOptions: DataSourceOptions = {
  type: 'postgres',
  ...(process.env.DATABASE_URL
    ? { url: process.env.DATABASE_URL }
    : {
        ...fallbackConnection,
        username: process.env.PGUSER ?? 'bike_parking',
      }),
  entities: [join(__dirname, '../**/*.entity{.js,.ts}')],
  migrations: [join(__dirname, 'migrations/*{.js,.ts}')],
  synchronize: false,
};

export default new DataSource(databaseOptions);
