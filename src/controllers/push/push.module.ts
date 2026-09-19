import { Module } from '@nestjs/common';
import { PushService } from './push.service';
import { PushController } from './push.controller';
import { MysqlNotificationService } from 'src/service/mysql/mysql-notification.service';
import { MysqlPushDeviceService } from 'src/service/mysql/mysql-push-device.service';

@Module({
  controllers: [PushController],
  providers: [PushService, MysqlNotificationService, MysqlPushDeviceService],
})
export class PushModule {}
