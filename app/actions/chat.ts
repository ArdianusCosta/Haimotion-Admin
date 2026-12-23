'use server'

import prisma from '@/lib/prisma'
import { pusherServer } from '@/lib/pusher'
import { requireAuth, requirePermission } from '@/lib/auth/authorization'
import { cleanUserName, parseUserInfo } from '@/lib/utils'
import { notifyChatMessage, notifyIncomingCall, dismissCallNotification, notifyMissedCall } from '@/app/actions/notifications'
import { logActivity } from '@/lib/activity-log'

async function assertThreadParticipant(threadId: number, uid: number) {
  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    select: { id: true, user1_id: true, user2_id: true, status: true, ended_by: true }
  })
  if (!thread || (thread.user1_id !== uid && thread.user2_id !== uid)) {
    throw new Error('Unauthorized: You are not a participant of this conversation')
  }
  return thread
}

async function assertGroupMember(groupId: number, uid: number) {
  const membership = await prisma.group_members.findFirst({
    where: { group_id: groupId, user_id: uid },
    select: { id: true, is_admin: true }
  })
  if (!membership) {
    throw new Error('Unauthorized: You are not a member of this group')
  }
  return membership
}

async function assertGroupAdmin(groupId: number, uid: number) {
  const [membership, group, userRow] = await Promise.all([
    prisma.group_members.findFirst({
      where: { group_id: groupId, user_id: uid },
      select: { id: true, is_admin: true }
    }),
    prisma.chatGroup.findUnique({
      where: { id: groupId },
      select: { id: true, created_by: true }
    }),
    prisma.user.findUnique({
      where: { id: uid },
      select: { role: { select: { name: true } } }
    })
  ])

  if (!group) throw new Error('Grup tidak ditemukan')
  const roleName = (userRow?.role?.name || '').toLowerCase()
  const isSystemAdmin = ['admin', 'super admin', 'owner', 'ceo'].some(r => roleName.includes(r))
  const isAllowed = !!membership?.is_admin || group.created_by === uid || (!!membership && isSystemAdmin)

  if (!isAllowed) {
    throw new Error('Hanya admin atau pembuat grup yang dapat mengelola grup ini')
  }
  return { membership, group }
}

export async function getUnreadChatCount() {
  try {
    const user = await requireAuth();
    const uid = typeof user.id === 'string' ? parseInt(user.id) : user.id;

    const unreadCount = await prisma.chatMessage.count({
      where: {
        is_read: false,
        sender_id: { not: uid },
        thread: {
          OR: [
            { user1_id: uid },
            { user2_id: uid }
          ]
        }
      }
    });
    
    return { success: true, count: unreadCount };
  } catch (error) {
    return { success: false, count: 0 };
  }
}

export async function getConversations(userId: number | string) {
  const user = await requireAuth();
  
  const uid = typeof userId === 'string' ? parseInt(userId) : userId;
  
  // 1. Get 1-on-1 threads
  const threads = await prisma.chatThread.findMany({
    where: {
      OR: [
        { user1_id: uid },
        { user2_id: uid }
      ],
      messages: {
        some: {}
      }
    },
    include: {
      user1: { 
        select: { 
          id: true, 
          firstname: true, 
          lastname: true, 
          avatar: true,
          email: true,
          status: true,
          role: { select: { name: true } }
        } 
      },
      user2: { 
        select: { 
          id: true, 
          firstname: true, 
          lastname: true, 
          avatar: true,
          email: true,
          status: true,
          role: { select: { name: true } }
        } 
      },
      messages: {
        where: { is_deleted: false },
        orderBy: { created_at: 'desc' },
        take: 1
      },
      _count: {
        select: {
          messages: {
            where: {
              is_deleted: false,
              is_unsent: false,
              is_read: false,
              sender_id: { not: uid }
            }
          }
        }
      }
    },
    orderBy: {
      last_message_at: 'desc'
    }
  });

  const formattedThreads = threads.map(t => {
    const otherUser = t.user1_id === uid ? t.user2 : t.user1
    const lastMessage = t.messages[0]
    const { displayName, position, initials } = parseUserInfo(otherUser.firstname, otherUser.lastname, otherUser.role?.name)
    const previewText = lastMessage
      ? (lastMessage.is_unsent
          ? 'This message was unsent'
          : (lastMessage.message_content || (lastMessage.attachment ? 'Sent an attachment' : 'No messages yet')))
      : 'No messages yet'
    
    return {
      id: t.id,
      key: `thread-${t.id}`,
      type: 'thread' as const,
      name: displayName,
      initials,
      avatar: otherUser.avatar,
      preview: previewText,
      time: lastMessage?.created_at || t.last_message_at,
      otherUserId: otherUser.id,
      email: otherUser.email,
      role: position,
      status: otherUser.status || 'active',
      threadStatus: t.status || 'active',
      endedBy: t.ended_by ?? null,
      isPinned: t.user1_id === uid ? !!t.user1_pinned : !!t.user2_pinned,
      unreadCount: t._count.messages
    }
  });

  // 2. Get Groups where current user is a member
  const groupMemberships = await prisma.group_members.findMany({
    where: { user_id: uid },
    include: {
      chat_groups: {
        include: {
          messages: {
            where: { is_deleted: false },
            orderBy: { created_at: 'desc' },
            take: 1,
            include: {
              sender: {
                select: { id: true, firstname: true, lastname: true }
              }
            }
          },
          group_members: {
            include: {
              users: {
                select: {
                  id: true,
                  firstname: true,
                  lastname: true,
                  avatar: true,
                  role: { select: { name: true } }
                }
              }
            }
          },
          user_group_read_status: {
            where: { user_id: uid }
          }
        }
      }
    }
  });

  const formattedGroups = groupMemberships.map(m => {
    const group = m.chat_groups;
    const lastMsg = group.messages[0];
    
    // Group initials from words or first 2 chars
    const words = group.name.trim().split(/\s+/);
    const initials = words.length > 1 
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : group.name.slice(0, 2).toUpperCase();

    const senderName = lastMsg?.sender ? cleanUserName(lastMsg.sender.firstname) : '';
    const preview = lastMsg
      ? (lastMsg.is_unsent
          ? `${senderName ? `${senderName}: ` : ''}This message was unsent`
          : (lastMsg.attachment && !lastMsg.message_content
              ? `${senderName ? `${senderName}: ` : ''}Sent an attachment`
              : `${senderName ? `${senderName}: ` : ''}${lastMsg.message_content}`))
      : 'No messages yet';

    const members = group.group_members.map(gm => {
      const { displayName, position } = parseUserInfo(gm.users.firstname, gm.users.lastname, gm.users.role?.name)
      return {
        id: gm.users.id,
        name: displayName,
        avatar: gm.users.avatar,
        isAdmin: !!gm.is_admin || group.created_by === gm.users.id,
        role: position
      }
    });

    return {
      id: group.id,
      key: `group-${group.id}`,
      type: 'group' as const,
      name: group.name,
      initials,
      avatar: group.avatar || null,
      preview,
      time: lastMsg?.created_at || group.last_message_at || group.date_created,
      groupId: group.id,
      description: group.description,
      memberCount: group.group_members.length,
      members,
      createdBy: group.created_by,
      isPinned: !!m.is_pinned,
      unreadCount: 0
    }
  });

  // Combine and sort by pinned first, then newest activity
  const allConversations = [...formattedThreads, ...formattedGroups];
  allConversations.sort((a, b) => {
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
    return new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime();
  });

  return allConversations;
}

