import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type {
  NotificationCategory,
  UserNotificationDto,
  NotificationsListResponseDto,
} from '@restaurant-saas/contracts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  private mapRow(r: any): UserNotificationDto {
    return {
      id: r.id,
      tenantId: r.tenant_id ?? null,
      locationId: r.location_id ?? null,
      category: r.category as NotificationCategory,
      title: r.title,
      body: r.body,
      actionUrl: r.action_url ?? null,
      isRead: Boolean(r.is_read),
      readAt: r.read_at ? new Date(r.read_at).toISOString() : null,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async listUserNotifications(
    userId: string,
    rawLimit?: unknown
  ): Promise<NotificationsListResponseDto> {
    const parsed = Number(rawLimit);
    const limit =
      Number.isFinite(parsed) && parsed > 0
        ? Math.max(1, Math.min(100, Math.trunc(parsed)))
        : 30;

    const [listRes, unreadRes] = await Promise.all([
      this.db.query(
        `SELECT * FROM user_notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [userId, limit]
      ),
      this.db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM user_notifications
         WHERE user_id = $1 AND is_read = false`,
        [userId]
      ),
    ]);

    return {
      notifications: listRes.rows.map((r) => this.mapRow(r)),
      unreadCount: Number(unreadRes.rows[0]?.count ?? 0),
    };
  }

  async markAsRead(
    userId: string,
    notificationId: string
  ): Promise<UserNotificationDto> {
    if (!UUID_REGEX.test(notificationId)) {
      throw new BadRequestException('Invalid notification ID.');
    }

    const res = await this.db.query(
      `UPDATE user_notifications
       SET is_read = true, read_at = COALESCE(read_at, now())
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId]
    );

    if (res.rows.length === 0) {
      throw new NotFoundException('Notification not found.');
    }

    return this.mapRow(res.rows[0]);
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const res = await this.db.query<{ id: string }>(
      `UPDATE user_notifications
       SET is_read = true, read_at = now()
       WHERE user_id = $1 AND is_read = false
       RETURNING id`,
      [userId]
    );
    return { updatedCount: res.rows.length };
  }

  async notifyUser(params: {
    userId: string;
    tenantId?: string | null;
    locationId?: string | null;
    category: NotificationCategory;
    title: string;
    body: string;
    actionUrl?: string | null;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO user_notifications (
         tenant_id, location_id, user_id, category, title, body, action_url
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        params.tenantId ?? null,
        params.locationId ?? null,
        params.userId,
        params.category,
        params.title.slice(0, 140),
        params.body,
        params.actionUrl ?? null,
      ]
    );
  }

  async notifyTenantUsers(params: {
    tenantId: string;
    locationId?: string | null;
    roleCodes?: string[];
    category: NotificationCategory;
    title: string;
    body: string;
    actionUrl?: string | null;
  }): Promise<void> {
    const queryParams: any[] = [params.tenantId];
    let roleFilter = '';
    if (params.roleCodes && params.roleCodes.length > 0) {
      queryParams.push(params.roleCodes);
      roleFilter = `AND r.code = ANY($${queryParams.length}::text[])`;
    }

    let locationFilter = '';
    if (params.locationId) {
      queryParams.push(params.locationId);
      locationFilter = `AND (
        r.code IN ('OWNER', 'RESTAURANT_OWNER')
        OR EXISTS (
          SELECT 1 FROM location_memberships lm
          WHERE lm.membership_id = tm.id AND lm.location_id = $${queryParams.length}
        )
      )`;
    }

    const usersRes = await this.db.query<{ user_id: string }>(
      `SELECT DISTINCT tm.user_id
       FROM tenant_memberships tm
       JOIN membership_roles mr ON mr.membership_id = tm.id
       JOIN roles r ON r.id = mr.role_id
       WHERE tm.tenant_id = $1 AND tm.status = 'ACTIVE' ${roleFilter} ${locationFilter}`,
      queryParams
    );

    if (usersRes.rows.length === 0) return;

    const userIds = usersRes.rows.map((r) => r.user_id);
    await this.db.query(
      `INSERT INTO user_notifications (
         tenant_id, location_id, user_id, category, title, body, action_url
       )
       SELECT $1, $2, uid, $3, $4, $5, $6
       FROM UNNEST($7::uuid[]) AS uid`,
      [
        params.tenantId,
        params.locationId ?? null,
        params.category,
        params.title.slice(0, 140),
        params.body,
        params.actionUrl ?? null,
        userIds,
      ]
    );
  }
}
