/** @type {import('next').NextConfig} */
const nextConfig = {
  // No anunciar el framework en cada resposta.
  poweredByHeader: false,

  // Ja no hi ha pàgines /compra ni /comprar: només la web general (/) i el
  // canal de WhatsApp (/whatsapp). Les redireccions conserven els enllaços
  // que ja s'haguessin compartit i el feed de Merchant Center.
  async redirects() {
    return [
      { source: '/compra', destination: '/', permanent: true },
      { source: '/comprar', destination: '/whatsapp', permanent: true },
    ];
  },

  async headers() {
    return [
      {
        // Imatges, tipografies i models 3D: canvien molt de tant en tant, però
        // no a cada visita. Sense això, Vercel les envia amb
        // `max-age=0, must-revalidate` i el navegador les torna a demanar
        // sempre.
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|glb|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, stale-while-revalidate=86400',
          },
        ],
      },
      {
        // Les versions de la foto de fons les genera
        // scripts/optimize-images.mjs i no canvien mai d'un desplegament a
        // l'altre: es poden cachejar més temps.
        source: '/img/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=2592000, stale-while-revalidate=86400',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