export async function markThreadAsRead(threadId: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id;
  await assertThreadParticipant(threadId, uid);

  // Mark all unread messages in the thread not sent by current user as read
  const result = await prisma.chatMessage.updateMany({
    where: {
      thread_id: threadId,
      sender_id: { not: uid },
      is_read: false,
    },
    data: { is_read: true }
  });

  // Notify sender that their messages were read only if messages were actually updated
  if (result.count > 0) {
    try {
      await pusherServer.trigger(`private-thread-${threadId}`, 'thread:read', { threadId, readerId: uid });
    } catch (pushErr) {
      console.warn('Pusher thread:read event failed:', pushErr);
    }
  }
  return { success: true, count: result.count };
}

export async function triggerTyping(threadId: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id) : user.id;
  await assertThreadParticipant(threadId, uid);
  
  await pusherServer.trigger(`private-thread-${threadId}`, 'typing', { threadId, senderId: uid });
  return { success: true };
}

export async function getMessages(threadId: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  await assertThreadParticipant(threadId, uid);

  const messages = await prisma.chatMessage.findMany({
    where: { thread_id: threadId, is_deleted: false },
    include: {
      sender: { select: { id: true, firstname: true, lastname: true, avatar: true } },
      reply_to: { select: { id: true, message_content: true, attachment: true, is_unsent: true, is_deleted: true, sender: { select: { firstname: true, lastname: true } } } }
    },
  })

  const calls = await prisma.call.findMany({
    where: { thread_id: threadId },
  })

  const sanitizedMessages = messages.map((m) => ({
    ...m,
    message_content: m.is_unsent ? '' : m.message_content,
    attachment: m.is_unsent ? null : m.attachment,
    reply_to: m.reply_to
      ? {
          ...m.reply_to,
          message_content: m.reply_to.is_unsent || m.reply_to.is_deleted ? 'This message was unsent' : m.reply_to.message_content,
        }
      : null,
  }))

  const combined = [
    ...sanitizedMessages,
    ...calls.map(c => ({
      id: `call-${c.id}`,
      is_call: true,
      type: c.type,
      status: c.status,
      duration: c.duration,
      created_at: c.created_at,
      sender_id: c.caller_id
    }))
  ]

  // Sort by created_at ascending
  combined.sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

  return combined
}

export async function sendMessage(threadId: number, senderId: number, content: string, attachment?: string, replyToId?: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id) : user.id;
  const thread = await assertThreadParticipant(threadId, uid);
  if (thread.status === 'ended') {
    throw new Error('Percakapan ini telah diakhiri. Buka kembali percakapan untuk mengirim pesan.');
  }
  const cleanContent = (content || '').trim();
  if (!cleanContent && !attachment) {
    throw new Error('Message cannot be empty');
  }

  // Execute message creation and thread timestamp update in parallel
  const [message, updatedThread] = await Promise.all([
    prisma.chatMessage.create({
      data: {
        thread_id: threadId,
        sender_id: uid,
        message_content: content,
        attachment: attachment || null,
        reply_to_id: replyToId || null,
        created_at: new Date()
      },
      include: {
        sender: { select: { id: true, firstname: true, lastname: true, avatar: true } },
        reply_to: { select: { id: true, message_content: true, attachment: true, sender: { select: { firstname: true, lastname: true } } } }
      }
    }),
    prisma.chatThread.update({
      where: { id: threadId },
      data: { last_message_at: new Date() },
      select: { user1_id: true, user2_id: true }
    })
  ]);

  const receiverId = updatedThread.user1_id === uid ? updatedThread.user2_id : updatedThread.user1_id;

  // Real-time delivery: broadcast to the active thread and the receiver's personal presence
  Promise.allSettled([
    pusherServer.trigger(`private-thread-${threadId}`, 'message:created', message),
    pusherServer.trigger(`private-user-${receiverId}`, 'chat:message', {
      threadId,
      message
    })
  ]).catch(() => {});

  // Send FCM push notification (non-blocking)
  try {
    const senderName = `${message.sender.firstname} ${message.sender.lastname || ''}`.trim();
    const preview = attachment && !content ? '📎 Attachment' : content;
    notifyChatMessage({
      userIds: [receiverId],
      senderName,
      messagePreview: preview,
      chatLink: `/chat`,
    }).catch(() => {});
  } catch (_) {}

  return message;
}

