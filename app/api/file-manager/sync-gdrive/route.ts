import path from 'path';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/authorization';
import { listAllGoogleDriveItems } from '@/lib/storage/gdrive';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

function resolveExtension(name: string, mimeType?: string): string {
  const ext = path.extname(name).replace(/^\./, '').trim().toLowerCase();
  if (ext) return ext.slice(0, 50);
  if (mimeType?.includes('spreadsheet')) return 'gsheet';
  if (mimeType?.includes('document')) return 'gdoc';
  if (mimeType?.includes('presentation')) return 'gslides';
  return 'file';
}

export async function POST() {
  try {
    const user = await requireAuth();
    const uid = Number(user.id);

    const items = await listAllGoogleDriveItems();
    const driveFolders = items.filter((i) => i.mimeType === FOLDER_MIME);
    const driveFiles = items.filter((i) => i.mimeType !== FOLDER_MIME);

    const existingFiles = await prisma.file.findMany({
      where: { owner_id: uid, storage_key: { startsWith: 'gdrive:' }, deleted_at: null },
      select: { storage_key: true },
    });
    const existingKeys = new Set(existingFiles.map((f) => f.storage_key));

    const existingFolders = await prisma.folder.findMany({
      where: { owner_id: uid, deleted_at: null },
      select: { id: true, name: true, parent_id: true },
    });

    const folderMap = new Map<string, number>(); // driveFolderId -> dbFolderId
    const driveFolderIds = new Set(driveFolders.map((f) => f.id));

    // Resolve folders top-down (roots first, then children)
    const remaining = [...driveFolders];
    let pass = 0;
    let foldersAdded = 0;

    while (remaining.length > 0 && pass < 20) {
      pass++;
      let progressed = false;
      for (let idx = remaining.length - 1; idx >= 0; idx--) {
        const df = remaining[idx];
        const parentDriveId = df.parents?.[0];
        const hasDriveParent = Boolean(parentDriveId && driveFolderIds.has(parentDriveId));

        if (hasDriveParent && !folderMap.has(parentDriveId!)) {
          continue; // Wait for parent folder to be resolved first
        }

        const dbParentId = hasDriveParent ? folderMap.get(parentDriveId!) ?? null : null;
        const matched = existingFolders.find(
          (ef) => ef.name === df.name.slice(0, 255) && ef.parent_id === dbParentId,
        );

        if (matched) {
          folderMap.set(df.id, matched.id);
        } else {
          const created = await prisma.folder.create({
            data: {
              name: df.name.slice(0, 255),
              owner_id: uid,
              parent_id: dbParentId,
            },
          });
          existingFolders.push({ id: created.id, name: created.name, parent_id: created.parent_id });
          folderMap.set(df.id, created.id);
          foldersAdded++;
        }

        remaining.splice(idx, 1);
        progressed = true;
      }
      if (!progressed) break;
    }

    const filesToInsert: Array<{
      name: string;
      original_name: string;
      storage_key: string;
      mime_type: string;
      extension: string;
      size: bigint;
      owner_id: number;
      folder_id: number | null;
    }> = [];

    for (const df of driveFiles) {
      const storageKey = `gdrive:${df.id}`;
      if (existingKeys.has(storageKey)) continue;

      const parentDriveId = df.parents?.[0];
      const dbFolderId = parentDriveId ? folderMap.get(parentDriveId) ?? null : null;
      const sizeBytes = Number(df.size || 0);

      filesToInsert.push({
        name: df.name.slice(0, 255),
        original_name: df.name.slice(0, 255),
        storage_key: storageKey,
        mime_type: (df.mimeType || 'application/octet-stream').slice(0, 100),
        extension: resolveExtension(df.name, df.mimeType),
        size: BigInt(Number.isFinite(sizeBytes) && sizeBytes >= 0 ? Math.trunc(sizeBytes) : 0),
        owner_id: uid,
        folder_id: dbFolderId,
      });
      existingKeys.add(storageKey);
    }

    let filesAdded = 0;
    const CHUNK_SIZE = 500;
    for (let i = 0; i < filesToInsert.length; i += CHUNK_SIZE) {
      const chunk = filesToInsert.slice(i, i + CHUNK_SIZE);
      const res = await prisma.file.createMany({ data: chunk });
      filesAdded += res.count;
    }

    return NextResponse.json({
      success: true,
      foldersAdded,
      filesAdded,
      totalDriveItems: items.length,
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to sync Google Drive');
    const isReauth = msg.includes('ADMIN_REAUTH_REQUIRED');
    return NextResponse.json(
      {
        error: msg.replace(/^ADMIN_REAUTH_REQUIRED:\s*/, ''),
        reauthRequired: isReauth,
      },
      { status: isReauth ? 403 : 500 },
    );
  }
}
