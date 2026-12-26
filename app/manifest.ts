import type { MetadataRoute } from 'next';

/**
 * Manifest de l'aplicació web (icones de pantalla d'inici a Android/Chrome,
 * Windows i macOS). Totes les icones surten de public/favicon.png.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EL CERCLE",
    short_name: 'El Cercle',
    description:
      "El Cercle 2026: edició limitada i numerada de 500 ampolles amb etiqueta personalitzada.",
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    lang: 'ca',
    icons: [
      { src: '/favicon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/favicon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
