'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { requireAuth, requirePermission, canAccessTask, hasPermission } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'
import { notifyTaskAssigned, notifyTaskComment } from './notifications'

// Status Map
const TASK_STATUS_MAP: Record<number, string> = {
  1: 'To Do',
  0: 'Pending',
  6: 'Started',
  2: 'In Progress',
  3: 'In Review',
  4: 'Revisions',
  7: 'Hold',
  8: 'Overdue',
  5: 'Done'
}

function stripHtml(html: string | null) {
  if (!html) return ''
  let text = html;
  for (let i = 0; i < 3; i++) {
    const previous = text;
    text = text.replace(/&amp;/gi, '&')
               .replace(/&lt;/gi, '<')
               .replace(/&gt;/gi, '>')
               .replace(/&quot;/gi, '"')
               .replace(/&#0*39;/gi, "'")
               .replace(/&apos;/gi, "'")
               .replace(/&nbsp;/gi, ' ')
               .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
               .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    if (text === previous) break;
  }
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]*>?/gm, '');
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getTagColor(tag: string | null) {
  if (!tag) return 'bg-muted text-muted-foreground'
  const t = tag.toLowerCase()
  if (t.includes('design') || t.includes('ui')) return 'bg-chart-1/15 text-chart-1'
  if (t.includes('engineer') || t.includes('web')) return 'bg-chart-2/15 text-chart-2'
  if (t.includes('product') || t.includes('app')) return 'bg-chart-3/15 text-chart-3'
  if (t.includes('market') || t.includes('sale')) return 'bg-chart-4/15 text-chart-4'
  if (t.includes('bug') || t.includes('error')) return 'bg-destructive/15 text-destructive'
  return 'bg-primary/15 text-primary'
}

