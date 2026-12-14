'use server'

import prisma from '@/lib/prisma'
import { requireAuth, requirePermission, hasPermission, canAccessProject } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'

async function getUserAccessibleProjectIds(uid: number): Promise<number[]> {
  const [memberProjects, taskProjects] = await Promise.all([
    prisma.project_list.findMany({
      where: {
        is_archived: false,
        OR: [
          { manager_id: uid },
          { members: { some: { user_id: uid } } },
        ],
      },
      select: { id: true },
    }),
    prisma.task_list.findMany({
      where: {
        OR: [
          { user_id: uid },
          { assignees: { some: { user_id: uid } } },
        ],
      },
      select: { project_id: true },
      distinct: ['project_id'],
    }),
  ]);

  const ids = new Set<number>();
  memberProjects.forEach((p) => ids.add(p.id));
  taskProjects.forEach((t) => {
    if (t.project_id) ids.add(t.project_id);
  });
  return Array.from(ids);
}

export async function getEvents() {
  try {
    const user = await requireAuth();
    requirePermission(user, "calendar.view");

    const uid = Number(user.id);
    const roleNameLower = (user.role?.name || '').toLowerCase();
    const isAdmin = Boolean(user.role_id === 1 || roleNameLower.includes('admin'));
    const isClient = roleNameLower.includes('client');
    const canViewHr = hasPermission(user, 'hr.view');

    const accessibleProjectIds = isAdmin ? [] : await getUserAccessibleProjectIds(uid);
    
    // Safely query all sources with Promise.allSettled
    const [eventsRes, projectsRes, tasksRes, meetingsRes, leavesRes] = await Promise.allSettled([
      // 1. Regular Events (scoped to accessible projects for non-admin/client)
      prisma.events.findMany({
        where: isAdmin
          ? undefined
          : accessibleProjectIds.length > 0
            ? { project_id: { in: accessibleProjectIds } }
            : { id: -1 },
        orderBy: { start_event: 'asc' }
      }),

      // 2. Projects (Timeline & Deadlines)
      prisma.project_list.findMany({
        where: isAdmin
          ? { is_archived: false }
          : accessibleProjectIds.length > 0
            ? { is_archived: false, id: { in: accessibleProjectIds } }
            : { id: -1 },
        select: {
          id: true,
          name: true,
          description: true,
          start_date: true,
          end_date: true,
          status: true
        }
      }),

      // 3. Task Deadlines
      prisma.task_list.findMany({
        where: isAdmin
          ? { end_date: { not: null } }
          : isClient
            ? accessibleProjectIds.length > 0
              ? { end_date: { not: null }, project_id: { in: accessibleProjectIds } }
              : { id: -1 }
            : {
                end_date: { not: null },
                OR: [
                  { user_id: uid },
                  { created_by: uid },
                  { assignees: { some: { user_id: uid } } },
                  ...(accessibleProjectIds.length > 0 ? [{ project_id: { in: accessibleProjectIds } }] : []),
                ],
              },
        select: {
          id: true,
          task: true,
          description: true,
          start_date: true,
          end_date: true,
          status: true
        }
      }),

      // 4. Meetings (scoped to organizer, participant, or accessible project)
      prisma.meeting.findMany({
        where: isAdmin
          ? undefined
          : {
              OR: [
                { organizer_id: uid },
                { participants: { some: { user_id: uid } } },
                ...(accessibleProjectIds.length > 0 ? [{ project_id: { in: accessibleProjectIds } }] : []),
              ],
            },
        include: {
          organizer: { select: { name: true, firstname: true, lastname: true } }
        }
      }),

      // 5. HR Leaves (never visible to CLIENT; non-HR staff only see their own)
      isClient
        ? Promise.resolve([])
        : prisma.hrLeaveRequest.findMany({
            where: isAdmin || canViewHr ? undefined : { employee_id: uid },
            include: {
              employee: { select: { name: true, firstname: true, lastname: true } }
            }
          })
    ]);

    const events = eventsRes.status === 'fulfilled' ? eventsRes.value : [];
    const projects = projectsRes.status === 'fulfilled' ? projectsRes.value : [];
    const tasks = tasksRes.status === 'fulfilled' ? tasksRes.value : [];
    const meetings = meetingsRes.status === 'fulfilled' ? meetingsRes.value : [];
    const leaves = leavesRes.status === 'fulfilled' ? leavesRes.value : [];

    const unifiedEvents: any[] = [
      ...events.map(e => ({
        ...e,
        source: 'calendar'
      })),

      ...projects.map(p => {
        const start = new Date(p.start_date);
        start.setHours(9, 0, 0, 0);
        const end = new Date(p.end_date);
        end.setHours(18, 0, 0, 0);
        return {
          id: `project-${p.id}`,
          title: `📁 Project: ${p.name}`,
          start_event: start,
          end_event: end,
          color: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30',
          description: p.description ? p.description.replace(/<[^>]*>?/gm, '').slice(0, 200) : '',
          source: 'project',
          original_id: p.id
        };
      }),

      ...tasks.map(t => {
        const d = new Date(t.end_date!);
        d.setHours(17, 0, 0, 0);
        return {
          id: `task-${t.id}`,
          title: `✓ Task: ${t.task}`,
          start_event: d,
          end_event: d,
          color: 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30',
          description: t.description || '',
          source: 'task',
          original_id: t.id
        };
      }),

      ...meetings.map(m => {
        const start = new Date(m.date);
        if (m.start_time) {
          const t = new Date(m.start_time);
          start.setHours(t.getHours(), t.getMinutes(), 0, 0);
        } else {
          start.setHours(10, 0, 0, 0);
        }
        const end = new Date(start.getTime() + (m.duration || 60) * 60000);
        const organizerName = m.organizer?.name || `${m.organizer?.firstname || ''} ${m.organizer?.lastname || ''}`.trim() || 'Team';
        return {
          id: `meeting-${m.id}`,
          title: `📹 Meeting: ${m.title}`,
          start_event: start,
          end_event: end,
          color: 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30',
          description: `Organizer: ${organizerName}${m.description ? ` - ${m.description}` : ''}`,
          source: 'meeting',
          original_id: m.id
        };
      }),

      ...leaves.map((l: any) => {
        const start = new Date(l.start_date);
        start.setHours(9, 0, 0, 0);
        const end = new Date(l.end_date);
        end.setHours(17, 0, 0, 0);
        const empName = l.employee?.name || `${l.employee?.firstname || ''} ${l.employee?.lastname || ''}`.trim() || 'Employee';
        return {
          id: `leave-${l.id}`,
          title: `🏖️ Leave: ${empName} (${l.type})`,
          start_event: start,
          end_event: end,
          color: 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30',
          description: l.reason || '',
          source: 'leave',
          original_id: l.id
        };
      })
    ];

    // Sort all events by start_event
    unifiedEvents.sort((a, b) => new Date(a.start_event).getTime() - new Date(b.start_event).getTime());

    return { success: true, data: unifiedEvents };
  } catch (error) {
    console.error('Failed to fetch events:', error);
    return { success: false, error: 'Failed to fetch events' };
  }
}

