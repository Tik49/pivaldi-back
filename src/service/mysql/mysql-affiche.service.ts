import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import { wooAfficheBlockIds } from 'src/shared/utils/constants';

type ParsedEvent = {
  day: number;
  month: number;
  hours: number;
  minutes: number;
  name: string;
  photo: string;
};

const MONTHS: Record<string, number> = {
  ЯНВАРЯ: 0,
  ФЕВРАЛЯ: 1,
  МАРТА: 2,
  АПРЕЛЯ: 3,
  МАЯ: 4,
  ИЮНЯ: 5,
  ИЮЛЯ: 6,
  АВГУСТА: 7,
  СЕНТЯБРЯ: 8,
  ОКТЯБРЯ: 9,
  НОЯБРЯ: 10,
  ДЕКАБРЯ: 11,
};

@Injectable()
export class MysqlAfficheService {
  constructor(private readonly mysql: MysqlService) {}

  async findAll(restaurantId: number) {
    const blockId = wooAfficheBlockIds[restaurantId];
    if (!blockId) {
      return [];
    }

    const rows = await this.mysql.query<
      { post_content: string; post_modified: string | Date }[]
    >(
      `SELECT post_content, post_modified
       FROM wp_posts
       WHERE ID = ? AND post_status = 'publish'
       LIMIT 1`,
      [blockId],
    );

    const row = rows[0];
    if (!row?.post_content) {
      return [];
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const modifiedIso = this.toIso(row.post_modified);

    return this.parseHtml(row.post_content, year)
      .filter((ev) => ev.month === month)
      .map((ev, index) => {
        // App reads getUTC* as Moscow wall-clock (legacy Nest behavior)
        const time = new Date(
          Date.UTC(year, ev.month, ev.day, ev.hours, ev.minutes, 0),
        );

        return {
          id: restaurantId * 1000 + ev.day,
          name: ev.name,
          time: time.toISOString(),
          photo: ev.photo,
          restaurantId,
          updatedAt: modifiedIso,
          createdAt: modifiedIso,
          _order: index,
        };
      })
      .sort((a, b) => a.time.localeCompare(b.time))
      .map(({ _order, ...item }) => item);
  }

  private parseHtml(html: string, year: number): ParsedEvent[] {
    const parts = html.split(/<img\b/i);
    const events: ParsedEvent[] = [];

    for (let i = 1; i < parts.length; i++) {
      const part = parts[i];
      const srcMatch = part.match(
        /src=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp|gif))["']/i,
      );
      if (!srcMatch) continue;

      const eventMatch = part.match(
        /(\d{1,2})\s+([А-ЯЁA-Z]+)\s+В\s+(\d{1,2}):(\d{2})\s*[—\-–]\s*([^<\n\r]+)/i,
      );
      if (!eventMatch) continue;

      const monthName = eventMatch[2].toUpperCase().replace(/Ё/g, 'Е');
      const month = MONTHS[monthName];
      if (month == null) continue;

      const [hh, mm] = [
        Number(eventMatch[3]),
        Number(eventMatch[4]),
      ];
      const name = eventMatch[5]
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
      if (!name) continue;

      events.push({
        day: Number(eventMatch[1]),
        month,
        hours: hh,
        minutes: mm,
        name,
        photo: this.preferFullImage(srcMatch[1]),
      });
    }

    void year;
    return events;
  }

  private preferFullImage(url: string): string {
    return url.replace(/-\d+x\d+(\.(?:jpe?g|png|webp|gif))$/i, '$1');
  }

  private toIso(value: string | Date): string {
    if (value instanceof Date) return value.toISOString();
    const normalized = value.includes('T') ? value : value.replace(' ', 'T');
    const withZ = /Z$/i.test(normalized) ? normalized : `${normalized}Z`;
    const d = new Date(withZ);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
}
