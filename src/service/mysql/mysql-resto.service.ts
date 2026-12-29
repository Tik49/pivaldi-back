import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import {
  domainForImg,
  folderPublicName,
  wooDeliveryLogos,
} from 'src/shared/utils/constants';
import {
  WpBookingEntry,
  WpContactEntry,
  WooRestoContactsService,
} from '../woo/woo-resto-contacts.service';

type RestoRow = {
  id: number;
  name: string;
  address: string;
  phone: string | number | bigint;
  isFranchise: number | boolean;
  restoplace: any;
  tour3d: string;
  updatedAt: Date | string;
  createdAt: Date | string;
  order: number;
};

type Restoplace = { key: string; name: string };

type DeliveryRow = {
  id: number;
  restaurantId: number;
  photo: string | null;
  name: string | null;
  slug: 'pickup' | 'delivery';
  link: string | null;
  updatedAt: Date | string;
  createdAt: Date | string;
  phone: string | number | bigint | null;
};

type HourRow = {
  id: number;
  day: number;
  openTime: string;
  closeTime: string;
  isClosed: number | boolean;
  type: 'REGULAR' | 'FRANCHISE';
  updatedAt: Date | string;
  createdAt: Date | string;
};

@Injectable()
export class MysqlRestoService {
  constructor(
    private readonly mysql: MysqlService,
    private readonly wooContacts: WooRestoContactsService,
  ) {}

  async findAll() {
    const [restos, deliveries, workTime, wpContacts, wpBookings] = await Promise.all([
      this.mysql.query<RestoRow[]>(
        `SELECT id, name, address, phone, isFranchise, restoplace, tour3d, updatedAt, createdAt, \`order\`
         FROM Restaurant
         ORDER BY \`order\` ASC`,
      ),
      this.mysql.query<DeliveryRow[]>(
        `SELECT id, restaurantId, photo, name, slug, link, updatedAt, createdAt, phone FROM Delivery`,
      ),
      this.mysql.query<HourRow[]>(
        `SELECT id, day, openTime, closeTime, isClosed, type, updatedAt, createdAt FROM WorkingHour`,
      ),
      this.wooContacts.loadContacts(),
      this.wooContacts.loadBookings(),
    ]);

    const mainBranch = workTime
      .filter((item) => item.type === 'REGULAR')
      .map((h) => this.mapHour(h));
    const franchiseBranch = workTime
      .filter((item) => item.type === 'FRANCHISE')
      .map((h) => this.mapHour(h));

    if (wpContacts.length === 0) {
      return restos.map((item) =>
        this.buildResto(item, deliveries, mainBranch, franchiseBranch),
      );
    }

    return this.mergeWithWordPress(
      restos,
      deliveries,
      mainBranch,
      franchiseBranch,
      wpContacts,
      wpBookings,
    );
  }

  private mergeWithWordPress(
    restos: RestoRow[],
    deliveries: DeliveryRow[],
    mainBranch: ReturnType<MysqlRestoService['mapHour']>[],
    franchiseBranch: ReturnType<MysqlRestoService['mapHour']>[],
    wpContacts: WpContactEntry[],
    wpBookings: WpBookingEntry[],
  ) {
    const byTour = new Map(
      restos
        .filter((item) => item.tour3d)
        .map((item) => [this.tourKey(item.tour3d), item]),
    );
    const byName = new Map(
      restos.map((item) => [this.nameKey(item.name), item]),
    );
    const usedDbIds = new Set<number>();

    return wpContacts.map((wp, index) => {
      const db =
        (wp.tour3d ? byTour.get(this.tourKey(wp.tour3d)) : undefined) ??
        byName.get(this.nameKey(wp.name));

      if (db) {
        usedDbIds.add(Number(db.id));
      }

      const id = db
        ? Number(db.id)
        : wp.tourPageId ?? 900000 + index;
      const isFranchise = wp.isFranchise || Boolean(db?.isFranchise);
      const fallbackHours = isFranchise ? franchiseBranch : mainBranch;
      const workHour =
        wp.workHour.length > 0
          ? wp.workHour.map((hour, hourIndex) => ({
              id: id * 100 + hourIndex,
              day: hour.day,
              openTime: hour.openTime,
              closeTime: hour.closeTime,
              isClosed: false,
              type: isFranchise ? ('FRANCHISE' as const) : ('REGULAR' as const),
              updatedAt: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            }))
          : wp.hoursText
            ? []
            : db
              ? fallbackHours
              : [];

      const dbRestoplace: Restoplace[] =
        db && typeof db.restoplace === 'string'
          ? JSON.parse(db.restoplace)
          : db?.restoplace ?? [];
      const restoplace = this.mergeRestoplace(
        dbRestoplace,
        wp.name || db?.name || wp.title,
        isFranchise,
        wpBookings,
      );

      return {
        id,
        name: wp.name || db?.name || wp.title,
        address: wp.address || db?.address || '',
        phone: wp.phone || db?.phone?.toString() || '',
        isFranchise,
        restoplace,
        tour3d: wp.tour3d || db?.tour3d || '',
        updatedAt: db ? this.toIso(db.updatedAt) : new Date().toISOString(),
        createdAt: db ? this.toIso(db.createdAt) : new Date().toISOString(),
        order: index,
        delivery: db
          ? deliveries
              .filter((d) => Number(d.restaurantId) === Number(db.id))
              .sort((a, b) => Number(a.id) - Number(b.id))
              .map((delivery) => ({
                id: Number(delivery.id),
                restaurantId: Number(delivery.restaurantId),
                photo: this.resolveDeliveryPhoto(delivery.photo, delivery.name),
                name: delivery.name,
                slug: delivery.slug,
                link: delivery.link,
                updatedAt: this.toIso(delivery.updatedAt),
                createdAt: this.toIso(delivery.createdAt),
                phone: delivery.phone?.toString() || '',
              }))
          : [],
        workHour,
      };
    });
  }