export async function createCallSession(threadId: number, _callerId: number, type: 'voice' | 'video') {
  try {
    const user = await requireAuth();
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
    const thread = await assertThreadParticipant(Number(threadId), uid);

    const otherUserId = thread.user1_id === uid ? thread.user2_id : thread.user1_id;
    const [callerUser, recipientUser] = await Promise.all([
      prisma.user.findUnique({
        where: { id: uid },
        select: { id: true, firstname: true, lastname: true, avatar: true, role: { select: { name: true } } },
      }),
      prisma.user.findUnique({
        where: { id: otherUserId },
        select: { id: true, firstname: true, lastname: true, avatar: true, role: { select: { name: true } } },
      }),
    ]);

    const callerInfo = callerUser
      ? parseUserInfo(callerUser.firstname, callerUser.lastname, callerUser.role?.name)
      : { displayName: `${user.firstname || ''} ${user.lastname || ''}`.trim() || 'User', position: '' };
    const recipientInfo = recipientUser
      ? parseUserInfo(recipientUser.firstname, recipientUser.lastname, recipientUser.role?.name)
      : { displayName: 'User', position: '' };

    const roomName = `room-${threadId}-${Date.now()}`;
    const call = await prisma.call.create({
      data: {
        thread_id: Number(threadId),
        caller_id: uid,
        room_name: roomName,
        type,
        status: 'ringing',
        started_at: new Date(),
      },
    });

    const callerPayload = {
      ...call,
      threadId: Number(threadId),
      callerId: uid,
      caller_id: uid,
      callerName: callerInfo.displayName,
      callerAvatar: callerUser?.avatar || null,
      callerDepartment: callerInfo.position || null,
      recipientId: otherUserId,
      recipientName: recipientInfo.displayName,
      recipientAvatar: recipientUser?.avatar || null,
      recipientDepartment: recipientInfo.position || null,
    };

    // 1. Notify the other user globally via Pusher WebSocket
    await pusherServer.trigger(`private-user-${otherUserId}`, 'call:incoming', callerPayload).catch(() => {});

    // 2. Trigger Web Push Notification via FCM / Service Worker
    notifyIncomingCall({
      recipientUserIds: [otherUserId],
      callerName: callerInfo.displayName,
      callType: type,
      roomName,
      isGroup: false,
    }).catch((err: any) => console.error('Push call notification error:', err));

    return JSON.parse(JSON.stringify(callerPayload));
  } catch (error) {
    console.error("Error in createCallSession:", error);
    throw new Error("Failed to create call session: " + (error instanceof Error ? error.message : "Unknown error"));
  }
}

export async function acceptCallSession(roomName: string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  if (roomName.startsWith('group-call-')) {
    const gid = parseInt(roomName.split('-')[2], 10);
    if (isNaN(gid)) return { success: false, error: 'Invalid group room' };
    await assertGroupMember(gid, uid);
    await pusherServer.trigger(`private-user-${uid}`, 'call:accepted', { roomName, acceptedBy: uid }).catch(() => {});
    return { success: true, status: 'active' };
  }

  const call = await prisma.call.findUnique({
    where: { room_name: roomName },
    include: { thread: true },
  });
  if (!call) return { success: false, error: 'Panggilan tidak ditemukan' };
  if (call.thread.user1_id !== uid && call.thread.user2_id !== uid) {
    return { success: false, error: 'Unauthorized' };
  }
  if (call.status === 'ended' || call.status === 'rejected' || call.status === 'missed') {
    return { success: false, error: 'Panggilan sudah berakhir', status: call.status };
  }

  if (call.status !== 'active') {
    await prisma.call.update({
      where: { room_name: roomName },
      data: { status: 'active', started_at: new Date() },
    });
  }

  await Promise.allSettled([
    pusherServer.trigger(`private-user-${call.thread.user1_id}`, 'call:accepted', { roomName, acceptedBy: uid }),
    pusherServer.trigger(`private-user-${call.thread.user2_id}`, 'call:accepted', { roomName, acceptedBy: uid }),
    dismissCallNotification({ userIds: [call.thread.user1_id, call.thread.user2_id], roomName }),
  ]);

  return { success: true, status: 'active' };
}

export async function rejectCallSession(roomName: string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  if (roomName.startsWith('group-call-')) {
    const gid = parseInt(roomName.split('-')[2], 10);
    if (!isNaN(gid)) await assertGroupMember(gid, uid);
    return { success: true, status: 'rejected' };
  }

  const call = await prisma.call.findUnique({
    where: { room_name: roomName },
    include: { thread: true },
  });
  if (!call) return { success: false, error: 'Call not found' };
  if (call.thread.user1_id !== uid && call.thread.user2_id !== uid) {
    return { success: false, error: 'Unauthorized' };
  }

  if (call.status === 'rejected' || call.status === 'ended' || call.status === 'missed') {
    return { success: true, status: call.status };
  }

  await prisma.call.update({
    where: { room_name: roomName },
    data: { status: 'rejected', ended_at: new Date(), duration: 0 },
  });

  await Promise.allSettled([
    pusherServer.trigger(`private-thread-${call.thread_id}`, 'message:created', {
      id: `call-${call.id}`,
      is_call: true,
      type: call.type,
      status: 'rejected',
      duration: 0,
      created_at: new Date(),
    }),
    pusherServer.trigger(`private-user-${call.thread.user1_id}`, 'call:rejected', { roomName, rejectedBy: uid }),
    pusherServer.trigger(`private-user-${call.thread.user2_id}`, 'call:rejected', { roomName, rejectedBy: uid }),
    pusherServer.trigger(`private-user-${call.thread.user1_id}`, 'call:ended', { roomName, reason: 'rejected' }),
    pusherServer.trigger(`private-user-${call.thread.user2_id}`, 'call:ended', { roomName, reason: 'rejected' }),
    dismissCallNotification({ userIds: [call.thread.user1_id, call.thread.user2_id], roomName }),
  ]);

  return { success: true, status: 'rejected' };
}

export async function missCallSession(roomName: string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  if (roomName.startsWith('group-call-')) {
    return { success: true, status: 'missed' };
  }

  const call = await prisma.call.findUnique({
    where: { room_name: roomName },
    include: { thread: true },
  });
  if (!call) return { success: false };
  if (call.thread.user1_id !== uid && call.thread.user2_id !== uid) {
    return { success: false, error: 'Unauthorized' };
  }

  if (call.status !== 'ringing' && call.status !== 'initiated') {
    return { success: true, status: call.status };
  }

  await prisma.call.update({
    where: { room_name: roomName },
    data: { status: 'missed', ended_at: new Date(), duration: 0 },
  });

  await Promise.allSettled([
    pusherServer.trigger(`private-thread-${call.thread_id}`, 'message:created', {
      id: `call-${call.id}`,
      is_call: true,
      type: call.type,
      status: 'missed',
      duration: 0,
      created_at: new Date(),
    }),
    pusherServer.trigger(`private-user-${call.thread.user1_id}`, 'call:missed', { roomName }),
    pusherServer.trigger(`private-user-${call.thread.user2_id}`, 'call:missed', { roomName }),
    pusherServer.trigger(`private-user-${call.thread.user1_id}`, 'call:ended', { roomName, reason: 'missed' }),
    pusherServer.trigger(`private-user-${call.thread.user2_id}`, 'call:ended', { roomName, reason: 'missed' }),
    dismissCallNotification({ userIds: [call.thread.user1_id, call.thread.user2_id], roomName }),
  ]);

  const recipientId = call.thread.user1_id === call.caller_id ? call.thread.user2_id : call.thread.user1_id;
  const callerUser = await prisma.user.findUnique({ where: { id: call.caller_id }, select: { firstname: true, lastname: true } });
  const callerName = callerUser ? `${callerUser.firstname} ${callerUser.lastname || ''}`.trim() : 'User';
  notifyMissedCall({
    recipientUserId: recipientId,
    callerName,
    callType: call.type === 'video' ? 'video' : 'voice',
  }).catch(() => {});

  return { success: true, status: 'missed' };
}

