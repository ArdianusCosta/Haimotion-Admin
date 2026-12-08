import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'HAISYS — HaiMotion ERP',
    short_name: 'HAISYS',
    description: 'Enterprise Resource Planning, Messenger, Calls & Real-Time Collaboration.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    background_color: '#090d16',
    theme_color: '#090d16',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/haisys-favicon.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/haisys-favicon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/haisys-favicon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
