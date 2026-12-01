import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "./auth";
import prisma from "@/lib/prisma";

export const getUserSession = cache(async () => {
  try {
    const hdrs = new Headers(await headers());
    const session = await auth.api.getSession({
      headers: hdrs,
    });
    
    let userId: number | null = session?.user?.id ? parseInt(session.user.id) : null;

    // Fallback: Check Authorization header for Bearer token if session not found
    if (!userId) {
      const authHeader = hdrs.get("authorization") || hdrs.get("Authorization");
      if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
        const token = authHeader.slice(7).trim();
        const rawToken = token.split(".")[0];
        if (rawToken) {
          const dbSession = await prisma.session.findUnique({
            where: { token: rawToken },
            select: { userId: true, expiresAt: true }
          });
          if (dbSession && new Date(dbSession.expiresAt) > new Date()) {
            userId = dbSession.userId;
          }
        }
      }
    }

    if (!userId) {
      return null;
    }
    
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        role: {
          include: {
            permissions: true
          }
        }
      }
    });
    
    if (dbUser?.status === 'resign') {
      return null;
    }
    
    return dbUser;
  } catch (error) {
    console.error("getUserSession error:", error);
    return null;
  }
});

export async function requireAuth() {
  const user = await getUserSession();
  if (!user) {
    console.error("requireAuth failed: user is null");
    throw new Error("Unauthorized");
  }
  return user;
}
  

export function hasPermission(user: any, permissionName: string): boolean {
  if (user.role_id === 1 || user.role?.name?.toLowerCase() === 'admin' || user.type === 1) return true;
  if (!user.role || !user.role.permissions) return false;
  return user.role.permissions.some((p: any) => p.permission === permissionName);
}

export function requirePermission(user: any, permissionName: string) {
  if (!hasPermission(user, permissionName)) {
    throw new Error(`Forbidden: Missing permission ${permissionName}`);
  }
}

export function requireCrmPermission(user: any, action: 'view' | 'create' | 'update' | 'delete') {
  if (user.role_id === 1 || user.role?.name?.toLowerCase() === 'admin' || user.type === 1) return;
  if (user.role?.permissions?.some((p: any) => p.permission === `crm.${action}`)) return;
  const roleName = user.role?.name?.toLowerCase() || '';
  if ((roleName === 'staff' || roleName === 'developer' || roleName === 'project manager') && action !== 'delete') {
    return;
  }
  throw new Error(`Forbidden: You do not have permission to ${action} CRM records.`);
}

export async function canAccessProject(user: any, projectId: number, accessLevel: 'viewer' | 'editor' | 'manager' = 'viewer'): Promise<boolean> {
  const uid = Number(user.id);
  const project = await prisma.project_list.findUnique({ 
    where: { id: projectId },
    include: { members: true }
  });
  if (!project) return false;

  // Manager has full access
  if (project.manager_id === uid) return true;

  // Global Admin fallback or users with project permissions
  if (user.role_id === 1 || user.role?.name?.toLowerCase()?.includes('admin') || user.type === 1) return true;
  if (hasPermission(user, 'projects.delete')) return true;
  if (hasPermission(user, 'projects.update') && (accessLevel === 'editor' || accessLevel === 'manager')) return true;
  if (hasPermission(user, 'projects.view') && accessLevel === 'viewer') return true;

  // Member checking
  const isMember = project.members.some(m => m.user_id === uid);
  
  if (isMember) {
    // Members can view. Depending on business rules, maybe they can also edit.
    // Let's assume members can view, and edit if they have global 'projects.update'
    if (accessLevel === 'viewer') return true;
    if (accessLevel === 'editor' && hasPermission(user, 'projects.update')) return true;
  }

  return false;
}

export async function canAccessTask(user: any, taskId: number, accessLevel: 'viewer' | 'editor' | 'manager' = 'viewer'): Promise<boolean> {
  const uid = Number(user.id);
  if (user.role_id === 1 || user.role?.name?.toLowerCase()?.includes('admin') || user.type === 1) return true;
  if (accessLevel === 'manager' && hasPermission(user, 'tasks.delete')) return true;
  if (accessLevel === 'editor' && hasPermission(user, 'tasks.update')) return true;

  const task = await prisma.task_list.findUnique({ 
    where: { id: taskId },
    include: { assignees: true }
  });
  if (!task) return false;

  // Creator has full access
  if (task.created_by === uid || task.user_id === uid) return true;

  // Assignee checking
  const isAssignee = task.assignees.some(a => a.user_id === uid);
    
  if (isAssignee) return true; // Assignees usually can view and edit their own tasks

  // Fallback to project access
  return canAccessProject(user, task.project_id, accessLevel);
}

export async function canAccessFile(user: any, fileId: number, accessLevel: 'viewer' | 'editor' | 'manager' = 'viewer'): Promise<boolean> {
  const file = await prisma.file.findUnique({ 
    where: { id: fileId },
    include: { shares: true }
  });
  
  if (!file) return false;
  if (file.owner_id === user.id) return true;

  const share = file.shares.find(s => s.shared_with_user_id === user.id);
  if (!share) return false;

  if (accessLevel === 'viewer') return true; // Any share implies view access
  if (accessLevel === 'editor' && (share.permission === 'editor' || share.permission === 'manager')) return true;
  if (accessLevel === 'manager' && share.permission === 'manager') return true;

  return false;
}

export async function canAccessFolder(user: any, folderId: number, accessLevel: 'viewer' | 'editor' | 'manager' = 'viewer'): Promise<boolean> {
  const folder = await prisma.folder.findUnique({ 
    where: { id: folderId },
    include: { shares: true }
  });
  
  if (!folder) return false;
  if (folder.owner_id === user.id) return true;

  const share = folder.shares.find(s => s.shared_with_user_id === user.id);
  if (!share) return false;

  if (accessLevel === 'viewer') return true;
  if (accessLevel === 'editor' && (share.permission === 'editor' || share.permission === 'manager')) return true;
  if (accessLevel === 'manager' && share.permission === 'manager') return true;

  return false;
}