export async function getCallSessionStatus(roomName: string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  if (roomName.startsWith('group-call-')) {
    return { status: 'active' };
  }

  const call = await prisma.call.findUnique({
    where: { room_name: roomName },
    include: { thread: { select: { user1_id: true, user2_id: true } } },
  });
  if (!call) return { status: 'ended' };
  if (call.thread.user1_id !== uid && call.thread.user2_id !== uid) {
    throw new Error('Unauthorized');
  }
  return { status: call.status, started_at: call.started_at, ended_at: call.ended_at };
}

export async function getActiveIncomingCall() {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const cutoff = new Date(Date.now() - 45_000);

  const call = await prisma.call.findFirst({
    where: {
      status: { in: ['ringing', 'initiated'] },
      caller_id: { not: uid },
      created_at: { gte: cutoff },
      thread: {
        OR: [{ user1_id: uid }, { user2_id: uid }],
      },
    },
    orderBy: { created_at: 'desc' },
    include: { thread: true },
  });

  if (!call) return null;

  const callerUser = await prisma.user.findUnique({
    where: { id: call.caller_id },
    select: { id: true, firstname: true, lastname: true, avatar: true, role: { select: { name: true } } },
  });
  const callerInfo = callerUser
    ? parseUserInfo(callerUser.firstname, callerUser.lastname, callerUser.role?.name)
    : { displayName: 'Unknown User', position: '' };

  return JSON.parse(JSON.stringify({
    id: call.id,
    room_name: call.room_name,
    threadId: call.thread_id,
    type: call.type,
    status: call.status,
    callerId: call.caller_id,
    callerName: callerInfo.displayName,
    callerAvatar: callerUser?.avatar || null,
    callerDepartment: callerInfo.position || null,
  }));
}

export async function endCallSession(roomName: string, durationSeconds: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  if (roomName.startsWith('group-call-')) {
    const gid = parseInt(roomName.split('-')[2], 10);
    if (!isNaN(gid)) await assertGroupMember(gid, uid);
    return { room_name: roomName, status: 'ended' };
  }

  const call = await prisma.call.findUnique({
    where: { room_name: roomName },
    include: { thread: true },
  });
  if (!call) return null;
  if (call.thread.user1_id !== uid && call.thread.user2_id !== uid) {
    throw new Error('Unauthorized');
  }

  // Idempotency guard
  if (call.status === 'ended' || call.status === 'rejected' || call.status === 'missed') {
    return JSON.parse(JSON.stringify(call));
  }

  const updatedCall = await prisma.call.update({
    where: { room_name: roomName },
    data: {
      status: 'ended',
      ended_at: new Date(),
      duration: Math.max(0, durationSeconds),
    },
  });

  // Update history in chat
  await pusherServer.trigger(`private-thread-${call.thread_id}`, 'message:created', {
    id: `call-${call.id}`,
    is_call: true,
    type: call.type,
    status: 'ended',
    duration: Math.max(0, durationSeconds),
    created_at: new Date(),
  }).catch(() => {});

  // Global event to force end the call UI for everyone in the thread
  await Promise.allSettled([
    pusherServer.trigger(`private-user-${call.thread.user1_id}`, 'call:ended', { roomName, reason: 'ended' }),
    pusherServer.trigger(`private-user-${call.thread.user2_id}`, 'call:ended', { roomName, reason: 'ended' }),
    dismissCallNotification({ userIds: [call.thread.user1_id, call.thread.user2_id], roomName }),
  ]);

  return JSON.parse(JSON.stringify(updatedCall));
}

export async function searchUsers(query: string, currentUserId: number | string) {
  const user = await requireAuth();
  if (!query) return []
  const uid = Number(currentUserId)
  return await prisma.user.findMany({
    where: {
      id: { not: uid },
      status: { not: 'resign' },
      OR: [
        { firstname: { contains: query } },
        { lastname: { contains: query } },
        { email: { contains: query } },
      ]
    },
    take: 10,
    select: { id: true, firstname: true, lastname: true, avatar: true }
  })
}

export async function getOrCreateThread(userId1: number, userId2: number) {
  const user = await requireAuth();
  const minId = Math.min(userId1, userId2)
  const maxId = Math.max(userId1, userId2)

  let thread = await prisma.chatThread.findFirst({
    where: { user1_id: minId, user2_id: maxId }
  })

  if (!thread) {
    thread = await prisma.chatThread.create({
      data: {
        user1_id: minId,
        user2_id: maxId,
        last_message_at: new Date()
      }
    })
  }

  return thread
}

export async function getUserChatProfile(targetUserId: number | string, threadId?: number | string) {
  try {
    await requireAuth();
    const parsedUserId = Number(targetUserId);
    if (!Number.isFinite(parsedUserId) || parsedUserId <= 0) return null;

    const user = await prisma.user.findUnique({
      where: { id: parsedUserId },
      select: {
        id: true,
        firstname: true,
        lastname: true,
        email: true,
        notification_email: true,
        avatar: true,
        status: true,
        nik: true,
        address: true,
        date_created: true,
        role: {
          select: {
            id: true,
            name: true,
          }
        }
      }
    });

    if (!user) return null;

    let sharedFiles: any[] = [];
    const parsedThreadId = threadId ? Number(threadId) : 0;
    if (Number.isFinite(parsedThreadId) && parsedThreadId > 0) {
      sharedFiles = await prisma.chatMessage.findMany({
        where: {
          thread_id: parsedThreadId,
          attachment: { not: null }
        },
        orderBy: { created_at: 'desc' },
        take: 20,
        select: {
          id: true,
          attachment: true,
          message_content: true,
          created_at: true,
          sender_id: true,
        }
      });
    }

    return JSON.parse(JSON.stringify({
      user,
      sharedFiles
    }));
  } catch (error) {
    console.error('Error in getUserChatProfile:', error);
    return null;
  }
}

