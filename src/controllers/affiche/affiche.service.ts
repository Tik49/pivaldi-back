import { HttpException, Injectable } from '@nestjs/common';
import { MysqlAfficheService } from 'src/service/mysql/mysql-affiche.service';

@Injectable()
export class AfficheService {
  constructor(private mysqlAffiche: MysqlAfficheService) {}

  async findAll(id: number) {
    try {
      return await this.mysqlAffiche.findAll(id);
    } catch (error: any) {
      throw new HttpException(error, 500);
    }
  }
}
