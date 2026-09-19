import { Module } from '@nestjs/common';
import { CategoryService } from './category.service';
import { CategoryController } from './category.controller';
import { WooMenuService } from 'src/service/woo/woo-menu.service';

@Module({
  controllers: [CategoryController],
  providers: [CategoryService, WooMenuService],
})
export class CategoryModule {}