export async function getTasksData() {
  try {
    const user = await requireAuth();
    requirePermission(user, "tasks.view");
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
    const roleNameLower = (user.role?.name || '').toLowerCase();
    const isAdmin = Boolean(
      user.role_id === 1 ||
      roleNameLower.includes('admin') ||
      hasPermission(user, 'projects.delete')
    );

    // For non-admin users, include projects they manage, are members of, or have tasks in (matching getProjects)
    let accessibleProjectIds: number[] = [];
    if (!isAdmin) {
      const [accessibleProjects, userTaskProjects] = await Promise.all([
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
              { created_by: uid },
              { assignees: { some: { user_id: uid } } },
            ],
          },
          select: { project_id: true },
          distinct: ['project_id'],
        }),
      ]);
      const idSet = new Set<number>();
      accessibleProjects.forEach((p) => idSet.add(p.id));
      userTaskProjects.forEach((t) => {
        if (t.project_id) idSet.add(t.project_id);
      });
      accessibleProjectIds = Array.from(idSet);
    }

    const tasks = await prisma.task_list.findMany({
      where: isAdmin
        ? undefined
        : {
            OR: [
              { user_id: uid },
              { created_by: uid },
              { assignees: { some: { user_id: uid } } },
              ...(accessibleProjectIds.length > 0 ? [{ project_id: { in: accessibleProjectIds } }] : []),
            ],
          },
      orderBy: { date_created: 'desc' },
      include: { assignees: true }
    })

    const taskProjectIds = Array.from(new Set(tasks.map((t) => t.project_id)));

    const projects = await prisma.project_list.findMany({
      where: isAdmin
        ? { is_archived: false }
        : {
            is_archived: false,
            OR: [
              { manager_id: uid },
              { members: { some: { user_id: uid } } },
              ...(taskProjectIds.length > 0 ? [{ id: { in: taskProjectIds } }] : []),
            ],
          },
      orderBy: { date_created: 'desc' },
      include: { members: true }
    })

    const activeProjectIds = new Set(projects.map(p => p.id))
    const visibleTasks = tasks.filter(t => activeProjectIds.has(t.project_id))
    
    const users = await prisma.user.findMany({
      where: { status: { not: 'resign' } },
      select: { id: true, firstname: true, lastname: true, avatar: true }
    })
    
    // Group comments and attachments count for progress and details
    const commentsCount = await prisma.task_comments.groupBy({
      by: ['task_id'],
      _count: { id: true }
    })
    
    const attachmentsCount = await prisma.task_attachments.groupBy({
      by: ['task_id'],
      _count: { id: true }
    })

    const formattedUsers = users.map(u => ({
      id: u.id,
      name: `${u.firstname} ${u.lastname || ''}`.trim(),
      initials: `${u.firstname?.[0] || ''}${u.lastname?.[0] || ''}`.toUpperCase(),
      avatar: u.avatar
    }))

    // Calculate project progress and members
    const formattedProjects = projects.map(project => {
      const projectTasks = tasks.filter(t => t.project_id === project.id)
      const totalTasks = projectTasks.length
      const completedTasks = projectTasks.filter(t => t.status === 5).length
      const inProgressTasks = projectTasks.filter(t => t.status === 2 || t.status === 6).length
      const pendingTasks = projectTasks.filter(t => t.status === 0 || t.status === 1).length
      const progress = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100)
      
      const memberIds = project.members.map(m => m.user_id)
      if (project.manager_id && !memberIds.includes(project.manager_id)) {
        memberIds.push(project.manager_id)
      }
      const members = formattedUsers.filter(u => memberIds.includes(u.id))

      return {
        id: project.id,
        name: project.name,
        description: stripHtml(project.description),
        rawDescription: project.description,
        status: project.status,
        progress,
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        members,
        startDate: project.start_date ? project.start_date.toISOString() : null,
        endDate: project.end_date ? project.end_date.toISOString() : null,
      }
    })

    const formattedTasks = visibleTasks.map(task => {
      const assignedIds = Array.from(new Set([
        ...task.assignees.map(a => a.user_id),
        ...(task.user_id ? [task.user_id] : [])
      ]))
      const assignees = formattedUsers.filter(u => assignedIds.includes(u.id))
      const creator = task.created_by ? (formattedUsers.find(u => u.id === task.created_by) || null) : null
      const comments = commentsCount.find(c => c.task_id === task.id)?._count.id || 0
      const attachments = attachmentsCount.find(c => c.task_id === task.id)?._count.id || 0
      
      return {
        id: task.id.toString(),
        dbId: task.id,
        projectId: task.project_id,
        projectName: projects.find(p => p.id === task.project_id)?.name || 'Unknown Project',
        title: task.task,
        description: stripHtml(task.description),
        rawDescription: stripHtml(task.description),
        status: task.status ?? 1,
        statusName: TASK_STATUS_MAP[task.status ?? 1] || 'Unknown',
        tag: task.content_pillar || task.platform || 'General',
        tagColor: getTagColor(task.content_pillar || task.platform),
        createdBy: task.created_by ?? null,
        creator,
        referenceLinks: task.reference_links || '',
        assignees,
        comments,
        commentCount: comments,
        attachments,
        date: task.date_created.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        fullDate: task.date_created.toISOString(),
        startDate: task.start_date ? task.start_date.toISOString() : null,
        dueDate: task.end_date ? task.end_date.toISOString() : null,
      }
    })

    return { success: true, projects: formattedProjects, tasks: formattedTasks, users: formattedUsers, currentUserId: typeof user.id === 'string' ? parseInt(user.id) : user.id }
  } catch (error: any) {
    console.error('Error fetching tasks data:', error)
    return { success: false, error: error.message }
  }
}

