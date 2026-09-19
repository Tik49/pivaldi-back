import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';
import {
  domainForImg,
  folderPublicName,
  wooHomePageId,
  wooTermIds,
} from 'src/shared/utils/constants';

type ElementorNode = {
  elType?: string;
  widgetType?: string;
  settings?: Record<string, unknown>;
  elements?: ElementorNode[];
};

type WooCategoryRow = {
  id: number;
  name: string;
  comment: string | null;
  photo: string | null;
  isBar: number;
  catOrder: number | null;
};

type WooProductRow = {
  id: number;
  categoryId: number;
  name: string;
  photo: string | null;
  comment: string | null;
  price: string | null;
  menuOrder: number;
};

@Injectable()
export class WooMenuService {
  constructor(private readonly mysql: MysqlService) {}

  async getCategories(type: 'REGULAR' | 'FRANCHISE' = 'REGULAR') {
    const rows = await this.mysql.query<WooCategoryRow[]>(
      `
      SELECT
        t.term_id AS id,
        t.name AS name,
        COALESCE(
          (SELECT meta_value FROM wp_termmeta WHERE term_id = t.term_id AND meta_key = 'category_extra_description_text' LIMIT 1),
          NULL
        ) AS comment,
        (
          SELECT COALESCE(att.guid, CONCAT('https://pivaldi.ru/wp-content/uploads/', af.meta_value))
          FROM wp_termmeta tm
          LEFT JOIN wp_posts att ON att.ID = tm.meta_value
          LEFT JOIN wp_postmeta af ON af.post_id = att.ID AND af.meta_key = '_wp_attached_file'
          WHERE tm.term_id = t.term_id AND tm.meta_key = 'thumbnail_id'
          LIMIT 1
        ) AS photo,
        CASE WHEN t.slug = 'bar' THEN 1 ELSE 0 END AS isBar,
        CAST((SELECT meta_value FROM wp_termmeta WHERE term_id = t.term_id AND meta_key = 'order' LIMIT 1) AS UNSIGNED) AS catOrder
      FROM wp_terms t
      INNER JOIN wp_term_taxonomy tt ON tt.term_id = t.term_id
      WHERE tt.taxonomy = 'product_cat'
      ORDER BY catOrder IS NULL, catOrder ASC, t.name ASC
      `,
    );

    // WP has a single product_cat tree (no FRANCHISE split); same list, type matches request
    return rows.map((item) => ({
      id: Number(item.id),
      name: item.name,
      comment: this.stripHtml(item.comment),
      photo: this.toPhotoUrl(item.photo),
      isBar: Boolean(item.isBar),
      type,
      order: item.catOrder != null ? Number(item.catOrder) : 0,
      createdAt: null,
      updatedAt: null,
    }));
  }

  async getMenuItems(categoryId: number) {
    const rows = await this.mysql.query<WooProductRow[]>(
      `
      SELECT
        p.ID AS id,
        ? AS categoryId,
        p.post_title AS name,
        (
          SELECT COALESCE(att.guid, CONCAT('https://pivaldi.ru/wp-content/uploads/', af.meta_value))
          FROM wp_postmeta tm
          LEFT JOIN wp_posts att ON att.ID = tm.meta_value
          LEFT JOIN wp_postmeta af ON af.post_id = att.ID AND af.meta_key = '_wp_attached_file'
          WHERE tm.post_id = p.ID AND tm.meta_key = '_thumbnail_id'
          LIMIT 1
        ) AS photo,
        NULLIF(p.post_excerpt, '') AS comment,
        (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_price' LIMIT 1) AS price,
        p.menu_order AS menuOrder
      FROM wp_posts p
      INNER JOIN wp_term_relationships tr ON tr.object_id = p.ID
      INNER JOIN wp_term_taxonomy tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
      WHERE p.post_type = 'product'
        AND p.post_status = 'publish'
        AND tt.taxonomy = 'product_cat'
        AND tt.term_id = ?
      ORDER BY p.menu_order ASC, p.post_title ASC
      `,
      [categoryId, categoryId],
    );

    return rows.map((item) => this.mapProduct(item));
  }

