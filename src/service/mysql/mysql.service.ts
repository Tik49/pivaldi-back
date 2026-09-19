import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createPool, Pool } from 'mysql2/promise';

@Injectable()
export class MysqlService implements OnModuleInit, OnModuleDestroy {
  private pool!: Pool;

  onModuleInit() {
    const raw = process.env.MYSQL_URL;
    if (!raw) {
      throw new Error('MYSQL_URL is not set');
    }

    const dbUrl = new URL(raw);
    this.pool = createPool({
      host: dbUrl.hostname,
      port: parseInt(dbUrl.port || '3306', 10),
      database: dbUrl.pathname.replace(/^\//, ''),
      user: decodeURIComponent(dbUrl.username),
      password: decodeURIComponent(dbUrl.password),
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 2000,
      dateStrings: true,
    });
  }

  async onModuleDestroy() {
    if (this.pool) {
      await this.pool.end();
    }
  }

  getPool(): Pool {
    return this.pool;
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T> {
    const [rows] = await this.pool.query(sql, params);
    return rows as T;
  }
}
