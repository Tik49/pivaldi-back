import { Module } from '@nestjs/common';
import { AfficheService } from './affiche.service';
import { AfficheController } from './affiche.controller';
import { MysqlAfficheService } from 'src/service/mysql/mysql-affiche.service';

@Module({
  controllers: [AfficheController],
  providers: [AfficheService, MysqlAfficheService],
})
export class AfficheModule {}
