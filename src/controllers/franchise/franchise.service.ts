import { HttpException, Injectable } from '@nestjs/common';
import { MysqlFranchiseService } from 'src/service/mysql/mysql-franchise.service';

@Injectable()
export class FranchiseService {
  constructor(private mysqlFranchise: MysqlFranchiseService) {}

  async findAll() {
    try {
      return await this.mysqlFranchise.findAll();
    } catch (error: any) {
      throw new HttpException(
        error.message || 'Ошибка сервера!',
        error.statusCode || 500,
      );
    }
  }
}
