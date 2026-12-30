'use server'

import prisma from '@/lib/prisma'
import { requireAuth, requirePermission, hasPermission, canAccessProject } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'

export async function getProjects() {
  try {
    const user = await requireAuth();
    requirePermission(user, "projects.view");
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
    const roleNameLower = (user.role?.name || '').toLowerCase();
    const isAdmin = Boolean(
      user.role_id === 1 ||
      roleNameLower.includes('admin') ||
      hasPermission(user, 'projects.delete')
    );

    let projectWhere: any = undefined;
    if (!isAdmin) {
      const assignedTaskProjects = await prisma.task_list.findMany({
        where: {
          OR: [
            { user_id: uid },
            { assignees: { some: { user_id: uid } } },
          ],
        },
        select: { project_id: true },
        distinct: ['project_id'],
      });
      const assignedProjectIds = assignedTaskProjects.map((t) => t.project_id);

      projectWhere = {
        OR: [
          { manager_id: uid },
          { members: { some: { user_id: uid } } },
          ...(assignedProjectIds.length > 0 ? [{ id: { in: assignedProjectIds } }] : []),
        ],
      };
    }

    const projects = await prisma.project_list.findMany({
      where: projectWhere,
      orderBy: { date_created: 'desc' },
      include: {
        members: {
          include: { user: true }
        }
      }
    })
    
    // Fetch all users to map manager (members are already included)
    const users = await prisma.user.findMany({
      where: { status: { not: 'resign' } },
      select: {
        id: true,
        firstname: true,
        lastname: true,
        avatar: true,
        email: true,
        status: true
      }
    })
    
    // Fetch all tasks to calculate progress
    const allTasks = await prisma.task_list.findMany({
      select: {
        id: true,
        project_id: true,
        status: true,
      }
    })
    
    const usersMap = new Map(users.map(u => [u.id, u]))
    
    const formattedProjects = projects.map(project => {
      const manager = usersMap.get(project.manager_id) || null
      
      const members = project.members.map(m => m.user)
      
      const projectTasks = allTasks.filter(t => t.project_id === project.id)
      const totalTasks = projectTasks.length
      const completedTasks = projectTasks.filter(t => t.status === 5).length
      const inProgressTasks = projectTasks.filter(t => t.status === 2 || t.status === 6).length
      const pendingTasks = projectTasks.filter(t => t.status === 0 || t.status === 1).length
      
      const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0
      
      let deliveryConfidence = 'On Track'
      if (pendingTasks > 0 && progress < 30) deliveryConfidence = 'At Risk'
      if (pendingTasks > 0 && projectTasks.some(t => t.status === 0)) deliveryConfidence = 'Blocked'
      
      
      return {
        ...project,
        manager,
        members,
        tasks: projectTasks,
        stats: {
          totalTasks,
          completedTasks,
          inProgressTasks,
          pendingTasks,
          progress,
          deliveryConfidence
        }
      }
    })
    
    const serialized = formattedProjects.map(p => ({
      ...p,
      start_date: p.start_date?.toISOString?.() ?? p.start_date,
      end_date: p.end_date?.toISOString?.() ?? p.end_date,
      date_created: p.date_created?.toISOString?.() ?? p.date_created,
    }))

    return { success: true, data: serialized, users: users }
  } catch (error) {
    console.error('Error fetching projects:', error)
    return { success: false, error: 'Failed to fetch projects' }
  }
}