export async function createTask(data: { title: string, description: string, status: number, assignees: number[], projectId: number, startDate?: string, dueDate?: string, referenceLinks?: string }) {
  try {
    const user = await requireAuth();
    requirePermission(user, "tasks.create");
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id)
    const uniqueAssignees = Array.from(new Set((data.assignees || []).map(a => Number(a)).filter(n => !isNaN(n) && n > 0)))
    const task = await prisma.task_list.create({
      data: {
        task: data.title,
        description: data.description || '',
        status: data.status,
        project_id: Number(data.projectId),
        created_by: uid,
        user_id: uniqueAssignees[0] ?? uid,
        reference_links: data.referenceLinks?.trim() || null,
        start_date: data.startDate ? new Date(data.startDate) : null,
        end_date: data.dueDate ? new Date(data.dueDate) : null,
        assignees: {
          create: uniqueAssignees.map(assigneeId => ({ user_id: assigneeId }))
        }
      }
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'create',
      description: `Created task: ${data.title}`
    })

    const notifyTargets = uniqueAssignees.filter(id => id !== uid)
    if (notifyTargets.length > 0) {
      const assignerName = `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.email || 'Team'
      notifyTaskAssigned({
        assigneeIds: notifyTargets,
        taskTitle: data.title,
        assignerName,
        taskId: task.id,
        projectId: Number(data.projectId),
      }).catch(err => console.warn('Task create notification error:', err))
    }

    revalidatePath('/kanban')
    revalidatePath('/tasks')
    revalidatePath('/my-tasks')
    return { success: true, isUpdate: false, data: task }
  } catch (error: any) {
    console.error('Error creating task:', error)
    return { success: false, error: error.message }
  }
}

export async function updateTask(id: number, data: { title: string, description: string, status: number, assignees: number[], projectId: number, startDate?: string, dueDate?: string, referenceLinks?: string }) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessTask(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    const uniqueAssignees = Array.from(new Set((data.assignees || []).map(a => Number(a)).filter(n => !isNaN(n) && n > 0)))
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id)
    const previousAssignees = await prisma.taskAssignee.findMany({
      where: { task_id: id },
      select: { user_id: true }
    })
    const prevIds = new Set(previousAssignees.map(a => Number(a.user_id)))
    
    const task = await prisma.$transaction(async (tx) => {
      await tx.taskAssignee.deleteMany({ where: { task_id: id } });
      
      return tx.task_list.update({
        where: { id },
        data: {
          task: data.title,
          description: data.description || '',
          status: data.status,
          project_id: Number(data.projectId),
          user_id: uniqueAssignees[0] ?? null,
          ...(data.referenceLinks !== undefined ? { reference_links: data.referenceLinks?.trim() || null } : {}),
          start_date: data.startDate ? new Date(data.startDate) : null,
          end_date: data.dueDate ? new Date(data.dueDate) : null,
          date_updated: new Date(),
          assignees: {
            create: uniqueAssignees.map(assigneeId => ({ user_id: assigneeId }))
          }
        }
      });
    });
    
    await logActivity({
      userId: user.id,
      activityType: 'update',
      description: `Updated task: ${data.title}`
    })

    const newlyAssigned = uniqueAssignees.filter(assigneeId => !prevIds.has(assigneeId) && assigneeId !== uid)
    if (newlyAssigned.length > 0) {
      const assignerName = `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.email || 'Team'
      notifyTaskAssigned({
        assigneeIds: newlyAssigned,
        taskTitle: data.title,
        assignerName,
        taskId: id,
        projectId: Number(data.projectId),
      }).catch(err => console.warn('Task update notification error:', err))
    }
    
    revalidatePath('/kanban')
    revalidatePath('/tasks')
    revalidatePath('/my-tasks')
    return { success: true, isUpdate: true, data: task }
  } catch (error: any) {
    console.error('Error updating task:', error)
    return { success: false, error: error.message }
  }
}

export async function deleteTask(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessTask(user, id, 'manager');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };

    const taskInfo = await prisma.task_list.findUnique({
      where: { id },
      select: { id: true, task: true, project_id: true }
    })

    await prisma.$transaction(async (tx) => {
      await tx.taskAssignee.deleteMany({ where: { task_id: id } })
      await tx.taskChecklist.deleteMany({ where: { task_id: id } })
      await tx.taskDependency.deleteMany({ where: { OR: [{ task_id: id }, { depends_on_id: id }] } })
      await tx.meeting.updateMany({ where: { task_id: id }, data: { task_id: null } })
      await tx.task_comments.deleteMany({ where: { task_id: id } })
      await tx.task_attachments.deleteMany({ where: { task_id: id } })
      await tx.user_productivity.deleteMany({ where: { task_id: id } })
      await tx.task_list.delete({ where: { id } })
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'delete',
      description: taskInfo?.task ? `Deleted task: ${taskInfo.task}` : `Deleted task ID: ${id}`,
      projectId: taskInfo?.project_id ?? null,
    })

    revalidatePath('/kanban')
    revalidatePath('/tasks')
    revalidatePath('/my-tasks')
    return { success: true }
  } catch (error: any) {
    console.error('Error deleting task:', error)
    return { success: false, error: error.message }
  }
}

