import {
  Controller,
  Get,
  Patch,
  Post,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NotificationsService } from './notifications.service.js';

@Controller('v1/notifications')
@UseGuards(AuthGuard('supabase-jwt'))
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async listNotifications(@Req() req: any, @Query('limit') limit?: string) {
    return this.notificationsService.listUserNotifications(req.user.userId, limit);
  }

  @Patch(':id/read')
  async markAsRead(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string
  ) {
    return this.notificationsService.markAsRead(req.user.userId, id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllAsRead(@Req() req: any) {
    return this.notificationsService.markAllAsRead(req.user.userId);
  }
}
