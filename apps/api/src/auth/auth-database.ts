import { Pool } from 'pg';
import { postgresConnection } from '../database/data-source';

export const authDatabase = new Pool(postgresConnection);
