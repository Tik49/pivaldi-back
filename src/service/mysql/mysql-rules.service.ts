import { Injectable } from '@nestjs/common';
import { MysqlService } from '../mysql/mysql.service';

type RuleRow = {
  id: number;
  type: 'negative' | 'positive';
  text: string;
};

@Injectable()
export class MysqlRulesService {
  constructor(private readonly mysql: MysqlService) {}

  async findAll() {
    const rows = await this.mysql.query<RuleRow[]>(
      `SELECT id, type, text FROM Rules ORDER BY createdAt ASC`,
    );

    const mapped = rows.map((item) => ({
      id: Number(item.id),
      type: item.type,
      text: item.text,
    }));

    return {
      negative: mapped.filter((item) => item.type === 'negative'),
      positive: mapped.filter((item) => item.type === 'positive'),
    };
  }
}
