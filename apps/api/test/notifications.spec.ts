import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('NotificationsService - Phase I Persistent Notifications', () => {
  let service: NotificationsService;
  let mockDb: any;

  const USER_A = '11111111-1111-1111-1111-111111111111';
  const NOTIF_1 = '22222222-2222-2222-2222-222222222222';
  const TENANT_A = '33333333-3333-3333-3333-333333333333';

  beforeEach(() => {
    mockDb = {
      query: jest.fn(),
    };
    service = new NotificationsService(mockDb);
  });

  it('lists user notifications with unread count and sanitizes invalid limit', async () => {
    mockDb.query
      .mockResolvedValueOnce({
        rows: [
          {
            id: NOTIF_1,
            tenant_id: TENANT_A,
            location_id: null,
            category: 'ORDER',
            title: 'New order ORD-101',
            body: 'Table T1 placed an order',
            action_url: '/staff/reception',
            is_read: false,
            read_at: null,
            created_at: new Date('2026-12-04T06:00:00Z'),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ count: '1' }] });

    const res = await service.listUserNotifications(USER_A, 'invalid-limit');

    expect(res.unreadCount).toBe(1);
    expect(res.notifications).toHaveLength(1);
    expect(res.notifications[0].title).toBe('New order ORD-101');
    expect(mockDb.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('LIMIT $2'),
      [USER_A, 30]
    );
  });

  it('rejects invalid UUID and enforces user ownership on markAsRead', async () => {
    await expect(service.markAsRead(USER_A, 'bad-uuid')).rejects.toThrow(
      BadRequestException
    );

    mockDb.query.mockResolvedValueOnce({ rows: [] });
    await expect(service.markAsRead(USER_A, NOTIF_1)).rejects.toThrow(
      NotFoundException
    );
  });

  it('marks all unread notifications as read for the authenticated user', async () => {
    mockDb.query.mockResolvedValueOnce({ rows: [{ id: NOTIF_1 }, { id: 'n2' }] });

    const res = await service.markAllAsRead(USER_A);
    expect(res.updatedCount).toBe(2);
  });

  it('fan-out notifies active tenant staff by roleCodes', async () => {
    mockDb.query
      .mockResolvedValueOnce({ rows: [{ user_id: USER_A }] })
      .mockResolvedValueOnce({ rows: [] });

    await service.notifyTenantUsers({
      tenantId: TENANT_A,
      roleCodes: ['OWNER', 'RECEPTIONIST'],
      category: 'BILLING',
      title: 'UPI reference submitted',
      body: 'Ref 123456',
      actionUrl: '/staff/billing',
    });

    expect(mockDb.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO user_notifications'),
      expect.arrayContaining([TENANT_A, 'BILLING', 'UPI reference submitted', [USER_A]])
    );
  });
});
