/// <reference types="astro/client" />

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

interface Env {
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  CLOUDINARY_FOLDER?: string;
  SMTP_PASS?: string;
  SMTP_USER?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  MAIL_TO?: string;
}

declare namespace App {
  interface Locals extends Runtime {
    user: {
      usuarioId: number;
      nombre: string;
      correo: string;
      foto: string | null;
    } | null;
  }
}
