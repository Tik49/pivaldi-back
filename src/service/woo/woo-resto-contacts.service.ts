import { Injectable, Logger } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import {
  domainForImg,
  wooBookingPageId,
  wooContactsPageId,
} from 'src/shared/utils/constants';

export type WpContactEntry = {
  title: string;
  name: string;
  address: string;
  phone: string;
  hoursText: string;
  tourPageUrl: string;
  tour3d: string;
  tourPageId: number | null;
  isFranchise: boolean;
  workHour: {
    day: number;
    openTime: string;
    closeTime: string;
  }[];
};

export type WpBookingEntry = {
  name: string;
  addressKey: string | null;
  city: string | null;
};

type ElementorNode = {
  elType?: string;
  widgetType?: string;
  settings?: Record<string, unknown>;
  elements?: ElementorNode[];
};

const DAY_INDEX: Record<string, number> = {
  пн: 0,
  вт: 1,
  ср: 2,
  чт: 3,
  пт: 4,
  сб: 5,
  вс: 6,
};

@Injectable()
export class WooRestoContactsService {
  private readonly logger = new Logger(WooRestoContactsService.name);

  constructor(private readonly mysql: MysqlService) {}

  async loadContacts(): Promise<WpContactEntry[]> {
    const [elementorJson, tourBySlug] = await Promise.all([
      this.loadElementorJson(wooContactsPageId),
      this.loadTourUrlBySlug(),
    ]);

    if (!elementorJson) {
      return [];
    }

    const toggles = this.collectToggles(JSON.parse(elementorJson) as ElementorNode[]);
    return toggles.map((toggle) => this.mapToggle(toggle, tourBySlug));
  }

  async loadBookings(): Promise<WpBookingEntry[]> {
    try {
      const elementorJson = await this.loadElementorJson(wooBookingPageId);
      if (!elementorJson) return [];

      const elements = JSON.parse(elementorJson) as ElementorNode[];
      return this.collectWidgets({ elements }, 'wd_button')
        .map((button) => this.mapBookingButton(button))
        .filter((entry) => entry !== null);
    } catch (error) {
      this.logger.error('Booking page is not readable', error);
      return [];
    }
  }

  private mapBookingButton(button: ElementorNode): WpBookingEntry | null {
    const link = button.settings?.link as { url?: string } | undefined;
    const rawUrl = (link?.url ?? '').trim();
    if (!URL.canParse(rawUrl)) return null;

    const url = new URL(rawUrl);
    if (!/(^|\.)restoplace\.ws$/i.test(url.hostname)) return null;

    const text = button.settings?.text;
    const name = this.normalizeName(
      this.stripHtml(typeof text === 'string' ? text : ''),
    );
    if (!name) return null;

    return {
      name,
      addressKey: url.searchParams.get('address'),
      city: url.searchParams.get('city'),
    };
  }

  private async loadElementorJson(pageId: number): Promise<string | null> {
    const rows = await this.mysql.query<{ meta_value: string }[]>(
      `SELECT meta_value
       FROM wp_postmeta
       WHERE post_id = ? AND meta_key = '_elementor_data'
       LIMIT 1`,
      [pageId],
    );
    return rows[0]?.meta_value ?? null;
  }

  private async loadTourUrlBySlug(): Promise<Map<string, { url: string; pageId: number }>> {
    const rows = await this.mysql.query<
      { ID: number; post_name: string; meta_value: string }[]
    >(
      `SELECT p.ID, p.post_name, pm.meta_value
       FROM wp_posts p
       JOIN wp_postmeta pm ON pm.post_id = p.ID AND pm.meta_key = '_elementor_data'
       WHERE p.post_type = 'page'
         AND p.post_status = 'publish'
         AND pm.meta_value LIKE '%tour.html%'`,
    );

    const map = new Map<string, { url: string; pageId: number }>();
    for (const row of rows) {
      const tour3d = this.extractTourUrl(row.meta_value);
      if (tour3d) {
        map.set(row.post_name, { url: tour3d, pageId: Number(row.ID) });
      }
    }
    return map;
  }

  private collectToggles(nodes: ElementorNode[]): ElementorNode[] {
    const result: ElementorNode[] = [];

    const walk = (items: ElementorNode[] | undefined) => {
      if (!items) return;
      for (const item of items) {
        if (item.widgetType === 'wd_toggle') {
          result.push(item);
        }
        walk(item.elements);
      }
    };

    walk(nodes);
    return result;
  }

