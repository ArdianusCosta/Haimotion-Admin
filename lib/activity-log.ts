import prisma from "@/lib/prisma"
import { headers } from "next/headers"

const PRIVATE_ACTIVITY_TYPE_PREFIXES = ['chat_', 'ai_', 'messenger_', 'ai_chat']
const PRIVATE_ACTIVITY_KEYWORDS = [
  'chat group',
  'chat conversation',
  'ai chat',
  'ai assistant',
  'messenger',
]

export function isPrivateChatOrAiActivity(activityType?: string | null, description?: string | null): boolean {
  const typeLower = (activityType || '').toLowerCase().trim()
  const descLower = (description || '').toLowerCase().trim()
  if (PRIVATE_ACTIVITY_TYPE_PREFIXES.some(p => typeLower.startsWith(p) || typeLower.includes(p))) {
    return true
  }
  if (typeLower === 'chat' || typeLower === 'ai' || typeLower === 'messenger') {
    return true
  }
  if (PRIVATE_ACTIVITY_KEYWORDS.some(k => descLower.includes(k))) {
    return true
  }
  return false
}

export async function logActivity({
  userId,
  activityType,
  description,
  projectId,
  taskId
}: {
  userId: number | string,
  activityType: string,
  description: string,
  projectId?: number | string | null,
  taskId?: number | string | null
}) {
  try {
    // Privacy guard: never record Chat / Messenger or AI Chat activities
    if (isPrivateChatOrAiActivity(activityType, description)) {
      return;
    }
    const parsedUserId = typeof userId === 'number' ? userId : parseInt(String(userId), 10);
    if (isNaN(parsedUserId) || !parsedUserId) {
      console.warn("Invalid userId provided to logActivity:", userId);
      return;
    }

    const parsedProjectId = projectId ? (typeof projectId === 'number' ? projectId : parseInt(String(projectId), 10)) : null;
    const parsedTaskId = taskId ? (typeof taskId === 'number' ? taskId : parseInt(String(taskId), 10)) : null;

    let ipAddress = null
    let userAgent = null
    
    try {
      const headersList = await headers()
      const forwardedFor = headersList.get('x-forwarded-for')
      const realIp = headersList.get('x-real-ip')
      ipAddress = forwardedFor ? forwardedFor.split(',')[0].trim() : (realIp || '127.0.0.1')
      userAgent = headersList.get('user-agent') || 'Unknown'
    } catch (e) {
      // headers() might fail if not called within request context
      console.warn("Could not get headers for activity log", e)
    }

    await prisma.activity_log.create({
      data: {
        user_id: parsedUserId,
        activity_type: activityType,
        description,
        project_id: parsedProjectId && !isNaN(parsedProjectId) ? parsedProjectId : null,
        task_id: parsedTaskId && !isNaN(parsedTaskId) ? parsedTaskId : null,
        ip_address: ipAddress,
        user_agent: userAgent
      }
    })
  } catch (error) {
    console.error("Failed to log activity:", error)
  }
}
