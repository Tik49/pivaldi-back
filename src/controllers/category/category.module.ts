import { Module } from '@nestjs/common';
import { CategoryService } from './category.service';
import { CategoryController } from './category.controller';
import { CityMenuService } from 'src/service/woo/city-menu.service';
import { WooMenuService } from 'src/service/woo/woo-menu.service';

@Module({
  controllers: [CategoryController],
  providers: [CategoryService, WooMenuService, CityMenuService],
})
export class CategoryModule {}