export async function getProjectById(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    const project = await prisma.project_list.findUnique({
      where: { id },
      include: {
        members: {
          include: { user: true }
        }
      }
    })
    
    if (!project) return { success: false, error: 'Project not found' }
    
    const users = await prisma.user.findMany({
      where: { status: { not: 'resign' } },
      select: {
        id: true,
        firstname: true,
        lastname: true,
        avatar: true,
        email: true,
        status: true
      }
    })
    
    const tasks = await prisma.task_list.findMany({
      where: { project_id: id },
      orderBy: { date_created: 'desc' },
      include: {
        assignees: {
          select: { user_id: true }
        }
      }
    })
    
    const usersMap = new Map(users.map(u => [u.id, u]))
    const manager = usersMap.get(project.manager_id) || null
    
    const members = project.members.map(m => m.user)
    
    const totalTasks = tasks.length
    const completedTasks = tasks.filter(t => t.status === 5).length
    const inProgressTasks = tasks.filter(t => t.status === 2 || t.status === 6).length
    const pendingTasks = tasks.filter(t => t.status === 0 || t.status === 1).length
    
    const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0
    
    let deliveryConfidence = 'On Track'
    if (pendingTasks > 0 && progress < 30) deliveryConfidence = 'At Risk'
    if (pendingTasks > 0 && tasks.some(t => t.status === 0)) deliveryConfidence = 'Blocked'

    // Pre-compute per-member KPI (assigned + done counts) server-side
    const memberKpi = members.map(m => {
      const assignedTasks = tasks.filter(t =>
        t.assignees.some(a => a.user_id === m.id)
      )
      const doneTasks = assignedTasks.filter(t => t.status === 5)
      return {
        userId: m.id,
        name: `${m.firstname} ${m.lastname || ''}`.trim(),
        avatar: (m.firstname ?? '?').charAt(0).toUpperCase(),
        avatarUrl: m.avatar,
        assigned: assignedTasks.length,
        done: doneTasks.length,
      }
    })
    
    const formattedProject = {
      ...project,
      manager,
      members,
      tasks,
      memberKpi,
      stats: {
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        progress,
        deliveryConfidence
      }
    }
    
    const serializedProject = {
      ...formattedProject,
      start_date: formattedProject.start_date?.toISOString?.() ?? formattedProject.start_date,
      end_date: formattedProject.end_date?.toISOString?.() ?? formattedProject.end_date,
      date_created: formattedProject.date_created?.toISOString?.() ?? formattedProject.date_created,
      tasks: formattedProject.tasks.map((t: any) => ({
        ...t,
        start_date: t.start_date?.toISOString?.() ?? t.start_date,
        end_date: t.end_date?.toISOString?.() ?? t.end_date,
        date_created: t.date_created?.toISOString?.() ?? t.date_created,
        date_updated: t.date_updated?.toISOString?.() ?? t.date_updated,
      }))
    }

    return { success: true, data: serializedProject }
  } catch (error) {
    console.error('Error fetching project:', error)
    return { success: false, error: 'Failed to fetch project' }
  }
}

export async function createProject(data: {
  name: string
  description: string
  status: number
  start_date: string
  end_date: string
  manager_id: number
  user_ids: number[]
  client_name?: string
  client_id?: number
}) {
  try {
    const user = await requireAuth();
    requirePermission(user, "projects.create");

    let resolvedClientId = data.client_id ? Number(data.client_id) : undefined;
    let resolvedClientName = data.client_name;

    // If client_id is given but client_name is empty, get company_name
    if (resolvedClientId && !resolvedClientName) {
      const crmClient = await prisma.crmClient.findUnique({ where: { id: resolvedClientId } });
      if (crmClient) resolvedClientName = crmClient.company_name;
    } else if (!resolvedClientId && resolvedClientName) {
      // If client_name is given, check if matches an existing CRM client
      const matchedClient = await prisma.crmClient.findFirst({
        where: { company_name: resolvedClientName }
      });
      if (matchedClient) resolvedClientId = matchedClient.id;
    }

    const creatorId = Number(user.id);
    const managerId = Number(data.manager_id);
    const memberIdSet = new Set<number>(data.user_ids.map(Number));
    if (creatorId && creatorId !== managerId) {
      memberIdSet.add(creatorId);
    }

    const project = await prisma.project_list.create({
      data: {
        name: data.name,
        description: data.description,
        status: data.status,
        start_date: new Date(data.start_date),
        end_date: new Date(data.end_date),
        manager_id: managerId,
        is_archived: false,
        client_name: resolvedClientName,
        client_id: resolvedClientId || null,
        members: {
          create: Array.from(memberIdSet).map(uid => ({
            user_id: uid
          }))
        }
      }
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'create',
      description: `Created project: ${project.name}`
    })

    return { success: true, data: project }
  } catch (error) {
    console.error('Error creating project:', error)
    return { success: false, error: 'Failed to create project' }
  }
}