  private mergeRestoplace(
    dbRestoplace: Restoplace[],
    name: string,
    isFranchise: boolean,
    wpBookings: WpBookingEntry[],
  ): Restoplace[] {
    if (wpBookings.length === 0) return dbRestoplace;

    const others = dbRestoplace.filter((item) => item.name !== 'default');
    const booking = wpBookings.find(
      (item) => this.nameKey(item.name) === this.nameKey(name),
    );
    if (!booking) return others;

    const key =
      booking.addressKey ||
      dbRestoplace.find((item) => item.name === 'default')?.key ||
      (isFranchise ? null : booking.city);

    return key ? [{ key, name: 'default' }, ...others] : others;
  }

  private buildResto(
    item: RestoRow,
    deliveries: DeliveryRow[],
    mainBranch: ReturnType<MysqlRestoService['mapHour']>[],
    franchiseBranch: ReturnType<MysqlRestoService['mapHour']>[],
  ) {
    const isFranchise = Boolean(item.isFranchise);
    const restoplace =
      typeof item.restoplace === 'string'
        ? JSON.parse(item.restoplace)
        : item.restoplace;

    return {
      id: Number(item.id),
      name: item.name,
      address: item.address,
      phone: item.phone?.toString() ?? '',
      isFranchise,
      restoplace,
      tour3d: item.tour3d,
      updatedAt: this.toIso(item.updatedAt),
      createdAt: this.toIso(item.createdAt),
      order: Number(item.order),
      delivery: deliveries
        .filter((d) => Number(d.restaurantId) === Number(item.id))
        .sort((a, b) => Number(a.id) - Number(b.id))
        .map((delivery) => ({
          id: Number(delivery.id),
          restaurantId: Number(delivery.restaurantId),
          photo: this.resolveDeliveryPhoto(delivery.photo, delivery.name),
          name: delivery.name,
          slug: delivery.slug,
          link: delivery.link,
          updatedAt: this.toIso(delivery.updatedAt),
          createdAt: this.toIso(delivery.createdAt),
          phone: delivery.phone?.toString() || '',
        })),
      workHour: isFranchise ? franchiseBranch : mainBranch,
    };
  }

  private nameKey(name: string): string {
    return name
      .toLowerCase()
      .replace(/^pivaldi\s+city\s+/i, '')
      .replace(/^pivaldi\s+/i, '')
      .trim();
  }

  private tourKey(url: string): string {
    if (!url) return '';
    try {
      return new URL(url).pathname.replace(/\/+$/, '').toLowerCase();
    } catch {
      return url.replace(/\/+$/, '').toLowerCase();
    }
  }

  /** Prefer WP media URLs; legacy UUID files under /public/ are missing on pivaldi.ru */
  private resolveDeliveryPhoto(
    photo: string | null,
    name: string | null,
  ): string {
    if (!photo) {
      return '';
    }
    if (/^https?:\/\//i.test(photo)) {
      return photo;
    }
    if (photo.includes('wp-content/uploads/')) {
      return new URL(photo.replace(/^\//, ''), domainForImg).toString();
    }

    const key = (name || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (key.includes('яндекс') || key.includes('yandex')) {
      return wooDeliveryLogos.yandex;
    }
    if (key.includes('delivery') || key.includes('delivery club')) {
      return wooDeliveryLogos.deliveryClub;
    }
    if (key.includes('купер') || key.includes('kuper')) {
      return wooDeliveryLogos.kuper;
    }

    return new URL(`${folderPublicName}${photo}`, domainForImg).toString();
  }

  private mapHour(h: HourRow) {
    return {
      id: Number(h.id),
      day: Number(h.day),
      openTime: h.openTime,
      closeTime: h.closeTime,
      isClosed: Boolean(h.isClosed),
      type: h.type,
      updatedAt: this.toIso(h.updatedAt),
      createdAt: this.toIso(h.createdAt),
    };
  }

  private toIso(value: Date | string): string {
    if (typeof value === 'string') {
      const normalized = value.includes('T')
        ? value
        : value.replace(' ', 'T');
      const trimmed = normalized.replace(/(\.\d{3})\d+$/, '$1');
      return trimmed.endsWith('Z') ? trimmed : `${trimmed}Z`;
    }

    // mysql2 maps DATETIME to local Date; wall-clock equals stored UTC values
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    const hh = String(value.getHours()).padStart(2, '0');
    const mm = String(value.getMinutes()).padStart(2, '0');
    const ss = String(value.getSeconds()).padStart(2, '0');
    const ms = String(value.getMilliseconds()).padStart(3, '0');
    return `${y}-${m}-${d}T${hh}:${mm}:${ss}.${ms}Z`;
  }
}