export async function createChatGroup(name: string, description: string | undefined, memberIds: (number | string)[]) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  if (!name.trim()) {
    throw new Error('Group name is required');
  }

  // Ensure all member IDs are strictly integers (Int in Prisma)
  const parsedMemberIds = memberIds
    .map(id => typeof id === 'string' ? parseInt(id, 10) : Number(id))
    .filter(id => !isNaN(id) && id > 0);

  // Ensure creator is in members
  const uniqueMemberIds = Array.from(new Set([...parsedMemberIds, uid]));

  const group = await prisma.chatGroup.create({
    data: {
      name: name.trim(),
      description: description?.trim() || null,
      created_by: uid,
      date_created: new Date(),
      last_message_at: new Date(),
      group_members: {
        create: uniqueMemberIds.map(id => ({
          user_id: Number(id),
          is_admin: Number(id) === uid,
          date_joined: new Date()
        }))
      }
    },
    include: {
      group_members: {
        include: {
          users: {
            select: {
              id: true,
              firstname: true,
              lastname: true,
              avatar: true,
              role: { select: { name: true } }
            }
          }
        }
      }
    }
  });

  // Create initial system message in group
  await prisma.groupMessage.create({
    data: {
      group_id: Number(group.id),
      sender_id: uid,
      message_content: `Group "${group.name}" was created.`,
      created_at: new Date()
    }
  });

  // Notify each member via Pusher
  for (const mId of uniqueMemberIds) {
    try {
      await pusherServer.trigger(`private-user-${mId}`, 'group:created', { groupId: group.id });
    } catch (e) {
      // Non-fatal
    }
  }

  return group;
}

export async function getGroupMessages(groupId: number | string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);
  await assertGroupMember(gid, uid);

  const [messages, readStatuses] = await Promise.all([
    prisma.groupMessage.findMany({
      where: { group_id: gid, is_deleted: false },
      include: {
        sender: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            avatar: true,
            role: { select: { name: true } }
          }
        }
      },
      orderBy: { created_at: 'asc' }
    }),
    prisma.user_group_read_status.findMany({
      where: { group_id: gid },
      include: {
        users: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            avatar: true
          }
        }
      }
    })
  ]);

  return messages.map(m => {
    const msgTime = m.created_at ? new Date(m.created_at).getTime() : 0;
    const readBy = readStatuses
      .filter(rs => rs.user_id !== m.sender_id && rs.last_read_at && new Date(rs.last_read_at).getTime() >= msgTime)
      .map(rs => ({
        id: rs.users.id,
        name: `${cleanUserName(rs.users.firstname)} ${cleanUserName(rs.users.lastname)}`.trim(),
        avatar: rs.users.avatar,
        last_read_at: rs.last_read_at
      }));

    return {
      id: m.id,
      group_id: m.group_id,
      sender_id: m.sender_id,
      message_content: m.is_unsent ? '' : m.message_content,
      attachment: m.is_unsent ? null : m.attachment,
      created_at: m.created_at,
      is_edited: m.is_edited,
      edited_at: m.edited_at,
      is_unsent: m.is_unsent,
      unsent_at: m.unsent_at,
      read_by: readBy,
      sender: {
        id: m.sender.id,
        name: `${cleanUserName(m.sender.firstname)} ${cleanUserName(m.sender.lastname)}`.trim(),
        avatar: m.sender.avatar,
        role: m.sender.role?.name || 'Staff'
      }
    };
  });
}

export async function sendGroupMessage(groupId: number | string, senderId: number | string, content: string, attachmentUrl?: string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);
  await assertGroupMember(gid, uid);
  const cleanContent = (content || '').trim();
  if (!cleanContent && !attachmentUrl) {
    throw new Error('Message cannot be empty');
  }

  const [msg] = await Promise.all([
    prisma.groupMessage.create({
      data: {
        group_id: gid,
        sender_id: uid,
        message_content: content,
        attachment: attachmentUrl || null,
        created_at: new Date()
      },
      include: {
        sender: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            avatar: true,
            role: { select: { name: true } }
          }
        }
      }
    }),
    prisma.chatGroup.update({
      where: { id: gid },
      data: { last_message_at: new Date() }
    })
  ]);

  const { displayName, position } = parseUserInfo(msg.sender.firstname, msg.sender.lastname, msg.sender.role?.name);

  const formatted = {
    id: msg.id,
    group_id: msg.group_id,
    sender_id: msg.sender_id,
    message_content: msg.message_content,
    attachment: msg.attachment,
    created_at: msg.created_at,
    sender: {
      id: msg.sender.id,
      name: displayName,
      avatar: msg.sender.avatar,
      role: position
    }
  };

  try {
    await pusherServer.trigger(`private-group-${gid}`, 'message:created', formatted);
  } catch (e) {
    console.error('Pusher trigger error:', e);
  }

  // Send FCM push notification to all group members except sender (fire-and-forget)
  try {
    const group = await prisma.chatGroup.findUnique({
      where: { id: gid },
      select: { name: true, group_members: { select: { user_id: true } } }
    })
    if (group) {
      const receiverIds = group.group_members
        .map((m: { user_id: number }) => m.user_id)
        .filter((id: number) => id !== uid)
      if (receiverIds.length > 0) {
        const preview = attachmentUrl && !content ? '📎 Attachment' : content
        notifyChatMessage({
          userIds: receiverIds,
          senderName: displayName,
          messagePreview: preview,
          chatLink: `/chat`,
          isGroup: true,
          groupName: group.name,
        }).catch(() => {}) // non-blocking
      }
    }
  } catch (_) {}

  return formatted;
}

