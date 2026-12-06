/** @type {import('next').NextConfig} */
const nextConfig = {
  // Oude adressen met .html sturen we blijvend door naar het nette adres,
  // zodat Google elke pagina maar onder één adres kent.
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/en.html', destination: '/en', permanent: true },
      { source: '/gids-:naam(kostuum-droogkuis-prijs|dekbed-wassen|trouwkleed-reinigen).html', destination: '/gids/:naam', permanent: true },
      { source: '/:pagina(wassalon|zakelijk|contact|over-ons|algemene-voorwaarden|privacy|droogkuis|strijkservice|vragen).html', destination: '/:pagina', permanent: true },
      // Schoenen en motorkleding staan niet meer in het aanbod: oude links gaan naar de startpagina.
      { source: '/:pagina(schoenen|motorkleding){.html}?', destination: '/', permanent: true },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/',
          destination: '/index.html',
        },
        {
          // Over ons, algemene voorwaarden, privacy, droogkuis en strijkservice: statische pagina's in de huisstijl.
          source: '/:pagina(over-ons|algemene-voorwaarden|privacy|droogkuis|strijkservice|vragen)',
          destination: '/:pagina.html',
        },
        {
          // Engelse pagina en gidsen: statische pagina's in de huisstijl.
          source: '/en',
          destination: '/en.html',
        },
        {
          source: '/gids/:naam(kostuum-droogkuis-prijs|dekbed-wassen|trouwkleed-reinigen)',
          destination: '/gids-:naam.html',
        },
        {
          source: '/wassalon',
          destination: '/wassalon.html',
        },
        {
          // Schermt de oude React-pagina op src/app/zakelijk af, net als bij /contact.
          source: '/zakelijk',
          destination: '/zakelijk.html',
        },
        {
          // Schermt de oude React-pagina op src/app/contact af: /contact toont
          // voortaan de statische pagina in de huisstijl van de rest van de site.
          source: '/contact',
          destination: '/contact.html',
        },
      ],
    };
  },
};

export default nextConfig;
