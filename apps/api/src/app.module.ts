import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { TenantModule } from './modules/tenant/tenant.module.js';
import { CustomerModule } from './modules/customer/customer.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { MenuModule } from './modules/menu/menu.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { StaffManagementModule } from './modules/staff-management/staff-management.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { TablesModule } from './modules/tables/tables.module.js';
import { OffersModule } from './modules/offers/offers.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ReservationsModule } from './modules/reservations/reservations.module.js';
import { ExternalOrdersModule } from './modules/external-orders/external-orders.module.js';
import { ContentBuilderModule } from './modules/content-builder/content-builder.module.js';
import { TenantContextMiddleware } from './modules/tenant/tenant-context.middleware.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    TenantModule,
    CustomerModule,
    StaffModule,
    MenuModule,
    AnalyticsModule,
    StaffManagementModule,
    BillingModule,
    TablesModule,
    OffersModule,
    PlatformModule,
    NotificationsModule,
    ReservationsModule,
    ExternalOrdersModule,
    ContentBuilderModule,
  ],
  controllers: [],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(TenantContextMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
