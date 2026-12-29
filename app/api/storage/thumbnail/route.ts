import { NextResponse } from 'next/server'
import { getUserSession } from '@/lib/auth/authorization'
import { checkAccess } from '@/lib/file-auth'
import { getFileStream } from '@/lib/storage'
import { getValidAccessToken } from '@/lib/storage/gdrive'
import prisma from '@/lib/prisma'
import { Readable } from 'stream'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const user = await getUserSession()
    if (!user || !user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const uid = Number(user.id)

    const { searchParams } = new URL(req.url)
    const key = searchParams.get('key')
    const sizeParam = Number(searchParams.get('size') || '480')
    const thumbSize = Number.isFinite(sizeParam) && sizeParam >= 100 && sizeParam <= 1600 ? Math.round(sizeParam) : 480

    if (!key || key.includes('..') || key.includes('\0') || key.startsWith('/') || key.startsWith('\\')) {
      return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 })
    }

    const matchingFiles = await prisma.file.findMany({
      where: { storage_key: key, deleted_at: null },
      orderBy: [{ id: 'asc' }],
    })

    let fileRecord = matchingFiles.find((f) => f.owner_id === uid) || null
    if (!fileRecord) {
      for (const candidate of matchingFiles) {
        if (await checkAccess(uid, candidate.id, 'file', 'viewer')) {
          fileRecord = candidate
          break
        }
      }
    }

    if (!fileRecord) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (key.startsWith('gdrive:')) {
      const fileId = key.replace('gdrive:', '')
      const accessToken = await getValidAccessToken()
      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=thumbnailLink,hasThumbnail`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      )
      if (!metaRes.ok) {
        return NextResponse.json({ error: 'Thumbnail unavailable' }, { status: 404 })
      }
      const meta = await metaRes.json()
      const rawThumb: string | undefined = meta?.thumbnailLink
      if (!rawThumb) {
        return NextResponse.json({ error: 'No thumbnail for this file' }, { status: 404 })
      }

      const sizedThumb = rawThumb.replace(/=s\d+$/, `=s${thumbSize}`)
      let thumbRes = await fetch(sizedThumb, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!thumbRes.ok) {
        thumbRes = await fetch(sizedThumb)
      }
      if (!thumbRes.ok || !thumbRes.body) {
        return NextResponse.json({ error: 'Failed to fetch thumbnail' }, { status: 404 })
      }

      const contentType = thumbRes.headers.get('content-type') || 'image/jpeg'
      return new NextResponse(thumbRes.body as any, {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=86400, stale-while-revalidate=604800',
        },
      })
    }

    // Local / MinIO fallback for standard web image formats
    const mime = (fileRecord.mime_type || '').toLowerCase()
    if (!mime.startsWith('image/') || mime.includes('heic') || mime.includes('heif')) {
      return NextResponse.json({ error: 'No thumbnail for this file' }, { status: 404 })
    }

    const stream = (await getFileStream(key, mime)) as any
    const body = stream && typeof stream.read === 'function' ? Readable.toWeb(stream) : stream
    return new NextResponse(body as any, {
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'private, max-age=86400',
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Thumbnail error' }, { status: 500 })
  }
}
