import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { WooMenuService } from 'src/service/woo/woo-menu.service';

export type MenuCategoryType = 'REGULAR' | 'FRANCHISE';

@Injectable()
export class CategoryService {
  constructor(private wooMenu: WooMenuService) {}

  async getCategory(type: MenuCategoryType) {
    return this.wooMenu.getCategories(type);
  }

  async getMenuItem(id: number) {
    return this.wooMenu.getMenuItems(id);
  }

  async getMainSwiper() {
    try {
      return await this.wooMenu.getMainSwiper();
    } catch (error: any) {
      throw new HttpException(error, HttpStatus.BAD_GATEWAY);
    }
  }

  async getStock(_type: MenuCategoryType) {
    try {
      return await this.wooMenu.getStock();
    } catch (error: any) {
      throw new HttpException(error, HttpStatus.BAD_GATEWAY);
    }
  }
}
