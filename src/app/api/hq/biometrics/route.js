import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { centralPrisma } from '@/lib/prisma';
import { HQ_ROLES } from '@/lib/branch-roles';
import { isHqAccount, requireHqActor, sanitizeHqBiometricUser } from '@/lib/hq-server';
import { logActivity, AUDIT_ACTIONS, AUDIT_MODULES } from '@/lib/audit-logger';

const ASSIGNABLE_HQ_ROLES = new Set(['HQ_SUPER_ADMIN', 'SUPER_ADMIN']);

const HQ_SELECT = {
  user_id: true,
  full_name: true,
  email: true,
  role: true,
  status: true,
  branch_id: true,
  pin_code: true,
  fingerprint_enrolled: true,
  last_logged_in: true,
};

/** GET — list HQ accounts only (never branch users) with biometric security status */
export async function GET(request) {
  const scope = requireHqActor(request);
  if (scope.error) return scope.error;

  try {
    const users = await centralPrisma.users.findMany({
      where: {
        branch_id: null,
        role: { in: [...HQ_ROLES] },
      },
      select: HQ_SELECT,
      orderBy: [{ role: 'asc' }, { full_name: 'asc' }],
    });

    return NextResponse.json({
      users: users.map(sanitizeHqBiometricUser),
    });
  } catch (err) {
    console.error('GET /api/hq/biometrics', err);
    return NextResponse.json({ error: 'Failed to load HQ accounts' }, { status: 500 });
  }
}

/** POST — create a new Head Office (HQ) user */
export async function POST(request) {
  const scope = requireHqActor(request);
  if (scope.error) return scope.error;

  try {
    const { full_name, email, password, role, status } = (await request.json()) || {};

    if (!full_name?.trim()) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }
    if (!email?.trim()) {
      return NextResponse.json({ error: 'Email address is required' }, { status: 400 });
    }
    if (!password?.trim() || password.trim().length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    const emailNorm = email.trim().toLowerCase();
    const dup = await centralPrisma.users.findUnique({
      where: { email: emailNorm },
      select: { user_id: true },
    });
    if (dup) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }

    const dbRole = ASSIGNABLE_HQ_ROLES.has(role) ? role : 'HQ_SUPER_ADMIN';
    const hashedPassword = await bcrypt.hash(password.trim(), 10);

    const created = await centralPrisma.users.create({
      data: {
        full_name: full_name.trim(),
        email: emailNorm,
        password: hashedPassword,
        role: dbRole,
        branch_id: null,
        is_verified: true,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
      select: HQ_SELECT,
    });

    logActivity({
      request,
      branchId: null,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.USERS,
      entityId: created.user_id,
      description: `Created HQ account "${created.full_name}" (${created.email}) with role ${created.role}.`,
    }).catch(() => {});

    return NextResponse.json({ user: sanitizeHqBiometricUser(created) }, { status: 201 });
  } catch (err) {
    console.error('POST /api/hq/biometrics', err);
    return NextResponse.json({ error: 'Failed to create HQ account' }, { status: 500 });
  }
}

