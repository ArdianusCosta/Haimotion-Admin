import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const users = await prisma.user.findMany({
    where: {
      lastname: { not: '' },
    },
    select: {
      id: true,
      firstname: true,
      lastname: true,
      jabatan: true,
    },
  })

  let migratedCount = 0
  for (const user of users) {
    const trimmedLastname = user.lastname.trim()
    if (!trimmedLastname) continue

    await prisma.user.update({
      where: { id: user.id },
      data: {
        jabatan: user.jabatan && user.jabatan.trim() !== '' ? user.jabatan : trimmedLastname,
        lastname: '',
      },
    })
    migratedCount++
  }

  console.log(`Migrated ${migratedCount} user(s) from lastname to jabatan.`)
}

main()
  .catch((err) => {
    console.error('Migration failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