  private mapToggle(
    toggle: ElementorNode,
    tourBySlug: Map<string, { url: string; pageId: number }>,
  ): WpContactEntry {
    const title = this.stripHtml(String(toggle.settings?.element_title ?? ''));
    const textBlocks = this.collectWidgets(toggle, 'wd_text_block').map((node) =>
      this.stripHtml(String(node.settings?.text ?? '')),
    );
    const button = this.collectWidgets(toggle, 'wd_button')[0];
    const link = button?.settings?.link as { url?: string } | undefined;
    const tourPageUrl = (link?.url ?? '').trim();

    const addressBlock =
      textBlocks.find((text) => /pivaldi/i.test(text) && text.length > 10) ??
      textBlocks[0] ??
      '';
    const hoursText =
      textBlocks.find((text) => /время\s+работы/i.test(text)) ?? '';
    const phoneText =
      textBlocks.find((text) => /(\+7|8\s*\(|tel)/i.test(text)) ?? '';

    const { name, address } = this.splitNameAddress(addressBlock, title);
    const resolvedName = name || this.normalizeName(title);
    const phone = this.extractPhone(phoneText);
    const slug = this.slugFromUrl(tourPageUrl);
    const tourMeta = slug ? tourBySlug.get(slug) : undefined;
    const isFranchise = /city/i.test(title) || /city/i.test(name);

    return {
      title,
      name: resolvedName,
      address,
      phone,
      hoursText,
      tourPageUrl,
      tour3d: tourMeta?.url ?? '',
      tourPageId: tourMeta?.pageId ?? null,
      isFranchise,
      workHour: this.parseWorkHours(hoursText),
    };
  }

  private collectWidgets(root: ElementorNode, widgetType: string): ElementorNode[] {
    const result: ElementorNode[] = [];
    const walk = (items: ElementorNode[] | undefined) => {
      if (!items) return;
      for (const item of items) {
        if (item.widgetType === widgetType) {
          result.push(item);
        }
        walk(item.elements);
      }
    };
    walk(root.elements);
    return result;
  }

  private splitNameAddress(block: string, title: string) {
    const titleName = this.normalizeName(title.split('\n')[0] ?? title);
    const cleaned = block.replace(/\s+/g, ' ').trim();
    const withoutHours = cleaned
      .replace(/время\s+работы:.+$/i, '')
      .trim();

    if (!withoutHours) {
      return { name: titleName, address: '' };
    }

    const escapedName = titleName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const address = withoutHours
      .replace(
        new RegExp(`^PIVALDI(?:\\s+CITY)?\\s+${escapedName}\\s*`, 'i'),
        '',
      )
      .replace(/^PIVALDI(?:\s+CITY)?\s+/i, '')
      .replace(new RegExp(`^${escapedName}\\s+`, 'i'), '')
      .trim();

    const titleParts = this.stripHtml(title)
      .split('\n')
      .map((part) => part.trim())
      .filter(Boolean);
    const resolvedAddress =
      address && !/^PIVALDI/i.test(address)
        ? address
        : titleParts.slice(1).join(', ') || withoutHours;

    return {
      name: titleName,
      address: resolvedAddress,
    };
  }

  private normalizeName(value: string): string {
    return value
      .replace(/<[^>]+>/g, '')
      .replace(/^PIVALDI\s+CITY\s+/i, '')
      .replace(/^PIVALDI\s+/i, '')
      .replace(/^Pivaldi\s+(?:City\s+)?/i, '')
      .trim()
      .toLowerCase();
  }

  private extractPhone(text: string): string {
    const match = text.match(/(?:\+7|8)\s*[\(\s-]*(\d[\d\s\-\(\)]{8,12}\d)/);
    if (!match) return '';
    return match[0].replace(/\D/g, '');
  }

  private extractTourUrl(elementorData: string): string | null {
    const normalized = elementorData.replace(/\\\//g, '/');
    const match =
      normalized.match(/https?:\/\/pivaldi\.ru\/(3dtour[^"'\\s]+?tour\.html)/i) ??
      normalized.match(/(3dtour[^"'\\s]+?tour\.html)/i);

    if (!match) {
      return null;
    }

    return new URL(match[1].replace(/^\//, ''), domainForImg).toString();
  }

  private slugFromUrl(url: string): string | null {
    if (!url) return null;
    try {
      const pathname = new URL(url).pathname.replace(/\/+$/, '');
      const slug = pathname.split('/').filter(Boolean).pop();
      return slug ?? null;
    } catch {
      return null;
    }
  }

  private parseWorkHours(text: string) {
    if (!text) return [];

    const cleaned = text
      .replace(/время\s+работы\s*:?\s*/i, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (/ежедневно/i.test(cleaned)) {
      const daily = cleaned.match(/(\d{1,2}:\d{2})\s*[-—–]\s*(\d{1,2}:\d{2})/);
      if (daily) {
        const openTime = this.normalizeTime(daily[1]);
        const closeTime = this.normalizeTime(daily[2]);
        return Array.from({ length: 7 }, (_, day) => ({
          day,
          openTime,
          closeTime,
        }));
      }
    }

    const segments =
      cleaned.match(
        /([пнвтсрчтптсб\/\-\s]+)\s*:\s*(\d{1,2}:\d{2})\s*[-—–]\s*(\d{1,2}:\d{2})/gi,
      ) ?? [];

    const hours: { day: number; openTime: string; closeTime: string }[] = [];

    for (const segment of segments) {
      const match = segment.match(
        /([пнвтсрчтптсб\/\-\s]+)\s*:\s*(\d{1,2}:\d{2})\s*[-—–]\s*(\d{1,2}:\d{2})/i,
      );
      if (!match) continue;

      const days = this.expandDayTokens(match[1]);
      const openTime = this.normalizeTime(match[2]);
      const closeTime = this.normalizeTime(match[3]);

      for (const day of days) {
        hours.push({ day, openTime, closeTime });
      }
    }

    return hours.sort((a, b) => a.day - b.day);
  }

  private expandDayTokens(token: string): number[] {
    const days = new Set<number>();
    const parts = token
      .toLowerCase()
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean);

    for (const part of parts) {
      const rangeMatch = part.match(/^([а-яё]{2})\s*-\s*([а-яё]{2})$/i);
      if (rangeMatch) {
        const start = DAY_INDEX[rangeMatch[1]];
        const end = DAY_INDEX[rangeMatch[2]];
        if (start == null || end == null) continue;
        for (let day = start; day <= end; day++) {
          days.add(day);
        }
        continue;
      }

      const day = DAY_INDEX[part.slice(0, 2)];
      if (day != null) {
        days.add(day);
      }
    }

    return [...days].sort((a, b) => a - b);
  }

  private normalizeTime(value: string): string {
    const [hh, mm] = value.split(':');
    return `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`;
  }

  private stripHtml(value: string): string {
    return value
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+\n/g, '\n')
      .replace(/\n\s+/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }
}