/** PATCH — update an existing Head Office (HQ) user */
export async function PATCH(request) {
  const scope = requireHqActor(request);
  if (scope.error) return scope.error;

  try {
    const { user_id, full_name, email, password, role, status } = (await request.json()) || {};
    const targetId = parseInt(user_id, 10);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      return NextResponse.json({ error: 'Valid user_id is required' }, { status: 400 });
    }

    const existing = await centralPrisma.users.findUnique({
      where: { user_id: targetId },
      select: HQ_SELECT,
    });
    if (!existing || !isHqAccount(existing)) {
      return NextResponse.json({ error: 'HQ account not found' }, { status: 404 });
    }

    const nextStatus =
      status !== undefined ? (status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') : existing.status;

    if (nextStatus === 'INACTIVE') {
      if (Number(scope.actor.user_id) === targetId) {
        return NextResponse.json({ error: 'You cannot deactivate your own active HQ account' }, { status: 400 });
      }
      const remainingActive = await centralPrisma.users.count({
        where: {
          branch_id: null,
          role: { in: [...HQ_ROLES] },
          status: 'ACTIVE',
          NOT: { user_id: targetId },
        },
      });
      if (remainingActive < 1) {
        return NextResponse.json({ error: 'At least one active HQ account is required' }, { status: 409 });
      }
    }

    const updateData = { status: nextStatus, branch_id: null };

    if (full_name !== undefined) {
      if (!full_name.trim()) {
        return NextResponse.json({ error: 'Full name cannot be empty' }, { status: 400 });
      }
      updateData.full_name = full_name.trim();
    }

    if (email !== undefined) {
      if (!email.trim()) {
        return NextResponse.json({ error: 'Email cannot be empty' }, { status: 400 });
      }
      const emailNorm = email.trim().toLowerCase();
      const dup = await centralPrisma.users.findFirst({
        where: { email: emailNorm, NOT: { user_id: targetId } },
        select: { user_id: true },
      });
      if (dup) {
        return NextResponse.json({ error: 'Email is already in use by another account' }, { status: 409 });
      }
      updateData.email = emailNorm;
    }

    if (role !== undefined) {
      if (!ASSIGNABLE_HQ_ROLES.has(role)) {
        return NextResponse.json({ error: 'Invalid HQ role' }, { status: 400 });
      }
      updateData.role = role;
    }

    if (password?.trim()) {
      if (password.trim().length < 6) {
        return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
      }
      updateData.password = await bcrypt.hash(password.trim(), 10);
    }

    const updated = await centralPrisma.users.update({
      where: { user_id: targetId },
      data: updateData,
      select: HQ_SELECT,
    });

    logActivity({
      request,
      branchId: null,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.USERS,
      entityId: updated.user_id,
      description: `Updated HQ account "${updated.full_name}" (${updated.email}).`,
    }).catch(() => {});

    return NextResponse.json({ user: sanitizeHqBiometricUser(updated) });
  } catch (err) {
    console.error('PATCH /api/hq/biometrics', err);
    return NextResponse.json({ error: 'Failed to update HQ account' }, { status: 500 });
  }
}

/** DELETE — remove a Head Office (HQ) user */
export async function DELETE(request) {
  const scope = requireHqActor(request);
  if (scope.error) return scope.error;

  try {
    const { searchParams } = new URL(request.url);
    const targetId = parseInt(searchParams.get('id') || '', 10);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      return NextResponse.json({ error: 'Valid user id is required' }, { status: 400 });
    }

    if (Number(scope.actor.user_id) === targetId) {
      return NextResponse.json({ error: 'You cannot delete your own active HQ account' }, { status: 400 });
    }

    const existing = await centralPrisma.users.findUnique({
      where: { user_id: targetId },
      select: {
        ...HQ_SELECT,
        _count: {
          select: { products: true, sales: true, purchases: true, expenses: true },
        },
      },
    });
    if (!existing || !isHqAccount(existing)) {
      return NextResponse.json({ error: 'HQ account not found' }, { status: 404 });
    }

    const remaining = await centralPrisma.users.count({
      where: {
        branch_id: null,
        role: { in: [...HQ_ROLES] },
        NOT: { user_id: targetId },
      },
    });
    if (remaining < 1) {
      return NextResponse.json({ error: 'Cannot delete the last HQ account' }, { status: 409 });
    }

    const related =
      (existing._count?.products || 0) +
      (existing._count?.sales || 0) +
      (existing._count?.purchases || 0) +
      (existing._count?.expenses || 0);
    if (related > 0) {
      return NextResponse.json(
        { error: 'This account has transaction history. Set status to Inactive instead of deleting.' },
        { status: 409 }
      );
    }

    await centralPrisma.users.delete({ where: { user_id: targetId } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/hq/biometrics', err);
    return NextResponse.json({ error: 'Failed to delete HQ account' }, { status: 500 });
  }
}