export async function updateProject(id: number, data: {
  name: string
  description: string
  status: number
  start_date: string
  end_date: string
  manager_id: number
  user_ids: number[]
  client_name?: string
  client_id?: number
}) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };

    let resolvedClientId = data.client_id !== undefined ? (data.client_id ? Number(data.client_id) : null) : undefined;
    let resolvedClientName = data.client_name;

    if (resolvedClientId && !resolvedClientName) {
      const crmClient = await prisma.crmClient.findUnique({ where: { id: resolvedClientId } });
      if (crmClient) resolvedClientName = crmClient.company_name;
    }

    // Update project details and reset members
    const project = await prisma.$transaction(async (tx) => {
      await tx.projectMember.deleteMany({ where: { project_id: id } });
      
      const updateData: any = {
        name: data.name,
        description: data.description,
        status: data.status,
        start_date: new Date(data.start_date),
        end_date: new Date(data.end_date),
        manager_id: data.manager_id,
        client_name: resolvedClientName,
        members: {
          create: data.user_ids.map(uid => ({ user_id: Number(uid) }))
        }
      };

      if (resolvedClientId !== undefined) {
        updateData.client_id = resolvedClientId;
      }

      return tx.project_list.update({
        where: { id },
        data: updateData
      });
    });
    
    await logActivity({
      userId: user.id,
      activityType: 'update',
      description: `Updated project: ${project.name}`
    })

    return { success: true, data: project }
  } catch (error) {
    console.error('Error updating project:', error)
    return { success: false, error: 'Failed to update project' }
  }
}

export async function deleteProject(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    await prisma.project_list.delete({
      where: { id }
    })
    
    await logActivity({
      userId: user.id,
      activityType: 'delete',
      description: `Deleted project ID: ${id}`
    })

    // Note: We might want to cascade delete tasks here if needed, but for now we follow the user instruction to be careful.
    return { success: true }
  } catch (error) {
    console.error('Error deleting project:', error)
    return { success: false, error: 'Failed to delete project' }
  }
}

export async function updateProjectStatus(id: number, status: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    const project = await prisma.project_list.update({
      where: { id },
      data: { status }
    })
    return { success: true, data: project }
  } catch (error) {
    console.error('Error updating project status:', error)
    return { success: false, error: 'Failed to update project status' }
  }
}

export async function toggleFavoriteProject(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    const project = await prisma.project_list.findUnique({ where: { id } })
    if (!project) return { success: false, error: 'Not found' }
    
    const updated = await prisma.project_list.update({
      where: { id },
      data: { is_favorite: !project.is_favorite }
    })
    return { success: true, data: updated }
  } catch (error) {
    return { success: false, error: 'Failed to toggle favorite' }
  }
}

export async function archiveProject(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized: Anda tidak memiliki akses untuk mengarsipkan project ini.' };
    await prisma.project_list.update({
      where: { id },
      data: { is_archived: true }
    })
    return { success: true }
  } catch (error) {
    console.error('archiveProject error:', error);
    return { success: false, error: 'Failed to archive project' }
  }
}

export async function unarchiveProject(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized: Anda tidak memiliki akses untuk memulihkan project ini.' };
    await prisma.project_list.update({
      where: { id },
      data: { is_archived: false }
    })
    return { success: true }
  } catch (error) {
    console.error('unarchiveProject error:', error);
    return { success: false, error: 'Failed to unarchive project' }
  }
}

