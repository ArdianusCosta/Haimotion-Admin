import { Client, CopyConditions } from 'minio'

const minioClient = new Client({
  endPoint: process.env.MINIO_ENDPOINT || 'localhost',
  port: parseInt(process.env.MINIO_PORT || '9000', 10),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
})

const BUCKET_NAME = process.env.MINIO_BUCKET || 'haimotion-files'

export async function ensureBucketExists() {
  try {
    const exists = await minioClient.bucketExists(BUCKET_NAME)
    if (!exists) {
      await minioClient.makeBucket(BUCKET_NAME)
    }
  } catch (error) {
    console.error('Error ensuring MinIO bucket exists:', error)
  }
}

export async function uploadFile(
  fileStream: NodeJS.ReadableStream | Buffer,
  objectName: string,
  size: number,
  metaData?: Record<string, string>
) {
  await ensureBucketExists()
  return minioClient.putObject(BUCKET_NAME, objectName, fileStream as any, size, metaData)
}

export async function deleteFile(objectName: string) {
  await minioClient.removeObject(BUCKET_NAME, objectName)
}

export async function copyFile(sourceObjectName: string, destObjectName: string) {
  return minioClient.copyObject(
    BUCKET_NAME,
    destObjectName,
    `/${BUCKET_NAME}/${sourceObjectName}`,
    new CopyConditions()
  )
}

export async function getFileUrl(objectName: string, expirySeconds: number = 3600) {
  return minioClient.presignedGetObject(BUCKET_NAME, objectName, expirySeconds)
}

export async function getFileStream(objectName: string): Promise<NodeJS.ReadableStream> {
  return minioClient.getObject(BUCKET_NAME, objectName)
}