export async function markGroupAsRead(groupId: number | string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);
  await assertGroupMember(gid, uid);

  const now = new Date();
  await prisma.user_group_read_status.upsert({
    where: {
      group_id_user_id: {
        group_id: gid,
        user_id: uid
      }
    },
    update: { last_read_at: now },
    create: {
      group_id: gid,
      user_id: uid,
      last_read_at: now
    }
  });

  try {
    const reader = await prisma.user.findUnique({
      where: { id: uid },
      select: { id: true, firstname: true, lastname: true, avatar: true }
    });
    if (reader) {
      await pusherServer.trigger(`private-group-${gid}`, 'group:read', {
        groupId: gid,
        userId: uid,
        name: `${cleanUserName(reader.firstname)} ${cleanUserName(reader.lastname)}`.trim(),
        avatar: reader.avatar,
        lastReadAt: now.toISOString(),
      });
    }
  } catch {}

  return { success: true };
}

export async function getActiveUsersForGroup() {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  const users = await prisma.user.findMany({
    where: {
      id: { not: uid },
      status: { not: 'resign' }
    },
    select: {
      id: true,
      firstname: true,
      lastname: true,
      avatar: true,
      email: true,
      role: { select: { name: true } }
    },
    orderBy: { firstname: 'asc' }
  });

  return users.map(u => {
    const { displayName, position, initials } = parseUserInfo(u.firstname, u.lastname, u.role?.name)
    return {
      id: u.id,
      name: displayName,
      email: u.email,
      avatar: u.avatar,
      role: position,
      position,
      initials
    }
  });
}

export async function triggerGroupTyping(groupId: number | string, senderName: string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);
  await assertGroupMember(gid, uid);

  await pusherServer.trigger(`private-group-${gid}`, 'typing', { groupId: gid, senderId: uid, senderName });
  return { success: true };
}

// ─── Group Management ──────────────────────────────────────────────────────────

export async function updateChatGroup(
  groupId: number | string,
  name: string,
  description?: string,
  avatar?: string | null
) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);

  await assertGroupAdmin(gid, uid);

  const updated = await prisma.chatGroup.update({
    where: { id: gid },
    data: {
      name: name.trim(),
      description: description?.trim() || null,
      ...(avatar !== undefined ? { avatar } : {}),
    }
  });

  // Notify group members via Pusher
  try {
    await pusherServer.trigger(`private-group-${gid}`, 'group:updated', {
      groupId: gid,
      name: updated.name,
      description: updated.description,
      avatar: updated.avatar,
    });
  } catch {}

  return JSON.parse(JSON.stringify(updated));
}

export async function addGroupMembers(
  groupId: number | string,
  memberIds: (number | string)[]
) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);

  // Force-convert all memberIds to Int to avoid "Expected Int, provided String"
  const memberIntIds = memberIds.map((id) => (typeof id === 'string' ? parseInt(id, 10) : Number(id)));

  await assertGroupAdmin(gid, uid);

  // Filter out already-existing members
  const existing = await prisma.group_members.findMany({
    where: { group_id: gid, user_id: { in: memberIntIds } },
    select: { user_id: true }
  });
  const existingIds = new Set(existing.map((e) => e.user_id));
  const newIds = memberIntIds.filter((id) => !existingIds.has(id));

  if (newIds.length > 0) {
    await prisma.group_members.createMany({
      data: newIds.map((id) => ({
        group_id: gid,
        user_id: id,
        is_admin: false,
        date_joined: new Date(),
      }))
    });

    // Notify new members
    for (const id of newIds) {
      try {
        await pusherServer.trigger(`private-user-${id}`, 'group:created', { groupId: gid });
      } catch {}
    }

    // System message
    try {
      await prisma.groupMessage.create({
        data: {
          group_id: gid,
          sender_id: uid,
          message_content: `${newIds.length} anggota baru telah ditambahkan ke grup.`,
          created_at: new Date(),
        }
      });
    } catch {}
  }

  // Return updated member list
  return await _getGroupMembers(gid);
}

export async function removeGroupMember(
  groupId: number | string,
  targetUserId: number
) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);

  await assertGroupAdmin(gid, uid);
  if (targetUserId === uid) throw new Error('Anda tidak dapat mengeluarkan diri sendiri');

  await prisma.group_members.deleteMany({
    where: { group_id: gid, user_id: targetUserId }
  });

  // Notify removed user
  try {
    await pusherServer.trigger(`private-user-${targetUserId}`, 'group:removed', { groupId: gid });
  } catch {}

  // System message
  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { firstname: true, lastname: true }
    });
    const targetName = targetUser
      ? `${cleanUserName(targetUser.firstname)} ${cleanUserName(targetUser.lastname)}`.trim()
      : 'Seorang anggota';
    await prisma.groupMessage.create({
      data: {
        group_id: gid,
        sender_id: uid,
        message_content: `${targetName} telah dikeluarkan dari grup.`,
        created_at: new Date(),
      }
    });
  } catch {}

  return await _getGroupMembers(gid);
}

/** Internal helper: fetch formatted member list for a group */
async function _getGroupMembers(gid: number) {
  const rows = await prisma.group_members.findMany({
    where: { group_id: gid },
    include: {
      users: {
        select: {
          id: true,
          firstname: true,
          lastname: true,
          avatar: true,
          role: { select: { name: true } }
        }
      }
    }
  });

  return rows.map((gm) => {
    const { displayName, position } = parseUserInfo(
      gm.users.firstname,
      gm.users.lastname,
      gm.users.role?.name
    );
    return {
      id: gm.users.id,
      name: displayName,
      avatar: gm.users.avatar,
      isAdmin: !!gm.is_admin,
      role: position,
    };
  });
}

