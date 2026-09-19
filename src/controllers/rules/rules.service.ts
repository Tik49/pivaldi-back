import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { MysqlRulesService } from 'src/service/mysql/mysql-rules.service';

@Injectable()
export class RulesService {
  constructor(private mysqlRules: MysqlRulesService) {}

  async findAll() {
    try {
      return await this.mysqlRules.findAll();
    } catch (error: any) {
      throw new HttpException(
        error.message || 'Внутренняя ошибка',
        error.status || HttpStatus.BAD_GATEWAY,
      );
    }
  }
}
