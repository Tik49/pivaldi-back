import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import { randomUUID } from 'crypto';

type PushDeviceRow = {
  id: string;
  expoPushToken: string;
  platform: string;
  createdAt: string | Date;
  updatedAt: string | Date;
};

@Injectable()
export class MysqlPushDeviceService {
  constructor(private readonly mysql: MysqlService) {}

  async upsert(expoPushToken: string, platform: string) {
    const now = this.nowMysql();
    await this.mysql.query(
      `INSERT INTO PushDevice (id, expoPushToken, platform, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE platform = VALUES(platform), updatedAt = VALUES(updatedAt)`,
      [randomUUID(), expoPushToken, platform, now, now],
    );
  }

  async findAllTokens(): Promise<string[]> {
    const rows = await this.mysql.query<{ expoPushToken: string }[]>(
      `SELECT expoPushToken FROM PushDevice`,
    );
    return rows.map((r) => r.expoPushToken);
  }

  async deleteByTokens(tokens: string[]) {
    if (!tokens.length) return;
    const placeholders = tokens.map(() => '?').join(',');
    await this.mysql.query(
      `DELETE FROM PushDevice WHERE expoPushToken IN (${placeholders})`,
      tokens,
    );
  }

  private nowMysql(): string {
    const d = new Date();
    const pad = (n: number, len = 2) => String(n).padStart(len, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
  }
}
