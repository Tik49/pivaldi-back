import { Injectable } from '@nestjs/common';
import { cityMenu } from 'src/shared/utils/constants';

type StoreCategory = {
  id: number;
  name: string;
  slug: string;
  description: string;
  image: { src: string } | null;
};

type StoreProduct = {
  id: number;
  name: string;
  short_description: string;
  images: { src: string }[];
  prices: { price: string; currency_minor_unit: number };
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15 * 1000;

/** Menu of https://pivaldi.city/ (separate WordPress, available only over HTTP) */
@Injectable()
export class CityMenuService {
  private readonly cache = new Map<
    string,
    { value: unknown; expiresAt: number }
  >();

  isCityCategory(categoryId: number): boolean {
    return categoryId > cityMenu.idOffset;
  }

  async getCategories() {
    return this.cached('categories', async () => {
      const [menuPage, categories] = await Promise.all([
        this.fetchText('/menu/'),
        this.fetchJson<StoreCategory[]>(
          '/wp-json/wc/store/v1/products/categories?per_page=100',
        ),
      ]);

      const slugs = [
        ...new Set(
          [...menuPage.matchAll(/\/pmenu\/([a-z0-9-]+)\//g)].map((m) => m[1]),
        ),
      ];
      const result = slugs
        .map((slug) => categories.find((item) => item.slug === slug))
        .filter((item): item is StoreCategory => Boolean(item))
        .map((item, order) => ({
          id: cityMenu.idOffset + item.id,
          name: this.cleanText(item.name) ?? '',
          comment: this.cleanText(item.description),
          photo: item.image?.src ?? null,
          isBar: item.id === cityMenu.barCategoryId,
          type: 'FRANCHISE' as const,
          order,
          createdAt: null,
          updatedAt: null,
        }));

      if (!result.length) {
        throw new Error('pivaldi.city: menu categories not found');
      }
      return result;
    });
  }

  async getMenuItems(categoryId: number) {
    const sourceId = categoryId - cityMenu.idOffset;

    return this.cached(`items:${sourceId}`, () =>
      sourceId === cityMenu.barCategoryId
        ? this.loadBarGallery(categoryId)
        : this.loadProducts(categoryId, sourceId),
    );
  }

  async getStock() {
    return this.getMenuItems(cityMenu.idOffset + cityMenu.stockCategoryId);
  }

  private async loadProducts(categoryId: number, sourceId: number) {
    const products = await this.fetchJson<StoreProduct[]>(
      `/wp-json/wc/store/v1/products?category=${sourceId}&per_page=100&orderby=menu_order&order=asc`,
    );

    return products.map((item, order) => ({
      id: item.id,
      categoryId,
      name: this.cleanText(item.name) ?? '',
      photo: item.images[0]?.src ?? null,
      // comment: this.cleanText(item.short_description),
      comment: null,
      price:
        Number(item.prices.price) / 10 ** item.prices.currency_minor_unit || 0,
      order,
      createdAt: null,
      updatedAt: null,
    }));
  }

  /** Bar page is a gallery of menu images from a Woodmart layout, not products */
  private async loadBarGallery(categoryId: number) {
    const layout = await this.fetchJson<{ content: { rendered: string } }>(
      `/wp-json/wp/v2/woodmart_layout/${cityMenu.barLayoutId}?_fields=content`,
    );
    const photos = [
      ...new Set(
        [
          ...layout.content.rendered.matchAll(
            /<img[^>]+src="([^"]+\/wp-content\/uploads\/[^"]+\.(?:jpe?g|png|webp))"/gi,
          ),
        ].map((m) => m[1].replace(/-\d+x\d+(\.\w+)$/, '$1')),
      ),
    ];

    if (!photos.length) {
      throw new Error('pivaldi.city: bar gallery not found');
    }
    return photos.map((photo, order) => ({
      id: order,
      categoryId,
      name: '',
      photo,
      comment: null,
      price: 0,
      order,
      createdAt: null,
      updatedAt: null,
    }));
  }

  /** Keeps serving the last good answer while pivaldi.city is unavailable */
  private async cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value as T;
    }
    try {
      const value = await load();
      this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
      return value;
    } catch (error) {
      if (!hit) throw error;
      console.warn(`[menu/city] ${key}: using cached data:`, error);
      return hit.value as T;
    }
  }

  private async fetchJson<T>(path: string): Promise<T> {
    return JSON.parse(await this.fetchText(path)) as T;
  }

  private async fetchText(path: string): Promise<string> {
    const res = await fetch(cityMenu.siteUrl + path, {
      // Without this cookie the hosting may answer with a JS stub
      headers: { Cookie: 'beget=begetok' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`pivaldi.city ${path}: HTTP ${res.status}`);
    }
    return res.text();
  }

  private cleanText(value: string | null): string | null {
    if (!value) return null;
    return (
      value
        .replace(/\s*<br\s*\/?>\s*/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&#(\d+);/g, (_, code: string) =>
          String.fromCodePoint(Number(code)),
        )
        .replace(/&nbsp;/g, ' ')
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/[^\S\n]+/g, ' ')
        .trim() || null
    );
  }
}
