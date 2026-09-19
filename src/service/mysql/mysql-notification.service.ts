import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import { domainForImg, folderPublicName } from 'src/shared/utils/constants';

type NotificationRow = {
  id: number;
  title: string;
  body: string;
  data: any;
  createdAt: string | Date;
  updatedAt: string | Date;
  count: number;
};

@Injectable()
export class MysqlNotificationService {
  constructor(private readonly mysql: MysqlService) {}

  async getAll(page: number = 1, limit: number = 25) {
    const offset = page === 1 ? 0 : limit * (page - 1);

    const [rows, countRows] = await Promise.all([
      this.mysql.query<NotificationRow[]>(
        `SELECT id, title, body, data, createdAt, updatedAt, count
         FROM Notification
         ORDER BY createdAt DESC
         LIMIT ? OFFSET ?`,
        [limit, offset],
      ),
      this.mysql.query<{ c: number }[]>(
        `SELECT COUNT(*) AS c FROM Notification`,
      ),
    ]);

    const totalCount = Number(countRows[0]?.c ?? 0);
    const hasNext = page * limit < totalCount;

    return {
      blog: rows.map((item) => this.mapItem(item)),
      details: { hasNext },
    };
  }

  private mapItem(item: NotificationRow) {
    const raw =
      typeof item.data === 'string'
        ? (() => {
            try {
              return JSON.parse(item.data);
            } catch {
              return {};
            }
          })()
        : (item.data ?? {});

    const data = (raw ?? {}) as {
      images?: string[];
      video?: string;
      videoOrientation?: 'horizontal' | 'vertical';
    };

    const images = Array.isArray(data.images)
      ? data.images.map((name) =>
          new URL(`${folderPublicName}${name}`, domainForImg).toString(),
        )
      : undefined;
    const video = data.video
      ? new URL(`${folderPublicName}${data.video}`, domainForImg).toString()
      : undefined;

    return {
      id: Number(item.id),
      title: item.title,
      body: item.body,
      data: item.data,
      createdAt: this.toIso(item.createdAt),
      updatedAt: this.toIso(item.updatedAt),
      count: Number(item.count),
      images,
      video,
      videoOrientation: data.videoOrientation,
    };
  }

  private toIso(value: string | Date): string {
    if (value instanceof Date) return value.toISOString();
    const normalized = value.includes('T') ? value : value.replace(' ', 'T');
    const withZ = /Z$/i.test(normalized) ? normalized : `${normalized}Z`;
    const d = new Date(withZ);
    return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
  }

  async create(payload: {
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }) {
    const now = this.nowMysql();
    await this.mysql.query(
      `INSERT INTO Notification (title, body, data, createdAt, updatedAt, count)
       VALUES (?, ?, CAST(? AS JSON), ?, ?, 0)`,
      [
        payload.title,
        payload.body,
        payload.data === undefined ? null : JSON.stringify(payload.data),
        now,
        now,
      ],
    );
  }

  async updateCountByTitle(title: string, count: number) {
    await this.mysql.query(
      `UPDATE Notification SET count = ?, updatedAt = ? WHERE title = ?`,
      [count, this.nowMysql(), title],
    );
  }

  private nowMysql(): string {
    const d = new Date();
    const pad = (n: number, len = 2) => String(n).padStart(len, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
  }
}
