import { Module } from '@nestjs/common';
import { EmailSletterService } from './email-sletter.service';
import { EmailSletterController } from './email-sletter.controller';
import { EmailService } from 'src/service/email/email.service';

@Module({
  controllers: [EmailSletterController],
  providers: [EmailSletterService, EmailService],
})
export class EmailSletterModule {}