export async function duplicateProject(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    const project = await prisma.project_list.findUnique({ 
      where: { id },
      include: { members: true }
    })
    if (!project) return { success: false, error: 'Not found' }

    // Fetch all tasks from the original project
    const tasks = await prisma.task_list.findMany({ where: { project_id: id } })
    
    // Create duplicate project + members in a transaction
    const duplicate = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project_list.create({
        data: {
          name: project.name + ' (Copy)',
          description: project.description,
          status: project.status,
          start_date: project.start_date,
          end_date: project.end_date,
          manager_id: project.manager_id,
          client_name: project.client_name,
          members: {
            create: project.members.map(m => ({ user_id: m.user_id }))
          }
        }
      })

      // Duplicate all tasks for the new project
      if (tasks.length > 0) {
        await tx.task_list.createMany({
          data: tasks.map(t => ({
            project_id: newProject.id,
            user_id: t.user_id,
            task: t.task,
            description: t.description,
            status: t.status,
            start_date: t.start_date,
            end_date: t.end_date,
            content_pillar: t.content_pillar,
            platform: t.platform,
            reference_links: t.reference_links,
          }))
        })
      }

      return newProject
    })
    return { success: true, data: duplicate }
  } catch (error) {
    return { success: false, error: 'Failed to duplicate project' }
  }
}

export async function exportProjectData(id: number) {
  try {
    const user = await requireAuth();
    const hasAccess = await canAccessProject(user, id, 'viewer');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    const project = await prisma.project_list.findUnique({ where: { id } })
    if (!project) return { success: false, error: 'Not found' }
    
    const tasks = await prisma.task_list.findMany({ where: { project_id: id } })
    
    const payload = JSON.stringify({ project, tasks }, null, 2)
    return { success: true, data: payload, filename: `project-${id}-export.json` }
  } catch (error) {
    return { success: false, error: 'Failed to export' }
  }
}

export async function updateProjectMembers(id: number, user_ids: number[]) {
  try {
    const user = await requireAuth();
    // Allow project manager OR anyone with projects.update permission
    const hasAccess = await canAccessProject(user, id, 'editor');
    if (!hasAccess) return { success: false, error: 'Unauthorized' };
    
    const project = await prisma.$transaction(async (tx) => {
      await tx.projectMember.deleteMany({ where: { project_id: id } });
      
      return tx.project_list.update({
        where: { id },
        data: {
          members: {
            create: user_ids.map(uid => ({ user_id: Number(uid) }))
          }
        }
      });
    });
    return { success: true, data: project }
  } catch (error) {
    return { success: false, error: 'Failed to update members' }
  }
}

// MILESTONES (Phase 3)
export async function getProjectMilestones(projectId: number) {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessProject(user, projectId, 'viewer')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    const milestones = await prisma.projectMilestone.findMany({
      where: { project_id: projectId },
      orderBy: { due_date: 'asc' }
    })
    return { success: true, data: milestones }
  } catch (error: any) {
    console.error('Failed to get milestones:', error)
    return { success: false, error: error.message }
  }
}

export async function createProjectMilestone(data: { project_id: number, title: string, description?: string, due_date: string }) {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessProject(user, data.project_id, 'editor')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    const milestone = await prisma.projectMilestone.create({
      data: {
        project_id: data.project_id,
        title: data.title,
        description: data.description,
        due_date: new Date(data.due_date),
        status: 'Pending'
      }
    })

    await logActivity({
      userId: user.id,
      activityType: 'create',
      description: `Added milestone: ${data.title}`,
      projectId: data.project_id,
    })
    return { success: true, data: milestone }
  } catch (error: any) {
    console.error('Failed to create milestone:', error)
    return { success: false, error: error.message }
  }
}

export async function updateProjectMilestoneStatus(id: number, status: string, project_id: number) {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessProject(user, project_id, 'editor')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    const milestone = await prisma.projectMilestone.update({
      where: { id },
      data: { status }
    })
    return { success: true, data: milestone }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function deleteProjectMilestone(id: number, project_id: number) {
  try {
    const user = await requireAuth()
    const hasAccess = await canAccessProject(user, project_id, 'editor')
    if (!hasAccess) return { success: false, error: 'Unauthorized' }

    await prisma.projectMilestone.delete({ where: { id } })
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