  /**
   * Home slider from WP Elementor gallery on https://pivaldi.ru/
   * (wd_images_gallery). Falls back to Woo category «Спец блюда».
   */
  async getMainSwiper() {
    try {
      const fromWp = await this.getHomeSliderFromElementor();
      if (fromWp.length > 0) {
        return fromWp;
      }
    } catch (error) {
      console.warn('[menu/main] WP slider parse failed, fallback to Woo:', error);
    }
    return this.getMenuItems(wooTermIds.main);
  }

  private async getHomeSliderFromElementor() {
    const rows = await this.mysql.query<{ meta_value: string }[]>(
      `SELECT meta_value
       FROM wp_postmeta
       WHERE post_id = ? AND meta_key = '_elementor_data'
       LIMIT 1`,
      [wooHomePageId],
    );
    const raw = rows[0]?.meta_value;
    if (!raw) {
      return [];
    }

    const tree = JSON.parse(raw) as ElementorNode[];
    const gallery = this.findFirstWidget(tree, 'wd_images_gallery');
    const ids = gallery?.settings?.ids as
      | { id: number; url?: string }[]
      | undefined;
    if (!ids?.length) {
      return [];
    }

    const links = String(gallery?.settings?.custom_links ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    return ids.map((img, index) => {
      const url = (img.url || '').trim();
      const categoryId = this.categoryIdFromMenuLink(links[index] ?? '');
      return {
        id: Number(img.id),
        categoryId,
        // Banner images already contain title/price artwork — keep name empty
        name: '',
        photo: this.toPhotoUrl(url || null),
        comment: null,
        price: 0,
        order: index,
        createdAt: null,
        updatedAt: null,
        link: links[index] ?? null,
      };
    });
  }

  private findFirstWidget(
    nodes: ElementorNode[] | undefined,
    widgetType: string,
  ): ElementorNode | null {
    for (const node of nodes || []) {
      if (node.widgetType === widgetType) {
        return node;
      }
      const nested = this.findFirstWidget(node.elements, widgetType);
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  /** Map WP menu URLs like /pmenu/spets-blyuda/ → Woo term_id */
  private categoryIdFromMenuLink(link: string): number {
    if (!link) {
      return wooTermIds.main;
    }
    try {
      const path = new URL(link, domainForImg).pathname.toLowerCase();
      if (path.includes('spetspredlozheniya') || path.includes('akcii')) {
        return wooTermIds.stock;
      }
      if (path.includes('spets-blyuda')) {
        return wooTermIds.main;
      }
    } catch {
      /* ignore */
    }
    return wooTermIds.main;
  }

  async getStock() {
    return this.getMenuItems(wooTermIds.stock);
  }

  private mapProduct(item: WooProductRow) {
    const priceNum = item.price != null && item.price !== '' ? Number(item.price) : 0;
    return {
      id: Number(item.id),
      categoryId: Number(item.categoryId),
      name: item.name,
      photo: this.toPhotoUrl(item.photo),
      comment: this.stripHtml(item.comment),
      price: Number.isFinite(priceNum) ? priceNum : 0,
      order: Number(item.menuOrder) || 0,
      createdAt: null,
      updatedAt: null,
    };
  }

  private toPhotoUrl(photo: string | null): string {
    if (!photo) {
      return new URL(`${folderPublicName}null`, domainForImg).toString();
    }
    if (/^https?:\/\//i.test(photo)) {
      return photo;
    }
    return new URL(photo.replace(/^\//, ''), 'https://pivaldi.ru/').toString();
  }

  private stripHtml(value: string | null): string | null {
    if (!value) return null;
    return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || null;
  }
}
