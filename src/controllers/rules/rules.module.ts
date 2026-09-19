import { Module } from '@nestjs/common';
import { RulesService } from './rules.service';
import { RulesController } from './rules.controller';
import { MysqlRulesService } from 'src/service/mysql/mysql-rules.service';

@Module({
  controllers: [RulesController],
  providers: [RulesService, MysqlRulesService],
})
export class RulesModule {}
