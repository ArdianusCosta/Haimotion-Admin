import { NextResponse } from 'next/server'
import { requireAuth, requirePermission } from '@/lib/auth/authorization'
import { importFinanceFiles, type UploadedFinanceFile } from '@/lib/finance-importer'
import { logActivity } from '@/lib/activity-log'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'finance.create')

    const formData = await request.formData()
    const rawFiles = formData.getAll('files')
    const resetBeforeImport = formData.get('resetBeforeImport') === 'true'
    const excludeRaw = String(formData.get('excludeKeywords') || '')
    const excludeKeywords = excludeRaw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (!rawFiles || rawFiles.length === 0) {
      return NextResponse.json(
        { error: 'Pilih minimal satu file (.zip, .csv, atau .xlsx) untuk diimpor.' },
        { status: 400 }
      )
    }

    const uploadedFiles: UploadedFinanceFile[] = []
    for (const item of rawFiles) {
      if (item instanceof File && item.size > 0) {
        const arrayBuf = await item.arrayBuffer()
        uploadedFiles.push({
          name: item.name,
          buffer: Buffer.from(arrayBuf),
        })
      }
    }

    if (uploadedFiles.length === 0) {
      return NextResponse.json({ error: 'File unggahan kosong.' }, { status: 400 })
    }

    const actorId = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id
    const summary = await importFinanceFiles(uploadedFiles, {
      resetBeforeImport,
      excludeKeywords,
      actorId: Number.isFinite(actorId) ? actorId : null,
    })

    await logActivity({
      userId: Number.isFinite(actorId) ? actorId : 0,
      activityType: 'create',
      description: `Impor data finance (${summary.filesProcessed.join(', ')}) — Reset: ${summary.resetPerformed ? 'Ya' : 'Tidak'}, Slip Gaji dipertahankan: ${summary.payrollPreservedCount}`,
    }).catch(() => {})

    return NextResponse.json({ success: true, summary })
  } catch (error: any) {
    const message = error?.message || 'Gagal mengimpor data finance.'
    const status = message.toLowerCase().includes('unauthorized')
      ? 401
      : message.toLowerCase().includes('forbidden') || message.toLowerCase().includes('permission')
        ? 403
        : 500
    return NextResponse.json({ error: message }, { status })
  }
}