export async function createGroupCallSession(groupId: number, _callerId: number, type: 'voice' | 'video') {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  await assertGroupMember(Number(groupId), uid);
  const roomName = `group-call-${groupId}-${Date.now()}`;

  const [group, callerUser, members] = await Promise.all([
    prisma.chatGroup.findUnique({ where: { id: Number(groupId) }, select: { name: true } }),
    prisma.user.findUnique({
      where: { id: uid },
      select: { firstname: true, lastname: true, avatar: true, role: { select: { name: true } } },
    }),
    prisma.group_members.findMany({
      where: { group_id: Number(groupId) },
      select: { user_id: true },
    }),
  ]);

  const callerInfo = callerUser
    ? parseUserInfo(callerUser.firstname, callerUser.lastname, callerUser.role?.name)
    : { displayName: `${user.firstname || ''} ${user.lastname || ''}`.trim() || 'User', position: '' };
  const receiverIds = members.map((m: any) => m.user_id).filter((id: number) => id !== uid);

  await Promise.allSettled(
    receiverIds.map((rid: number) =>
      pusherServer.trigger(`private-user-${rid}`, 'call:incoming', {
        id: groupId,
        room_name: roomName,
        type,
        callerId: uid,
        callerName: callerInfo.displayName,
        callerAvatar: callerUser?.avatar || null,
        callerDepartment: group?.name || callerInfo.position || 'Group Call',
        isGroup: true,
        groupName: group?.name || 'Group Call',
      })
    )
  );

  // Trigger Web Push Notification to all group members
  if (receiverIds.length > 0) {
    notifyIncomingCall({
      recipientUserIds: receiverIds,
      callerName: callerInfo.displayName,
      callType: type,
      roomName,
      isGroup: true,
      groupName: group?.name,
    }).catch((err: any) => console.error('Group push call notification error:', err));
  }

  return {
    room_name: roomName,
    type,
    recipientName: group?.name || 'Group Call',
    recipientDepartment: `${members.length} members`,
  };
}

// ─── Message Management (Edit / Unsend / Delete) & Thread Lifecycle ───────────

export async function editChatMessage(input: {
  messageId: number;
  type: 'thread' | 'group';
  content: string;
}) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const cleanContent = (input.content || '').trim();
  if (!cleanContent) {
    return { success: false, error: 'Pesan tidak boleh kosong' };
  }

  try {
    if (input.type === 'group') {
      const existing = await prisma.groupMessage.findUnique({
        where: { id: Number(input.messageId) },
      });
      if (!existing || existing.is_deleted) {
        return { success: false, error: 'Pesan tidak ditemukan' };
      }
      await assertGroupMember(existing.group_id, uid);
      if (existing.sender_id !== uid) {
        return { success: false, error: 'Anda tidak memiliki izin mengedit pesan ini' };
      }
      if (existing.is_unsent) {
        return { success: false, error: 'Pesan yang sudah ditarik tidak dapat diedit' };
      }

      const updated = await prisma.groupMessage.update({
        where: { id: existing.id },
        data: {
          message_content: cleanContent,
          is_edited: true,
          edited_at: new Date(),
        },
      });

      const payload = {
        id: updated.id,
        group_id: updated.group_id,
        type: 'group',
        message_content: updated.message_content,
        is_edited: true,
        edited_at: updated.edited_at,
      };
      await pusherServer.trigger(`private-group-${existing.group_id}`, 'message:updated', payload).catch(() => {});
      return { success: true, data: payload };
    }

    const existing = await prisma.chatMessage.findUnique({
      where: { id: Number(input.messageId) },
      include: { thread: { select: { user1_id: true, user2_id: true, status: true } } },
    });
    if (!existing || existing.is_deleted) {
      return { success: false, error: 'Pesan tidak ditemukan' };
    }
    if (existing.thread.user1_id !== uid && existing.thread.user2_id !== uid) {
      return { success: false, error: 'Unauthorized' };
    }
    if (existing.sender_id !== uid) {
      return { success: false, error: 'Anda tidak memiliki izin mengedit pesan ini' };
    }
    if (existing.is_unsent) {
      return { success: false, error: 'Pesan yang sudah ditarik tidak dapat diedit' };
    }
    if (existing.thread.status === 'ended') {
      return { success: false, error: 'Percakapan telah diakhiri' };
    }

    const updated = await prisma.chatMessage.update({
      where: { id: existing.id },
      data: {
        message_content: cleanContent,
        is_edited: true,
        edited_at: new Date(),
      },
    });

    const receiverId = existing.thread.user1_id === uid ? existing.thread.user2_id : existing.thread.user1_id;
    const payload = {
      id: updated.id,
      thread_id: updated.thread_id,
      type: 'thread',
      message_content: updated.message_content,
      is_edited: true,
      edited_at: updated.edited_at,
    };

    await Promise.allSettled([
      pusherServer.trigger(`private-thread-${existing.thread_id}`, 'message:updated', payload),
      pusherServer.trigger(`private-user-${receiverId}`, 'chat:message-updated', payload),
    ]);

    return { success: true, data: payload };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal mengedit pesan' };
  }
}

export async function unsendChatMessage(input: {
  messageId: number;
  type: 'thread' | 'group';
}) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  try {
    if (input.type === 'group') {
      const existing = await prisma.groupMessage.findUnique({
        where: { id: Number(input.messageId) },
      });
      if (!existing || existing.is_deleted) {
        return { success: false, error: 'Pesan tidak ditemukan' };
      }
      await assertGroupMember(existing.group_id, uid);
      if (existing.sender_id !== uid) {
        return { success: false, error: 'Anda hanya dapat menarik pesan milik sendiri' };
      }

      const updated = await prisma.groupMessage.update({
        where: { id: existing.id },
        data: {
          is_unsent: true,
          unsent_at: new Date(),
          message_content: '',
          attachment: null,
        },
      });

      const payload = {
        id: updated.id,
        group_id: updated.group_id,
        type: 'group',
        is_unsent: true,
        unsent_at: updated.unsent_at,
      };
      await pusherServer.trigger(`private-group-${existing.group_id}`, 'message:unsent', payload).catch(() => {});
      return { success: true, data: payload };
    }

    const existing = await prisma.chatMessage.findUnique({
      where: { id: Number(input.messageId) },
      include: { thread: { select: { user1_id: true, user2_id: true } } },
    });
    if (!existing || existing.is_deleted) {
      return { success: false, error: 'Pesan tidak ditemukan' };
    }
    if (existing.thread.user1_id !== uid && existing.thread.user2_id !== uid) {
      return { success: false, error: 'Unauthorized' };
    }
    if (existing.sender_id !== uid) {
      return { success: false, error: 'Anda hanya dapat menarik pesan milik sendiri' };
    }

    const updated = await prisma.chatMessage.update({
      where: { id: existing.id },
      data: {
        is_unsent: true,
        unsent_at: new Date(),
        message_content: '',
        attachment: null,
      },
    });

    const receiverId = existing.thread.user1_id === uid ? existing.thread.user2_id : existing.thread.user1_id;
    const payload = {
      id: updated.id,
      thread_id: updated.thread_id,
      type: 'thread',
      is_unsent: true,
      unsent_at: updated.unsent_at,
    };

    await Promise.allSettled([
      pusherServer.trigger(`private-thread-${existing.thread_id}`, 'message:unsent', payload),
      pusherServer.trigger(`private-user-${receiverId}`, 'chat:message-unsent', payload),
    ]);

    return { success: true, data: payload };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal menarik pesan' };
  }
}

