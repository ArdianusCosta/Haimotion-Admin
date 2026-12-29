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
      select: { id: true, storage_key: true },
      orderBy: { id: 'asc' },
    });
    const existingKeys = new Set<string>();
    const duplicateFileIds: number[] = [];
    for (const f of existingFiles) {
      if (existingKeys.has(f.storage_key)) {
        duplicateFileIds.push(f.id);
      } else {
        existingKeys.add(f.storage_key);
      }
    }
    if (duplicateFileIds.length > 0) {
      for (let i = 0; i < duplicateFileIds.length; i += 500) {
        await prisma.file.deleteMany({
          where: { id: { in: duplicateFileIds.slice(i, i + 500) } },
        });
      }
    }

    const existingFolders = await prisma.folder.findMany({
      where: { owner_id: uid, deleted_at: null },
      select: { id: true, name: true, parent_id: true },
    });

    const folderKey = (parentId: number | null, name: string) => `${parentId ?? 'root'}::${name}`;
    const existingFolderByKey = new Map<string, number>();
    for (const ef of existingFolders) {
      existingFolderByKey.set(folderKey(ef.parent_id, ef.name), ef.id);
    }

    const folderMap = new Map<string, number>(); // driveFolderId -> dbFolderId
    const driveFolderIds = new Set(driveFolders.map((f) => f.id));

    // Resolve folders top-down in batched levels using createMany
    let remaining = [...driveFolders];
    let pass = 0;
    let foldersAdded = 0;

    while (remaining.length > 0 && pass < 20) {
      pass++;
      const ready: typeof remaining = [];
      const nextRemaining: typeof remaining = [];

      for (const df of remaining) {
        const parentDriveId = df.parents?.[0];
        const hasDriveParent = Boolean(parentDriveId && driveFolderIds.has(parentDriveId));
        if (hasDriveParent && !folderMap.has(parentDriveId!)) {
          nextRemaining.push(df);
        } else {
          ready.push(df);
        }
      }

      if (ready.length === 0) break;

      const toCreateMap = new Map<string, { name: string; owner_id: number; parent_id: number | null }>();
      const pendingResolve: Array<{ driveId: string; key: string }> = [];

      for (const df of ready) {
        const parentDriveId = df.parents?.[0];
        const hasDriveParent = Boolean(parentDriveId && driveFolderIds.has(parentDriveId));
        const dbParentId = hasDriveParent ? folderMap.get(parentDriveId!) ?? null : null;
        const cleanName = df.name.slice(0, 255);
        const key = folderKey(dbParentId, cleanName);

        const existingId = existingFolderByKey.get(key);
        if (existingId !== undefined) {
          folderMap.set(df.id, existingId);
        } else {
          if (!toCreateMap.has(key)) {
            toCreateMap.set(key, { name: cleanName, owner_id: uid, parent_id: dbParentId });
          }
          pendingResolve.push({ driveId: df.id, key });
        }
      }

      if (toCreateMap.size > 0) {
        const toCreate = Array.from(toCreateMap.values());
        for (let i = 0; i < toCreate.length; i += 500) {
          const res = await prisma.folder.createMany({ data: toCreate.slice(i, i + 500) });
          foldersAdded += res.count;
        }

        const refreshed = await prisma.folder.findMany({
          where: { owner_id: uid, deleted_at: null },
          select: { id: true, name: true, parent_id: true },
        });
        existingFolderByKey.clear();
        for (const ef of refreshed) {
          existingFolderByKey.set(folderKey(ef.parent_id, ef.name), ef.id);
        }
        for (const item of pendingResolve) {
          const resolvedId = existingFolderByKey.get(item.key);
          if (resolvedId !== undefined) {
            folderMap.set(item.driveId, resolvedId);
          }
        }
      }

      remaining = nextRemaining;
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
