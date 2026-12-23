import { NextResponse } from 'next/server'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'

export async function POST(request: Request) {
  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '') || 'avatar.png'
    const filename = `${Date.now()}-${safeName}`
    const dirpath = path.join(process.cwd(), 'public', 'avatars')
    await mkdir(dirpath, { recursive: true })
    const filepath = path.join(dirpath, filename)

    await writeFile(filepath, buffer)

    return NextResponse.json({ url: `/avatars/${filename}` })
  } catch (error) {
    console.error('Error uploading file:', error)
    return NextResponse.json({ error: 'Failed to upload file' }, { status: 500 })
  }
}
