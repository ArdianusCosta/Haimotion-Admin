'use server'

import prisma from '@/lib/prisma'
import { pusherServer } from '@/lib/pusher'
import { requireAuth, requirePermission } from '@/lib/auth/authorization'
import { cleanUserName, parseUserInfo } from '@/lib/utils'
import { notifyChatMessage, notifyIncomingCall } from '@/app/actions/notifications'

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
        isAdmin: !!gm.is_admin,
        role: position
      }
    });

    return {
      id: group.id,
      key: `group-${group.id}`,
      type: 'group' as const,
      name: group.name,
      initials,
      avatar: (group as any).avatar || null,
      preview,
      time: lastMsg?.created_at || group.last_message_at || group.date_created,
      groupId: group.id,
      description: group.description,
      memberCount: group.group_members.length,
      members,
      createdBy: group.created_by,
      unreadCount: 0
    }
  });

  // Combine and sort by newest activity
  const allConversations = [...formattedThreads, ...formattedGroups];
  allConversations.sort((a, b) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime());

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

export async function createCallSession(threadId: number, callerId: number, type: 'voice' | 'video') {
  try {
    const user = await requireAuth();
    const roomName = `room-${threadId}-${Date.now()}`
    
    const call = await prisma.call.create({
      data: {
        thread_id: threadId,
        caller_id: callerId,
        room_name: roomName,
        type: type,
        status: 'initiated',
        started_at: new Date(),
      }
    })

    const thread = await prisma.chatThread.findUnique({ where: { id: threadId } })
    if (thread) {
      const otherUserId = thread.user1_id === callerId ? thread.user2_id : thread.user1_id
      const callerName = `${user.firstname} ${user.lastname || ''}`.trim()
      // 1. Notify the other user globally via Pusher WebSocket (if browser tab is active)
      await pusherServer.trigger(`private-user-${otherUserId}`, 'call:incoming', {
        ...call,
        caller_id: callerId,
        callerName
      })

      // 2. Trigger Web Push Notification via FCM / Service Worker (even if browser tab is closed/mobile locked)
      notifyIncomingCall({
        recipientUserIds: [otherUserId],
        callerName,
        callType: type,
        roomName,
        isGroup: false
      }).catch((err: any) => console.error('Push call notification error:', err))
    }

    return JSON.parse(JSON.stringify(call))
  } catch (error) {
    console.error("Error in createCallSession:", error);
    throw new Error("Failed to create call session: " + (error instanceof Error ? error.message : "Unknown error"));
  }
}

export async function endCallSession(roomName: string, durationSeconds: number) {
  const user = await requireAuth();
  const call = await prisma.call.findUnique({ where: { room_name: roomName } })
  if (!call) return null

  // Idempotency guard: if already ended, don't double-trigger Pusher events
  if (call.status === 'ended') return JSON.parse(JSON.stringify(call))

  const updatedCall = await prisma.call.update({
    where: { room_name: roomName },
    data: {
      status: 'ended',
      ended_at: new Date(),
      duration: durationSeconds,
    }
  })

  // Update history in chat
  await pusherServer.trigger(`private-thread-${call.thread_id}`, 'message:created', {
    id: `call-${call.id}`,
    is_call: true,
    type: call.type,
    duration: durationSeconds,
    created_at: new Date()
  })

  // Global event to force end the call UI for everyone in the thread
  const thread = await prisma.chatThread.findUnique({ where: { id: call.thread_id } })
  if (thread) {
    await pusherServer.trigger(`private-user-${thread.user1_id}`, 'call:ended', { roomName })
    await pusherServer.trigger(`private-user-${thread.user2_id}`, 'call:ended', { roomName })
  }

  return JSON.parse(JSON.stringify(updatedCall))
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

  const messages = await prisma.groupMessage.findMany({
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
  });

  return messages.map(m => ({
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
    sender: {
      id: m.sender.id,
      name: `${cleanUserName(m.sender.firstname)} ${cleanUserName(m.sender.lastname)}`.trim(),
      avatar: m.sender.avatar,
      role: m.sender.role?.name || 'Staff'
    }
  }));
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

  await prisma.user_group_read_status.upsert({
    where: {
      group_id_user_id: {
        group_id: gid,
        user_id: uid
      }
    },
    update: { last_read_at: new Date() },
    create: {
      group_id: gid,
      user_id: uid,
      last_read_at: new Date()
    }
  });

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
  avatar?: string
) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);
  const gid = typeof groupId === 'string' ? parseInt(groupId, 10) : Number(groupId);

  // Only admins can update
  const membership = await prisma.group_members.findFirst({
    where: { group_id: gid, user_id: uid, is_admin: true }
  });
  if (!membership) throw new Error('Hanya admin grup yang dapat mengedit profil grup');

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
      avatar: (updated as any).avatar,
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

  // Only admins can add members
  const membership = await prisma.group_members.findFirst({
    where: { group_id: gid, user_id: uid, is_admin: true }
  });
  if (!membership) throw new Error('Hanya admin grup yang dapat menambahkan anggota');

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

  // Only admins can remove members (and can't remove themselves)
  const membership = await prisma.group_members.findFirst({
    where: { group_id: gid, user_id: uid, is_admin: true }
  });
  if (!membership) throw new Error('Hanya admin grup yang dapat mengeluarkan anggota');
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

export async function createGroupCallSession(groupId: number, callerId: number, type: 'voice' | 'video') {
  const user = await requireAuth();
  const roomName = `group-call-${groupId}-${Date.now()}`;

  // Get all group members
  const members = await prisma.group_members.findMany({
    where: { group_id: groupId },
    select: { user_id: true }
  });

  const callerName = `${user.firstname} ${user.lastname || ''}`.trim();
  const receiverIds = members.map((m: any) => m.user_id).filter((id: number) => id !== callerId);

  await Promise.allSettled(
    receiverIds.map((uid: number) =>
      pusherServer.trigger(`private-user-${uid}`, 'call:incoming', {
        id: groupId,
        room_name: roomName,
        type,
        callerName,
        isGroup: true
      })
    )
  );

  // Trigger Web Push Notification to all group members
  if (receiverIds.length > 0) {
    notifyIncomingCall({
      recipientUserIds: receiverIds,
      callerName,
      callType: type,
      roomName,
      isGroup: true
    }).catch((err: any) => console.error('Group push call notification error:', err));
  }

  return { room_name: roomName, type };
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

export async function endChatThread(threadId: number) {
  const user = await requireAuth();
  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id);

  try {
    const thread = await assertThreadParticipant(Number(threadId), uid);
    const updated = await prisma.chatThread.update({
      where: { id: thread.id },
      data: {
        status: 'ended',
        ended_by: uid,
        ended_at: new Date(),
      },
    });

    const payload = {
      threadId: updated.id,
      status: 'ended',
      endedBy: uid,
      endedAt: updated.ended_at,
    };

    await Promise.allSettled([
      pusherServer.trigger(`private-thread-${thread.id}`, 'thread:status', payload),
      pusherServer.trigger(`private-user-${thread.user1_id}`, 'chat:thread-status', payload),
      pusherServer.trigger(`private-user-${thread.user2_id}`, 'chat:thread-status', payload),
    ]);

    return { success: true, data: payload };
  } catch (error: any) {
    return { success: false, error: error.message || 'Gagal mengakhiri percakapan' };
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
