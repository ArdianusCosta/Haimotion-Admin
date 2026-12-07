import { pusherServer } from '@/lib/pusher'
import { getUserSession } from '@/lib/auth/authorization'
import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const sessionUser = await getUserSession()
    if (!sessionUser?.id) {
      return new NextResponse('Unauthorized', { status: 401 })
    }
    const uid = Number(sessionUser.id)

    const data = await request.text()
    const params = new URLSearchParams(data)
    const socketId = params.get('socket_id')
    const channelName = params.get('channel_name')

    if (!socketId || !channelName) {
      return new NextResponse('Invalid socket_id or channel_name', { status: 400 })
    }

    // Authorize channel access strictly against authenticated session user
    if (channelName.startsWith('private-user-')) {
      const targetId = Number(channelName.replace('private-user-', ''))
      if (targetId !== uid) {
        return new NextResponse('Forbidden', { status: 403 })
      }
    } else if (channelName.startsWith('private-thread-')) {
      const threadId = Number(channelName.replace('private-thread-', ''))
      const thread = await prisma.chatThread.findFirst({
        where: { id: threadId, OR: [{ user1_id: uid }, { user2_id: uid }] },
        select: { id: true }
      })
      if (!thread) {
        return new NextResponse('Forbidden', { status: 403 })
      }
    } else if (channelName.startsWith('private-group-')) {
      const groupId = Number(channelName.replace('private-group-', ''))
      const membership = await prisma.group_members.findFirst({
        where: { group_id: groupId, user_id: uid },
        select: { id: true }
      })
      if (!membership) {
        return new NextResponse('Forbidden', { status: 403 })
      }
    }

    let authResponse
    if (channelName.startsWith('presence-')) {
      const presenceData = {
        user_id: String(uid),
        user_info: {
          id: uid,
          name: `${sessionUser.firstname || ''} ${sessionUser.lastname || ''}`.trim() || 'User'
        }
      }
      authResponse = pusherServer.authorizeChannel(socketId, channelName, presenceData)
    } else {
      authResponse = pusherServer.authorizeChannel(socketId, channelName)
    }

    return NextResponse.json(authResponse)
  } catch (error) {
    console.error('Pusher auth error:', error)
    return new NextResponse('Forbidden', { status: 403 })
  }
}
