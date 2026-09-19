import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RegisterPushDeviceDto } from './dto/create-push.dto';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { MysqlNotificationService } from 'src/service/mysql/mysql-notification.service';
import { MysqlPushDeviceService } from 'src/service/mysql/mysql-push-device.service';

@Injectable()
export class PushService {
  private readonly expo = new Expo();

  constructor(
    private mysqlNotification: MysqlNotificationService,
    private mysqlPushDevice: MysqlPushDeviceService,
  ) {}

  async getAll(page: number = 1, limit: number = 25) {
    try {
      return await this.mysqlNotification.getAll(page, limit);
    } catch (error: any) {
      throw new HttpException(error, HttpStatus.BAD_GATEWAY);
    }
  }

  async register(data: RegisterPushDeviceDto) {
    try {
      if (!Expo.isExpoPushToken(data.expoPushToken)) {
        throw new HttpException(
          'Invalid Expo push token',
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.mysqlPushDevice.upsert(data.expoPushToken, data.platform);
      return { ok: true };
    } catch (error: any) {
      throw new HttpException(error, HttpStatus.BAD_GATEWAY);
    }
  }

  async sendEverybody(payload: {
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }) {
    try {
      const tokens = await this.mysqlPushDevice.findAllTokens();
      await this.mysqlNotification.create(payload);
      return await this.sendToTokens(tokens, payload);
    } catch (error: any) {
      console.error('sendEverybody error:', error);
      throw new HttpException(
        error?.message ?? 'Ошибка при отправке уведомления',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  async sendToTokens(
    tokens: string[],
    payload: {
      title: string;
      body: string;
      data?: Record<string, unknown>;
    },
  ) {
    const messages: ExpoPushMessage[] = tokens
      .filter((t) => Expo.isExpoPushToken(t))
      .map((to) => ({
        to,
        sound: 'default',
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
        priority: 'high',
        channelId: 'default',
      }));

    if (messages.length === 0) {
      return { sent: 0, tickets: [] as unknown[] };
    }

    const chunks = this.expo.chunkPushNotifications(messages);
    const tickets: any[] = [];
    for (const chunk of chunks) {
      try {
        tickets.push(...(await this.expo.sendPushNotificationsAsync(chunk)));
      } catch (error: any) {
        console.error('Expo sendPushNotificationsAsync error:', error);
      }
    }

    const invalidTokens: string[] = [];
    for (let i = 0; i < tickets.length; i++) {
      const ticket = tickets[i] as any;

      if (ticket?.status === 'error') {
        const token = messages[i]?.to;
        console.error(
          `Push error for token ${String(token)}: ${ticket.message}`,
        );
        if (
          typeof token === 'string' &&
          ticket.details?.error === 'DeviceNotRegistered'
        ) {
          invalidTokens.push(token);
        }
      }
    }

    if (invalidTokens.length > 0) {
      await this.mysqlPushDevice.deleteByTokens(invalidTokens);
    }

    await this.mysqlNotification.updateCountByTitle(
      payload.title,
      messages.length,
    );

    return { sent: messages.length, tickets };
  }
}