export async function deleteChatMessage(input: {
  messageId: number;
  type: 'thread' | 'group';
}) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  try {
    if (input.type === 'group') {
      const existing = await prisma.groupMessage.findUnique({
        where: { id: Number(input.messageId) },
      });
      if (!existing || existing.is_deleted) {
        return { success: false, error: 'Pesan tidak ditemukan' };
      }
      await assertGroupMember(existing.group_id, uid);
      if (existing.sender_id !== uid) {
        return { success: false, error: 'Anda hanya dapat menghapus pesan milik sendiri' };
      }

      await prisma.groupMessage.update({
        where: { id: existing.id },
        data: { is_deleted: true, deleted_at: new Date() },
      });

      const payload = { id: existing.id, group_id: existing.group_id, type: 'group' };
      await pusherServer.trigger(`private-group-${existing.group_id}`, 'message:deleted', payload).catch(() => {});
      return { success: true, data: payload };
    }

    const existing = await prisma.chatMessage.findUnique({
      where: { id: Number(input.messageId) },
      include: { thread: { select: { user1_id: true, user2_id: true } } },
    });
    if (!existing || existing.is_deleted) {
      return { success: false, error: 'Pesan tidak ditemukan' };
    }
    if (existing.thread.user1_id !== uid && existing.thread.user2_id !== uid) {
      return { success: false, error: 'Unauthorized' };
    }
    if (existing.sender_id !== uid) {
      return { success: false, error: 'Anda hanya dapat menghapus pesan milik sendiri' };
    }

    await prisma.chatMessage.update({
      where: { id: existing.id },
      data: { is_deleted: true, deleted_at: new Date() },
    });

    const receiverId = existing.thread.user1_id === uid ? existing.thread.user2_id : existing.thread.user1_id;
    const payload = { id: existing.id, thread_id: existing.thread_id, type: 'thread' };

    await Promise.allSettled([
      pusherServer.trigger(`private-thread-${existing.thread_id}`, 'message:deleted', payload),
      pusherServer.trigger(`private-user-${receiverId}`, 'chat:message-deleted', payload),
    ]);

    return { success: true, data: payload };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal menghapus pesan' };
  }
}

export async function deleteChatGroup(groupId: number | string) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);

  try {
    await assertGroupAdmin(gid, uid);

    const members = await prisma.group_members.findMany({
      where: { group_id: gid },
      select: { user_id: true }
    });

    await prisma.$transaction(async (tx) => {
      await tx.user_group_read_status.deleteMany({ where: { group_id: gid } });
      await tx.groupMessage.deleteMany({ where: { group_id: gid } });
      await tx.group_members.deleteMany({ where: { group_id: gid } });
      await tx.chatGroup.delete({ where: { id: gid } });
    });

    await Promise.allSettled(
      members.map((m) =>
        pusherServer.trigger(`private-user-${m.user_id}`, 'group:deleted', { groupId: gid })
      )
    );

    return { success: true, groupId: gid };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal menghapus grup' };
  }
}

export async function togglePinConversation(input: { type: 'thread' | 'group'; id: number }) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  try {
    if (input.type === 'group') {
      const membership = await prisma.group_members.findFirst({
        where: { group_id: Number(input.id), user_id: uid },
        select: { id: true, is_pinned: true }
      });
      if (!membership) throw new Error('Anda bukan anggota grup ini');

      const nextPinned = !membership.is_pinned;
      await prisma.group_members.update({
        where: { id: membership.id },
        data: { is_pinned: nextPinned }
      });
      return { success: true, isPinned: nextPinned };
    } else {
      const thread = await prisma.chatThread.findUnique({
        where: { id: Number(input.id) },
        select: { id: true, user1_id: true, user2_id: true, user1_pinned: true, user2_pinned: true }
      });
      if (!thread || (thread.user1_id !== uid && thread.user2_id !== uid)) {
        throw new Error('Percakapan tidak ditemukan');
      }
      const isUser1 = thread.user1_id === uid;
      const nextPinned = isUser1 ? !thread.user1_pinned : !thread.user2_pinned;
      await prisma.chatThread.update({
        where: { id: thread.id },
        data: isUser1 ? { user1_pinned: nextPinned } : { user2_pinned: nextPinned }
      });
      return { success: true, isPinned: nextPinned };
    }
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal mengubah pin percakapan' };
  }
}

export async function endChatThread(threadId: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  try {
    const thread = await assertThreadParticipant(Number(threadId), uid);

    await prisma.$transaction(async (tx) => {
      await tx.chatMessage.deleteMany({ where: { thread_id: thread.id } });
      await tx.call.deleteMany({ where: { thread_id: thread.id } });
      await tx.chatThread.delete({ where: { id: thread.id } });
    });

    const payload = { threadId: thread.id };

    await Promise.allSettled([
      pusherServer.trigger(`private-thread-${thread.id}`, 'thread:deleted', payload),
      pusherServer.trigger(`private-user-${thread.user1_id}`, 'chat:thread-deleted', payload),
      pusherServer.trigger(`private-user-${thread.user2_id}`, 'chat:thread-deleted', payload),
    ]);

    return { success: true, data: payload };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal mengakhiri dan menghapus percakapan' };
  }
}

export async function reopenChatThread(threadId: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  try {
    const thread = await assertThreadParticipant(Number(threadId), uid);
    const updated = await prisma.chatThread.update({
      where: { id: thread.id },
      data: {
        status: 'active',
        ended_by: null,
        ended_at: null,
      },
    });

    const payload = {
      threadId: updated.id,
      status: 'active',
      endedBy: null,
      endedAt: null,
    };

    await Promise.allSettled([
      pusherServer.trigger(`private-thread-${thread.id}`, 'thread:status', payload),
      pusherServer.trigger(`private-user-${thread.user1_id}`, 'chat:thread-status', payload),
      pusherServer.trigger(`private-user-${thread.user2_id}`, 'chat:thread-status', payload),
    ]);

    return { success: true, data: payload };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal membuka kembali percakapan' };
  }
}
