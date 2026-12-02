import { CyberPortalLoader } from '@/components/cyber-portal-loader'

export default function Loading() {
  return (
    <div className="flex h-[calc(100vh-4rem)] min-h-[500px] w-full items-center justify-center bg-background">
      <CyberPortalLoader label="Memuat halaman..." />
    </div>
  )
}
