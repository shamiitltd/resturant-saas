import { Injectable, BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type { RegisterOwnerRequestDto, AuthMeResponseDto, ActiveMembershipDto, UserProfileDto } from '@restaurant-saas/contracts';

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Resolve user profile, memberships, roles, permissions and locations
   */
  async getMe(userId: string): Promise<AuthMeResponseDto> {
    const userRes = await this.db.query<UserProfileDto>(
      `SELECT id, email, full_name as "fullName", phone, avatar_url as "avatarUrl"
       FROM profiles WHERE id = $1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      // User is authenticated in Supabase but has not created a restaurant/profile yet
      return {
        user: {
          id: userId,
          email: '',
          fullName: 'New User',
        },
        isPlatformAdmin: false,
        memberships: [],
      };
    }
    const user = userRes.rows[0];

    // Fetch active memberships
    const membershipsRes = await this.db.query<{
      membership_id: string;
      tenant_id: string;
      tenant_slug: string;
      tenant_name: string;
      membership_status: string;
    }>(
      `SELECT tm.id as membership_id, t.id as tenant_id, t.slug as tenant_slug, t.name as tenant_name, tm.status as membership_status
       FROM tenant_memberships tm
       JOIN tenants t ON t.id = tm.tenant_id
       WHERE tm.user_id = $1 AND tm.status = 'ACTIVE' AND t.status = 'ACTIVE'`,
      [userId]
    );

    const activeMemberships: ActiveMembershipDto[] = [];
    let isPlatformAdmin = false;

    for (const mem of membershipsRes.rows) {
      // Roles
      const rolesRes = await this.db.query<{
        id: string;
        code: string;
        name: string;
      }>(
        `SELECT r.id, r.code, r.name
         FROM membership_roles mr
         JOIN roles r ON r.id = mr.role_id
         WHERE mr.membership_id = $1`,
        [mem.membership_id]
      );

      if (rolesRes.rows.some((r) => r.code === 'PLATFORM_ADMIN')) {
        isPlatformAdmin = true;
      }

      // Permissions
      const permissionsRes = await this.db.query<{ code: string }>(
        `SELECT DISTINCT p.code
         FROM membership_roles mr
         JOIN role_permissions rp ON rp.role_id = mr.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE mr.membership_id = $1`,
        [mem.membership_id]
      );

      // Locations
      const locationsRes = await this.db.query<{
        id: string;
        code: string;
        name: string;
        is_primary: boolean;
      }>(
        `SELECT l.id, l.code, l.name, lm.is_primary
         FROM location_memberships lm
         JOIN locations l ON l.id = lm.location_id
         WHERE lm.membership_id = $1 AND l.status = 'ACTIVE'`,
        [mem.membership_id]
      );

      activeMemberships.push({
        membershipId: mem.membership_id,
        tenantId: mem.tenant_id,
        tenantSlug: mem.tenant_slug,
        tenantName: mem.tenant_name,
        status: mem.membership_status,
        roles: rolesRes.rows,
        permissions: permissionsRes.rows.map((p) => p.code),
        locations: locationsRes.rows.map((l) => ({
          id: l.id,
          code: l.code,
          name: l.name,
          isPrimary: l.is_primary,
        })),
      });
    }

    return {
      user,
      isPlatformAdmin,
      memberships: activeMemberships,
      activeTenantId: activeMemberships[0]?.tenantId,
      activeLocationId: activeMemberships[0]?.locations[0]?.id,
    };
  }

  /**
   * Atomic Owner & Tenant Provisioning
   */
  async registerOwner(userId: string, dto: RegisterOwnerRequestDto): Promise<AuthMeResponseDto> {
    const slug = dto.restaurantSlug.trim().toLowerCase();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
      throw new BadRequestException('Restaurant slug must contain only lowercase alphanumeric characters and hyphens');
    }

    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (dto.planId && !UUID_REGEX.test(dto.planId)) {
      throw new BadRequestException('Invalid subscription plan ID format.');
    }

    await this.db.transaction(async (client) => {
      // 1. Check slug uniqueness
      const slugCheck = await client.query('SELECT id FROM tenants WHERE LOWER(slug) = $1', [slug]);
      if (slugCheck?.rows?.length > 0) {
        throw new ConflictException(`Restaurant URL slug '${slug}' is already in use`);
      }

      // 2. Insert or update profile
      await client.query(
        `INSERT INTO profiles (id, email, full_name, phone)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone`,
        [userId, dto.email.toLowerCase().trim(), dto.fullName, dto.phone || null]
      );

      // 3. Insert Tenant
      const tenantRes = await client.query<{ id: string }>(
        `INSERT INTO tenants (slug, name, status)
         VALUES ($1, $2, 'ACTIVE')
         RETURNING id`,
        [slug, dto.restaurantName.trim()]
      );
      const tenantId = tenantRes.rows[0].id;

      // 4. Insert Primary Location
      const locationRes = await client.query<{ id: string }>(
        `INSERT INTO locations (tenant_id, code, name, timezone, service_mode, status)
         VALUES ($1, 'main-outlet', $2, $3, 'TABLE_SERVICE', 'ACTIVE')
         RETURNING id`,
        [tenantId, dto.primaryOutletName.trim() || `${dto.restaurantName} (Main)`, dto.timezone || 'UTC']
      );
      const locationId = locationRes.rows[0].id;

      // 5. Insert Tenant Membership
      const membershipRes = await client.query<{ id: string }>(
        `INSERT INTO tenant_memberships (tenant_id, user_id, status)
         VALUES ($1, $2, 'ACTIVE')
         RETURNING id`,
        [tenantId, userId]
      );
      const membershipId = membershipRes.rows[0].id;

      // 6. Find system OWNER role (self-healing fallback if baseline unseeded)
      let ownerRoleRes = await client.query<{ id: string }>(
        `SELECT id FROM roles WHERE code = 'OWNER' AND is_system_role = true LIMIT 1`
      );
      if (ownerRoleRes.rows.length === 0) {
        await client.query(`
          INSERT INTO roles (id, tenant_id, code, name, description, is_system_role)
          VALUES 
            ('11111111-1111-1111-1111-111111111102', NULL, 'OWNER', 'Restaurant Owner', 'Full control over restaurant tenant and operations', true)
          ON CONFLICT (id) DO NOTHING;
        `);
        ownerRoleRes = await client.query<{ id: string }>(
          `SELECT id FROM roles WHERE code = 'OWNER' AND is_system_role = true LIMIT 1`
        );
      }
      if (ownerRoleRes.rows.length === 0) {
        throw new Error('System OWNER role not initialized');
      }
      const ownerRoleId = ownerRoleRes.rows[0].id;

      // 7. Assign OWNER role
      await client.query(
        `INSERT INTO membership_roles (membership_id, role_id)
         VALUES ($1, $2)`,
        [membershipId, ownerRoleId]
      );

      // 8. Assign Location Membership
      await client.query(
        `INSERT INTO location_memberships (membership_id, location_id, is_primary)
         VALUES ($1, $2, true)`,
        [membershipId, locationId]
      );

      // 9. Assign Subscription Plan (selected during registration, or default to FREE)
      const requestedCycle = dto.billingCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
      let planRes;
      if (dto.planId) {
        planRes = await client.query<{
          id: string;
          code: string;
          name: string;
          price_monthly_minor: number;
          price_yearly_minor: number;
        }>(
          `SELECT id, code, name, price_monthly_minor, price_yearly_minor FROM subscription_plans WHERE id = $1 AND is_active = true LIMIT 1`,
          [dto.planId]
        );
      } else if (dto.planCode) {
        planRes = await client.query<{
          id: string;
          code: string;
          name: string;
          price_monthly_minor: number;
          price_yearly_minor: number;
        }>(
          `SELECT id, code, name, price_monthly_minor, price_yearly_minor FROM subscription_plans WHERE UPPER(code) = UPPER($1) AND is_active = true LIMIT 1`,
          [dto.planCode.trim()]
        );
      } else {
        planRes = await client.query<{
          id: string;
          code: string;
          name: string;
          price_monthly_minor: number;
          price_yearly_minor: number;
        }>(
          `SELECT id, code, name, price_monthly_minor, price_yearly_minor FROM subscription_plans WHERE code = 'FREE' AND is_active = true LIMIT 1`
        );
      }

      if ((dto.planId || dto.planCode) && planRes.rows.length === 0) {
        throw new BadRequestException('Selected subscription plan is invalid or inactive.');
      }

      let assignedPlanCode = 'FREE';
      let assignedPlanName = 'Free';
      if (planRes.rows.length > 0) {
        const chosenPlan = planRes.rows[0];
        assignedPlanCode = chosenPlan.code;
        assignedPlanName = chosenPlan.name;
        const effectivePrice =
          requestedCycle === 'YEARLY'
            ? Number(chosenPlan.price_yearly_minor)
            : Number(chosenPlan.price_monthly_minor);
        const isPaid = effectivePrice > 0;
        const subStatus = isPaid ? 'TRIAL' : 'ACTIVE';
        const trialEnd = isPaid
          ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
          : null;

        await client.query(
          `INSERT INTO tenant_subscriptions (
             tenant_id, plan_id, status, billing_cycle, current_period_start, current_period_end, trial_ends_at
           ) VALUES ($1, $2, $3, $4, now(), $5, $5)
           ON CONFLICT (tenant_id) DO NOTHING`,
          [tenantId, chosenPlan.id, subStatus, requestedCycle, trialEnd]
        );
      }

      // 10. Record Audit Log
      await client.query(
        `INSERT INTO audit_logs (tenant_id, location_id, actor_id, actor_type, action, resource_type, resource_id, details)
         VALUES ($1, $2, $3, 'TENANT_USER', 'TENANT_REGISTERED', 'tenant', $4, $5)`,
        [
          tenantId,
          locationId,
          userId,
          tenantId,
          JSON.stringify({
            slug,
            restaurantName: dto.restaurantName,
            planCode: assignedPlanCode,
            billingCycle: requestedCycle,
          }),
        ]
      );

      // 11. Welcome Notification for the Owner
      await client.query(
        `INSERT INTO user_notifications (tenant_id, location_id, user_id, category, title, body, action_url)
         VALUES ($1, $2, $3, 'SUBSCRIPTION', $4, $5, '/owner/dashboard')`,
        [
          tenantId,
          locationId,
          userId,
          `Welcome to The Bistro OS (${assignedPlanName} plan)`,
          `Your restaurant "${dto.restaurantName.trim()}" is active on the ${assignedPlanName} plan. Configure your menu and table QR codes to start taking orders.`,
        ]
      );
    });

    return this.getMe(userId);
  }

  /**
   * Public active subscription plans for registration onboarding
   */
  async listPublicPlans() {
    const res = await this.db.query(
      `SELECT id, code, name, description, price_monthly_minor, price_yearly_minor,
              currency, max_outlets, max_staff_users, max_menu_items, entitlements, sort_order
       FROM subscription_plans
       WHERE is_active = true
       ORDER BY sort_order ASC, price_monthly_minor ASC`
    );

    return res.rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description ?? null,
      priceMonthlyMinor: Number(r.price_monthly_minor),
      priceYearlyMinor: Number(r.price_yearly_minor),
      currency: r.currency || 'INR',
      maxOutlets: r.max_outlets !== null ? Number(r.max_outlets) : null,
      maxStaffUsers: r.max_staff_users !== null ? Number(r.max_staff_users) : null,
      maxMenuItems: r.max_menu_items !== null ? Number(r.max_menu_items) : null,
      entitlements: r.entitlements || {},
      isActive: true,
      sortOrder: Number(r.sort_order ?? 0),
      subscriberCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
  }

  /**
   * Select active outlet context
   */
  async selectOutlet(userId: string, membershipId: string, locationId: string) {
    const valid = await this.db.query(
      `SELECT lm.id
       FROM location_memberships lm
       JOIN tenant_memberships tm ON tm.id = lm.membership_id
       WHERE tm.id = $1 AND tm.user_id = $2 AND lm.location_id = $3 AND tm.status = 'ACTIVE'`,
      [membershipId, userId, locationId]
    );

    if (valid.rows.length === 0) {
      throw new UnauthorizedException('You do not have access to this location/outlet');
    }

    return {
      success: true,
      membershipId,
      locationId,
    };
  }

  /**
   * Development helper: Auto-confirm email in Supabase Auth
   */
  async devConfirmEmail(email: string) {
    if (!email) throw new BadRequestException('Email is required');
    const cleanEmail = email.trim().toLowerCase();

    const result = await this.db.query(
      `UPDATE auth.users
       SET email_confirmed_at = COALESCE(email_confirmed_at, NOW())
       WHERE LOWER(email) = $1
       RETURNING id, email`,
      [cleanEmail]
    );

    if (result.rows.length === 0) {
      throw new NotFoundException(`No registered user found for email ${cleanEmail}`);
    }

    return {
      success: true,
      message: `Email ${cleanEmail} has been successfully verified!`,
    };
  }

  /**
   * Development helper: Create and auto-confirm a Supabase user via Admin API
   * when Supabase client signUp fails due to SMTP / confirmation email rate limits.
   */
  async devSignupUser(
    email: string,
    password: string,
    fullName?: string,
    phone?: string
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new BadRequestException('Dev signup fallback is disabled in production');
    }
    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }
    const cleanEmail = email.trim().toLowerCase();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      throw new BadRequestException('Supabase admin credentials missing from environment');
    }

    const res = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName?.trim() || undefined,
          phone: phone?.trim() || undefined,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new BadRequestException(
        data.msg || data.message || data.error_description || 'Failed to create user via admin API'
      );
    }

    return {
      created: true,
      userId: data.id,
      email: cleanEmail,
    };
  }

  /**
   * Development helper: Generate a password recovery action link via Supabase Admin
   */
  async devGenerateRecoveryLink(email: string, redirectTo?: string) {
    if (!email) throw new BadRequestException('Email is required');
    const cleanEmail = email.trim().toLowerCase();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      throw new BadRequestException('Supabase admin credentials missing from environment');
    }

    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'recovery',
          email: cleanEmail,
          redirect_to: redirectTo || 'http://localhost:3000/reset-password',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new BadRequestException(
          data.msg || data.message || 'Failed to generate password recovery link'
        );
      }

      return {
        success: true,
        actionLink: data.action_link,
        emailOtp: data.email_otp,
      };
    } catch (err: any) {
      throw new BadRequestException(err.message || 'Error generating recovery link');
    }
  }

  /**
   * Development helper: Directly reset a user password via Supabase Admin
   */
  async devResetPassword(email: string, password: string) {
    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }
    const cleanEmail = email.trim().toLowerCase();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      throw new BadRequestException('Supabase credentials missing from environment');
    }

    const userResult = await this.db.query(
      `SELECT id, email FROM auth.users WHERE LOWER(email) = $1`,
      [cleanEmail]
    );

    if (userResult.rows.length === 0) {
      throw new NotFoundException(`No account found with email ${cleanEmail}`);
    }

    const userId = userResult.rows[0].id;

    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
        method: 'PUT',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new BadRequestException(
          data.msg || data.message || 'Failed to update user password'
        );
      }

      return {
        success: true,
        message: `Password for ${cleanEmail} has been successfully reset!`,
      };
    } catch (err: any) {
      throw new BadRequestException(err.message || 'Error updating password via admin');
    }
  }
}
