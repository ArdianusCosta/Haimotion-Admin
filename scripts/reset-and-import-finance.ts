import fs from 'fs'
import path from 'path'
import { importFinanceFiles } from '../lib/finance-importer'
import prisma from '../lib/prisma'

/**
 * CLI script to reset all Finance tables (without deleting HR Payroll / Slip Gaji)
 * and import new Finance data from a ZIP or CSV/XLSX files.
 *
 * Usage:
 *   npx tsx scripts/reset-and-import-finance.ts <path-to-zip-or-csv> [--no-reset]
 */
async function main() {
  const args = process.argv.slice(2)
  const noReset = args.includes('--no-reset')
  const filePaths = args.filter((a) => !a.startsWith('--'))

  if (filePaths.length === 0) {
    console.error('Usage: npx tsx scripts/reset-and-import-finance.ts <file.zip|file.csv> [--no-reset]')
    process.exit(1)
  }

  const uploadedFiles = filePaths.map((p) => {
    const resolved = path.resolve(process.cwd(), p)
    return {
      name: path.basename(resolved),
      buffer: fs.readFileSync(resolved),
    }
  })

  const summary = await importFinanceFiles(uploadedFiles, {
    resetBeforeImport: !noReset,
    excludeKeywords: ['KREDIVO-NOV-2026', 'PINJAMAN-FINTECH-2026', 'Lentera Dana', 'Kredifazz', 'Kredivo Tunai'],
  })

  console.log('Finance Import Summary:')
  console.log(JSON.stringify(summary, null, 2))
}

main()
  .catch((err) => {
    console.error('Import failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
