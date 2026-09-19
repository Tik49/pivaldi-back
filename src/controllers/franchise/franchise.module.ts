import { Module } from '@nestjs/common';
import { FranchiseService } from './franchise.service';
import { FranchiseController } from './franchise.controller';
import { MysqlFranchiseService } from 'src/service/mysql/mysql-franchise.service';

@Module({
  controllers: [FranchiseController],
  providers: [FranchiseService, MysqlFranchiseService],
})
export class FranchiseModule {}
