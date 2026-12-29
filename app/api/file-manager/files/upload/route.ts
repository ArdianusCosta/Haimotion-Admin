import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { uploadFile, deleteFile } from '@/lib/storage';
import crypto from 'crypto';
import { checkAccess } from '@/lib/file-auth';
import { logActivity } from '@/lib/activity-log';

import { requireAuth } from '@/lib/auth/authorization';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const authUser = await requireAuth().catch(() => null);
    const formData = await req.formData();
    const files = formData.getAll('files') as File[];
    const userIdStr = formData.get('userId') as string;
    const folderIdStr = formData.get('folderId') as string | null;

    const userId = authUser?.id ? Number(authUser.id) : parseInt(userIdStr || '', 10);
    if (!userId || Number.isNaN(userId) || files.length === 0) {
      return NextResponse.json({ error: 'userId and files are required' }, { status: 400 });
    }
    const folderId = folderIdStr ? parseInt(folderIdStr, 10) : null;

    if (folderId) {
      const hasAccess = await checkAccess(userId, folderId, 'folder', 'editor');
      if (!hasAccess) {
        return NextResponse.json({ error: 'Unauthorized to upload to this folder' }, { status: 403 });
      }
    }
    const uploadedFiles = [];

    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const originalName = file.name;
      const mimeType = file.type || 'application/octet-stream';
      const size = file.size;
      const extension = originalName.split('.').pop() || '';
      
      const storageKey = `users/${userId}/${crypto.randomUUID()}-${originalName}`;
      let effectiveStorageKey: string | null = null;
      
      try {
        // Upload using storage adapter (handles Google Drive Resumable/Multipart or MinIO/Local)
        effectiveStorageKey = await uploadFile(buffer, storageKey, size, {
          'Content-Type': mimeType,
          'Original-Name': originalName,
        });

        // Save metadata to database
        const newFile = await prisma.file.create({
          data: {
            name: originalName.slice(0, 255),
            original_name: originalName.slice(0, 255),
            storage_key: (effectiveStorageKey || storageKey).slice(0, 500),
            mime_type: mimeType.slice(0, 100),
            extension: (extension || 'file').slice(0, 50),
            size: BigInt(size),
            folder_id: folderId,
            owner_id: userId,
          }
        });
        
        uploadedFiles.push({
          ...newFile,
          size: newFile.size.toString()
        });
      } catch (uploadOrDbError: any) {
        // Compensation: If file was created in Google Drive or storage, but database creation failed, clean up immediately
        if (effectiveStorageKey) {
          try {
            console.warn(`[Compensation] Deleting orphaned storage file: ${effectiveStorageKey}`);
            await deleteFile(effectiveStorageKey);
          } catch (cleanupErr) {
            console.error('[Compensation] Failed to delete orphaned file:', cleanupErr);
          }
        }
        throw uploadOrDbError;
      }
    }

    if (uploadedFiles.length > 0) {
      await logActivity({
        userId,
        activityType: 'files_uploaded',
        description: `Uploaded ${uploadedFiles.length} file(s): ${uploadedFiles.map(f => f.name).join(', ')}`
      });
    }

    return NextResponse.json({ files: uploadedFiles }, { status: 201 });
  } catch (error: any) {
    console.error('[Upload Error] Failed to upload files:', error?.message || error);
    return NextResponse.json({ error: 'Failed to upload files', detail: error?.message || String(error) }, { status: 500 });
  }
}
