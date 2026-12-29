import { NextResponse } from 'next/server'
import { getFileStream } from '@/lib/storage'
import { resolveGDriveExportMeta } from '@/lib/storage/gdrive'
import { getUserSession } from '@/lib/auth/authorization'
import { checkAccess } from '@/lib/file-auth'
import prisma from '@/lib/prisma'
import { Readable } from 'stream'

export async function GET(req: Request) {
  try {
    // 1. Enforce Authentication
    const user = await getUserSession()
    if (!user || !user.id) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required to access storage' }, { status: 401 })
    }
    const uid = Number(user.id)

    // 2. Extract and Validate Key
    const { searchParams } = new URL(req.url)
    const key = searchParams.get('key')
    const nameParam = searchParams.get('name')
    const typeParam = searchParams.get('type')

    if (!key) {
      return NextResponse.json({ error: 'Key is required' }, { status: 400 })
    }

    // Path Traversal Mitigation: Reject dangerous directory traversal characters
    if (key.includes('..') || key.includes('\0') || key.startsWith('/') || key.startsWith('\\')) {
      console.warn(`[Storage Security] Path traversal attempt blocked for user ${uid}: ${key}`)
      return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 })
    }

    // 3. Database Metadata & RBAC / ACL Verification
    let authorized = false
    let resolvedFilename = nameParam || 'file'
    let resolvedMimeType = typeParam || 'application/octet-stream'

    // Check File Manager records (prefer current user's own record, then shared records)
    const matchingFiles = await prisma.file.findMany({
      where: {
        storage_key: key,
        deleted_at: null,
      },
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

    if (matchingFiles.length > 0) {
      if (!fileRecord) {
        console.warn(`[Storage Security] Forbidden access attempt by user ${uid} to key ${key}`)
        return NextResponse.json({ error: 'Forbidden: You do not have permission to access this file' }, { status: 403 })
      }
      authorized = true
      resolvedFilename = fileRecord.original_name || fileRecord.name || resolvedFilename
      resolvedMimeType = fileRecord.mime_type || resolvedMimeType
    } else {
      // Check if key is associated with task attachments
      const taskAttachment = await prisma.task_attachments.findFirst({
        where: {
          file_url: { contains: key },
        },
      })

      if (taskAttachment) {
        authorized = true
        resolvedFilename = taskAttachment.file_name || resolvedFilename
      }
    }

    if (!authorized) {
      // File not found in active records or unauthorized
      return NextResponse.json({ error: 'File not found or access denied' }, { status: 404 })
    }

    // 4. Stream File Safely (with Google Workspace export support)
    const exportMeta = key.startsWith('gdrive:') ? resolveGDriveExportMeta(resolvedMimeType) : null
    const stream = (await getFileStream(key, resolvedMimeType)) as any
    const responseBody = stream && typeof stream.read === 'function' ? Readable.toWeb(stream) : stream

    if (exportMeta?.isWorkspaceDoc) {
      resolvedMimeType = exportMeta.exportMimeType
      if (!resolvedFilename.toLowerCase().endsWith(exportMeta.exportExt)) {
        resolvedFilename = `${resolvedFilename}${exportMeta.exportExt}`
      }
    }

    // Sanitize filename for Content-Disposition header
    const sanitizedFilename = encodeURIComponent(resolvedFilename.replace(/[\r\n"']/g, '_'))

    const headers = new Headers()
    headers.set('Content-Type', resolvedMimeType)
    headers.set('Content-Disposition', `inline; filename*=UTF-8''${sanitizedFilename}`)
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Cache-Control', 'private, max-age=1800, stale-while-revalidate=3600')

    return new NextResponse(responseBody as any, { headers })
  } catch (error: any) {
    console.error('[Storage Error] Error serving file:', error?.message || error)
    return NextResponse.json({ error: 'Failed to retrieve storage file' }, { status: 500 })
  }
}
