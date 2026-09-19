import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import {
  domainForImg,
  folderPublicName,
  wooFranchisePhotos,
} from 'src/shared/utils/constants';

type FranchiseRow = {
  id: number;
  photo: string;
  order: number;
  updatedAt: string | Date;
  createdAt: string | Date;
};

@Injectable()
export class MysqlFranchiseService {
  constructor(private readonly mysql: MysqlService) {}

  async findAll() {
    const rows = await this.mysql.query<FranchiseRow[]>(
      'SELECT id, photo, `order`, updatedAt, createdAt FROM Franchise ORDER BY `order` ASC',
    );

    return rows.map((item) => ({
      id: Number(item.id),
      photo: this.resolvePhoto(item.photo, Number(item.order)),
      order: Number(item.order),
      updatedAt: this.toIso(item.updatedAt),
      createdAt: this.toIso(item.createdAt),
    }));
  }

  /** Prefer WP gallery; legacy UUID files under /public/ are missing on pivaldi.ru */
  private resolvePhoto(photo: string | null, order: number): string {
    if (photo && /^https?:\/\//i.test(photo)) {
      return photo;
    }
    if (photo && photo.includes('wp-content/uploads/')) {
      return new URL(photo.replace(/^\//, ''), domainForImg).toString();
    }

    const fromWp = wooFranchisePhotos[order - 1];
    if (fromWp) {
      return fromWp;
    }

    if (!photo) {
      return '';
    }
    return new URL(`${folderPublicName}${photo}`, domainForImg).toString();
  }

  private toIso(value: string | Date): string {
    if (value instanceof Date) return value.toISOString();
    const normalized = value.includes('T') ? value : value.replace(' ', 'T');
    const withZ = /Z$/i.test(normalized) ? normalized : `${normalized}Z`;
    const d = new Date(withZ);
    return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
  }
}
