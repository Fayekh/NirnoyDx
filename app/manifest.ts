import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NirnoyDx — Prescription & Medicine Verifier Bangladesh',
    short_name: 'NirnoyDx',
    description:
      'Verify dispensed pharmacy medicine strips against prescriptions, check live nearby pharmacy stock radar, and view 21,480+ Bangladesh DGDA drug prices.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F6F8F7',
    theme_color: '#133829',
    orientation: 'portrait-primary',
    lang: 'bn-BD',
    categories: ['medical', 'health', 'utilities'],
    icons: [
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
