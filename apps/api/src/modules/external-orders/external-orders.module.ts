import { Module } from '@nestjs/common';
import {
  ExternalOrdersStaffController,
  ExternalOrdersOwnerController,
  ExternalOrdersWebhookController,
} from './external-orders.controller.js';
import { ExternalOrdersService } from './external-orders.service.js';

@Module({
  controllers: [
    ExternalOrdersStaffController,
    ExternalOrdersOwnerController,
    ExternalOrdersWebhookController,
  ],
  providers: [ExternalOrdersService],
  exports: [ExternalOrdersService],
})
export class ExternalOrdersModule {}
