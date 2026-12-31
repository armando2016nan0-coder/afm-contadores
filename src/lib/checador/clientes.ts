/** Clientes del Checador AFM: cada uno con su propia base D1 enlazada al proyecto. */
export interface ClienteChecador {
  clave: string;
  nombre: string;
  binding: string;
}

export const CLIENTES: Record<string, ClienteChecador> = {
  rosaldo: { clave: 'rosaldo', nombre: 'LABORATORIO ROSALDO, S.A. DE C.V.', binding: 'CHK_ROSALDO' },
};

export type D1 = {
  prepare: (sql: string) => {
    bind: (...v: unknown[]) => {
      first: <T = Record<string, unknown>>() => Promise<T | null>;
      all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
      run: () => Promise<{ meta: { last_row_id: number; changes: number } }>;
    };
    first: <T = Record<string, unknown>>() => Promise<T | null>;
    all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
    run: () => Promise<{ meta: { last_row_id: number; changes: number } }>;
  };
  batch: (s: unknown[]) => Promise<unknown>;
};

export function dbCliente(env: unknown, clave: string): { cliente: ClienteChecador; db: D1 } | null {
  const cliente = CLIENTES[clave];
  if (!cliente) return null;
  const db = (env as Record<string, unknown> | undefined)?.[cliente.binding] as D1 | undefined;
  if (!db) return null;
  return { cliente, db };
}
