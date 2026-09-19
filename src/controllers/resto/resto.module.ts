import { Module } from '@nestjs/common';
import { RestoService } from './resto.service';
import { RestoController } from './resto.controller';
import { MysqlRestoService } from 'src/service/mysql/mysql-resto.service';
import { WooRestoContactsService } from 'src/service/woo/woo-resto-contacts.service';

@Module({
  controllers: [RestoController],
  providers: [RestoService, MysqlRestoService, WooRestoContactsService],
})
export class RestoModule {}