export async function getTaskComments(taskId: number) {
  try {
    const user = await requireAuth();
    // Assuming canAccessTask checks if user can view this task
    const hasAccess = await canAccessTask(user, taskId, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };

    const comments = await prisma.task_comments.findMany({
      where: { task_id: taskId },
      orderBy: { created_at: 'asc' }
    });
    
    return { success: true, comments };
  } catch (error: any) {
    console.error('Error fetching task comments:', error);
    return { success: false, error: error.message };
  }
}

export async function createTaskComment(taskId: number, commentText: string, parentId?: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessTask(user, taskId, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };

    if (!commentText.trim()) {
      return { success: false, error: 'Comment cannot be empty' };
    }

    const commenterId = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id)
    const newComment = await prisma.task_comments.create({
      data: {
        task_id: taskId,
        user_id: commenterId,
        comment: commentText.trim(),
        parent_id: parentId || null
      }
    });

    // Notify task assignees & creator (excluding commenter)
    const taskInfo = await prisma.task_list.findUnique({
      where: { id: taskId },
      include: { assignees: { select: { user_id: true } } }
    })
    if (taskInfo) {
      const targetIds = Array.from(new Set([
        ...taskInfo.assignees.map(a => Number(a.user_id)),
        ...(taskInfo.user_id ? [Number(taskInfo.user_id)] : []),
        ...(taskInfo.created_by ? [Number(taskInfo.created_by)] : []),
      ])).filter(id => id > 0 && id !== commenterId)

      if (targetIds.length > 0) {
        const commenterName = `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.email || 'Team'
        notifyTaskComment({
          userIds: targetIds,
          commenterName,
          taskTitle: taskInfo.task,
          commentPreview: commentText.trim(),
          taskId,
        }).catch(err => console.warn('Task comment notification error:', err))
      }
    }
    
    return { success: true, comment: newComment };
  } catch (error: any) {
    console.error('Error creating task comment:', error);
    return { success: false, error: error.message };
  }
}
export async function getTaskForEdit(taskId: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessTask(user, taskId, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };

    const task = await prisma.task_list.findUnique({
      where: { id: taskId },
      include: { assignees: true }
    });

    if (!task) return { success: false, error: 'Task not found' };

    return {
      success: true,
      task: {
        id: task.id,
        title: task.task,
        description: stripHtml(task.description),
        status: task.status ?? 1,
        projectId: task.project_id,
        assignees: Array.from(new Set([
          ...task.assignees.map(a => Number(a.user_id)),
          ...(task.user_id ? [Number(task.user_id)] : [])
        ])),
        startDate: task.start_date ? task.start_date.toISOString().split('T')[0] : '',
        dueDate: task.end_date ? task.end_date.toISOString().split('T')[0] : '',
        referenceLinks: task.reference_links || ''
      }
    };
  } catch (error: any) {
    console.error('Error fetching task for edit:', error);
    return { success: false, error: error.message };
  }
}

// TASK DEPENDENCIES (Phase 3)
export async function getTaskDependencies(taskId: number) {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessTask(user, taskId, 'viewer')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    const dependencies = await prisma.taskDependency.findMany({
      where: { task_id: taskId },
      include: {
        depends_on_task: {
          select: { id: true, task: true, status: true, end_date: true }
        }
      }
    })
    return { success: true, data: dependencies }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function addTaskDependency(taskId: number, dependsOnId: number, type: string = 'BLOCKS') {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessTask(user, taskId, 'editor')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    if (taskId === dependsOnId) return { success: false, error: 'Task cannot depend on itself' }

    const existing = await prisma.taskDependency.findFirst({
      where: { task_id: taskId, depends_on_id: dependsOnId }
    })
    
    if (existing) return { success: false, error: 'Dependency already exists' }

    const dependency = await prisma.taskDependency.create({
      data: {
        task_id: taskId,
        depends_on_id: dependsOnId,
      }
    })

    await logActivity({
      userId: user.id,
      activityType: 'create',
      description: `Task #${taskId} now depends on #${dependsOnId}`,
      taskId,
    })
    return { success: true, data: dependency }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function removeTaskDependency(id: number, taskId: number) {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessTask(user, taskId, 'editor')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    await prisma.taskDependency.delete({ where: { id } })
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
