import type { APIRoute } from 'astro';
import { CLIENTES } from '@/lib/checador/clientes';

export const prerender = false;

export const GET: APIRoute = ({ params }) => {
  const c = CLIENTES[String(params.cliente)];
  if (!c) return new Response('No encontrado', { status: 404 });
  return new Response(
    JSON.stringify({
      name: 'Checador AFM',
      short_name: 'Checador',
      start_url: `/checador/${c.clave}/`,
      scope: `/checador/${c.clave}/`,
      display: 'standalone',
      background_color: '#051b3b',
      theme_color: '#051b3b',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
};