export async function createEvent(data: {
  title: string
  start_event: string
  end_event: string
  color?: string
  description?: string
  project_id?: number
}) {
  try {
    const user = await requireAuth();
    requirePermission(user, "calendar.create");
    const uid = Number(user.id);
    const roleNameLower = (user.role?.name || '').toLowerCase();
    const isAdmin = Boolean(user.role_id === 1 || roleNameLower.includes('admin'));

    let resolvedProjectId = data.project_id ? Number(data.project_id) : null;
    if (!isAdmin) {
      const accessible = await getUserAccessibleProjectIds(uid);
      if (resolvedProjectId) {
        if (!accessible.includes(resolvedProjectId)) {
          throw new Error('Forbidden: You do not have access to this project calendar.');
        }
      } else if (accessible.length > 0) {
        resolvedProjectId = accessible[0];
      }
    }

    const newEvent = await prisma.events.create({
      data: {
        title: data.title,
        start_event: new Date(data.start_event),
        end_event: new Date(data.end_event),
        color: data.color || 'bg-primary',
        description: data.description,
        project_id: resolvedProjectId,
      }
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'create',
      description: `Created event: ${data.title}`
    })
    
    return { success: true, data: newEvent }
  } catch (error: any) {
    console.error('Failed to create event:', error)
    return { success: false, error: error?.message || 'Failed to create event' }
  }
}

export async function updateEvent(id: number, data: {
  title: string
  start_event: string
  end_event: string
  color?: string
  description?: string
}) {
  try {
    const user = await requireAuth();
    requirePermission(user, "calendar.update");
    const roleNameLower = (user.role?.name || '').toLowerCase();
    const isAdmin = Boolean(user.role_id === 1 || roleNameLower.includes('admin'));
    if (!isAdmin) {
      const existing = await prisma.events.findUnique({ where: { id }, select: { project_id: true } });
      if (!existing?.project_id || !(await canAccessProject(user, existing.project_id, 'editor'))) {
        throw new Error('Forbidden: You do not have permission to update this event.');
      }
    }
    const updatedEvent = await prisma.events.update({
      where: { id },
      data: {
        title: data.title,
        start_event: new Date(data.start_event),
        end_event: new Date(data.end_event),
        color: data.color || 'bg-primary',
        description: data.description,
      }
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'update',
      description: `Updated event: ${data.title}`
    })
    
    return { success: true, data: updatedEvent }
  } catch (error: any) {
    console.error('Failed to update event:', error)
    return { success: false, error: error?.message || 'Failed to update event' }
  }
}

export async function deleteEvent(id: number) {
  try {
    const user = await requireAuth();
    requirePermission(user, "calendar.delete");
    const roleNameLower = (user.role?.name || '').toLowerCase();
    const isAdmin = Boolean(user.role_id === 1 || roleNameLower.includes('admin'));
    if (!isAdmin) {
      const existing = await prisma.events.findUnique({ where: { id }, select: { project_id: true } });
      if (!existing?.project_id || !(await canAccessProject(user, existing.project_id, 'editor'))) {
        throw new Error('Forbidden: You do not have permission to delete this event.');
      }
    }
    await prisma.events.delete({
      where: { id }
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'delete',
      description: `Deleted event ID: ${id}`
    })
    
    return { success: true }
  } catch (error: any) {
    console.error('Failed to delete event:', error)
    return { success: false, error: error?.message || 'Failed to delete event' }
  }
}

export async function dummyFunctionToInvalidateCache() {
  return true
}
