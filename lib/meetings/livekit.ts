import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
  WebhookReceiver,
  type WebhookEvent,
} from 'livekit-server-sdk'

export type MeetingRole = 'HOST' | 'CO_HOST' | 'PARTICIPANT' | 'GUEST'

export interface MeetingTokenOptions {
  roomName: string
  identity: string
  name: string
  role: MeetingRole
  participantType: 'INTERNAL' | 'GUEST'
  participantId?: number | null
  allowCamera?: boolean
  allowMicrophone?: boolean
  allowScreenSharing?: boolean
  allowChat?: boolean
  ttl?: string
}

function getLiveKitEnv() {
  const apiKey = process.env.LIVEKIT_API_KEY
  const apiSecret = process.env.LIVEKIT_API_SECRET
  const wsUrl = process.env.LIVEKIT_URL

  if (!apiKey || !apiSecret || !wsUrl) {
    return null
  }

  // RoomServiceClient requires http(s):// URL
  const httpUrl = wsUrl.startsWith('wss://')
    ? wsUrl.replace('wss://', 'https://')
    : wsUrl.startsWith('ws://')
      ? wsUrl.replace('ws://', 'http://')
      : wsUrl

  return { apiKey, apiSecret, wsUrl, httpUrl }
}

export function isLiveKitConfigured(): boolean {
  return !!getLiveKitEnv()
}

export function getLiveKitServerUrl(): string | null {
  return process.env.LIVEKIT_URL || null
}

/**
 * Generate a short-lived, server-only LiveKit AccessToken with role-based grants.
 */
export async function createMeetingAccessToken(opts: MeetingTokenOptions): Promise<{
  token: string
  serverUrl: string
}> {
  const env = getLiveKitEnv()
  if (!env) {
    throw new Error('LiveKit credentials are not configured on the server')
  }

  const isModerator = opts.role === 'HOST' || opts.role === 'CO_HOST'
  const canMic = isModerator ? true : (opts.allowMicrophone ?? true)
  const canCam = isModerator ? true : (opts.allowCamera ?? true)
  const canScreen = isModerator ? true : (opts.allowScreenSharing ?? true)
  const canChat = isModerator ? true : (opts.allowChat ?? true)

  const canPublishSources: TrackSource[] = []
  if (canMic) canPublishSources.push(TrackSource.MICROPHONE)
  if (canCam) canPublishSources.push(TrackSource.CAMERA)
  if (canScreen) {
    canPublishSources.push(TrackSource.SCREEN_SHARE)
    canPublishSources.push(TrackSource.SCREEN_SHARE_AUDIO)
  }

  const at = new AccessToken(env.apiKey, env.apiSecret, {
    identity: opts.identity,
    name: opts.name,
    ttl: opts.ttl || '4h',
    metadata: JSON.stringify({
      role: opts.role,
      participantType: opts.participantType,
      participantId: opts.participantId ?? null,
    }),
  })

  at.addGrant({
    roomJoin: true,
    room: opts.roomName,
    canSubscribe: true,
    canPublish: canPublishSources.length > 0,
    canPublishSources,
    canPublishData: canChat,
    roomAdmin: isModerator,
    canUpdateOwnMetadata: true,
  })

  const token = await at.toJwt()
  return { token, serverUrl: env.wsUrl }
}

/**
 * Return a LiveKit RoomServiceClient for server-side moderation (mute, kick, end room).
 */
export function getRoomServiceClient(): RoomServiceClient | null {
  const env = getLiveKitEnv()
  if (!env) return null
  return new RoomServiceClient(env.httpUrl, env.apiKey, env.apiSecret)
}

/**
 * Mute a specific participant's audio/video track(s) in a LiveKit room.
 */
export async function muteLiveKitParticipant(
  roomName: string,
  participantIdentity: string,
  muted = true
): Promise<void> {
  const client = getRoomServiceClient()
  if (!client) return
  try {
    const participant = await client.getParticipant(roomName, participantIdentity)
    for (const track of participant.tracks) {
      if (track.type === 0 /* AUDIO */ && track.sid) {
        await client.mutePublishedTrack(roomName, participantIdentity, track.sid, muted)
      }
    }
  } catch (err) {
    console.warn('[LiveKit] muteLiveKitParticipant skipped:', err)
  }
}

/**
 * Remove (kick) a participant from a LiveKit room.
 */
export async function removeLiveKitParticipant(
  roomName: string,
  participantIdentity: string
): Promise<void> {
  const client = getRoomServiceClient()
  if (!client) return
  try {
    await client.removeParticipant(roomName, participantIdentity)
  } catch (err) {
    console.warn('[LiveKit] removeLiveKitParticipant skipped:', err)
  }
}

/**
 * Close/delete a LiveKit room when a meeting is ended by the host.
 */
export async function deleteLiveKitRoom(roomName: string): Promise<void> {
  const client = getRoomServiceClient()
  if (!client) return
  try {
    await client.deleteRoom(roomName)
  } catch (err) {
    console.warn('[LiveKit] deleteLiveKitRoom skipped:', err)
  }
}

/**
 * Verify and parse a LiveKit webhook payload using LIVEKIT_API_KEY and LIVEKIT_API_SECRET.
 */
export async function receiveLiveKitWebhook(
  rawBody: string,
  authHeader: string | null
): Promise<WebhookEvent> {
  const env = getLiveKitEnv()
  if (!env) {
    throw new Error('LiveKit credentials are not configured')
  }
  const receiver = new WebhookReceiver(env.apiKey, env.apiSecret)
  return receiver.receive(rawBody, authHeader || undefined)
}
