import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CityMenuService } from 'src/service/woo/city-menu.service';
import { WooMenuService } from 'src/service/woo/woo-menu.service';

export type MenuCategoryType = 'REGULAR' | 'FRANCHISE';

@Injectable()
export class CategoryService {
  constructor(
    private wooMenu: WooMenuService,
    private cityMenu: CityMenuService,
  ) {}

  async getCategory(type: MenuCategoryType) {
    if (type === 'FRANCHISE') {
      return this.fromCity(() => this.cityMenu.getCategories());
    }
    return this.wooMenu.getCategories(type);
  }

  async getMenuItem(id: number) {
    if (this.cityMenu.isCityCategory(id)) {
      return this.fromCity(() => this.cityMenu.getMenuItems(id));
    }
    return this.wooMenu.getMenuItems(id);
  }

  async getMainSwiper() {
    try {
      return await this.wooMenu.getMainSwiper();
    } catch (error: any) {
      throw new HttpException(error, HttpStatus.BAD_GATEWAY);
    }
  }

  async getStock(type: MenuCategoryType) {
    if (type === 'FRANCHISE') {
      return this.fromCity(() => this.cityMenu.getStock());
    }
    try {
      return await this.wooMenu.getStock();
    } catch (error: any) {
      throw new HttpException(error, HttpStatus.BAD_GATEWAY);
    }
  }

  private async fromCity<T>(load: () => Promise<T>): Promise<T> {
    try {
      return await load();
    } catch (error) {
      console.error('[menu/city]', error);
      throw new HttpException('City menu unavailable', HttpStatus.BAD_GATEWAY);
    }
  }
}
