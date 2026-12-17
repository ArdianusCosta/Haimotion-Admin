import { NextResponse } from 'next/server';
import { requireAuth, requirePermission } from '@/lib/auth/authorization';
import { syncAllUsersAndEmployees } from '@/lib/hr/sync-user-employee';

export async function POST() {
  try {
    const user = await requireAuth();
    requirePermission(user, 'users.update');
    const result = await syncAllUsersAndEmployees();
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to sync employees');
    const status = msg.includes('Unauthorized') ? 401 : msg.includes('Forbidden') ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
