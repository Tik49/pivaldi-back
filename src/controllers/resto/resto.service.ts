import { Injectable } from '@nestjs/common';
import { MysqlRestoService } from 'src/service/mysql/mysql-resto.service';

@Injectable()
export class RestoService {
  constructor(private mysqlResto: MysqlRestoService) {}

  findAll() {
    return this.mysqlResto.findAll();
  }
}
