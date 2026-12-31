import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://www.afmcontadores.com',
  output: 'server',
  adapter: cloudflare({
    imageService: 'passthrough',
    platformProxy: {
      enabled: true,
    },
  }),
  integrations: [react()],
  redirects: {
    '/nosotros': '/quienes-somos',
    '/acerca-de-nosotros': '/quienes-somos',
    '/calculadora-isr': '/herramientas#isr',
  },
  security: {
    // La revisión de origen se hace en src/middleware.ts para poder recibir a los lectores de asistencia.
    checkOrigin: false,
  },
  vite: {
    resolve: {
      alias:
        process.env.NODE_ENV === 'production'
          ? { 'react-dom/server': 'react-dom/server.edge' }
          : undefined,
    },
    ssr: {
      external: ['node:buffer'],
    },
  },
});
