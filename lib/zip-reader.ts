import zlib from 'zlib'

export interface ZipEntryFile {
  name: string
  data: Buffer
}

/**
 * Lightweight ZIP archive reader using Node's built-in `zlib`.
 * Supports standard Store (method 0) and Deflate (method 8) entries
 * by reading the End of Central Directory (EOCD) and Central Directory headers.
 */
export function extractZipEntries(buffer: Buffer): ZipEntryFile[] {
  // Locate End of Central Directory signature (0x06054b50) from the end
  let eocdOffset = -1
  const minOffset = Math.max(0, buffer.length - 65557)
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }

  if (eocdOffset === -1) {
    throw new Error('File ZIP tidak valid (EOCD tidak ditemukan).')
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10)
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16)
  const entries: ZipEntryFile[] = []

  let cursor = cdOffset
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      break
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10)
    const compressedSize = buffer.readUInt32LE(cursor + 20)
    const fileNameLen = buffer.readUInt16LE(cursor + 28)
    const extraLen = buffer.readUInt16LE(cursor + 30)
    const commentLen = buffer.readUInt16LE(cursor + 32)
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42)

    const fileName = buffer.toString('utf8', cursor + 46, cursor + 46 + fileNameLen)
    cursor += 46 + fileNameLen + extraLen + commentLen

    // Skip directories and macOS resource fork files
    if (fileName.endsWith('/') || fileName.startsWith('__MACOSX/')) {
      continue
    }

    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue
    }

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize)

    let data: Buffer
    if (compressionMethod === 0) {
      data = Buffer.from(compressedData)
    } else if (compressionMethod === 8) {
      data = zlib.inflateRawSync(compressedData)
    } else {
      throw new Error(`Metode kompresi ZIP tidak didukung (${compressionMethod}) untuk file ${fileName}.`)
    }

    entries.push({ name: fileName, data })
  }

  return entries
}
