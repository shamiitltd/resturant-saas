export type NotificationCategory = 'ORDER' | 'BILLING' | 'SUBSCRIPTION' | 'SYSTEM';

export interface UserNotificationDto {
  id: string;
  tenantId: string | null;
  locationId: string | null;
  category: NotificationCategory;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListResponseDto {
  notifications: UserNotificationDto[];
  unreadCount: number;
}
