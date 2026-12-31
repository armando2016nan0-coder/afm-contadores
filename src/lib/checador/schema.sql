-- Checador AFM: una base D1 por cliente.
CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS admins (
  usuario TEXT PRIMARY KEY, nombre TEXT, pass TEXT NOT NULL, creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sesiones (
  token TEXT PRIMARY KEY, usuario TEXT NOT NULL, expira TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sucursales (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
  lat REAL, lng REAL, radio INTEGER DEFAULT 150,
  lector INTEGER DEFAULT 0, activo INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS empleados (
  id INTEGER PRIMARY KEY AUTOINCREMENT, numero TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL,
  curp TEXT, puesto TEXT, sucursal_id INTEGER, jornada REAL DEFAULT 46,
  pin TEXT, celular INTEGER DEFAULT 1, confianza INTEGER DEFAULT 0, activo INTEGER DEFAULT 1,
  alta_codigo TEXT, alta_expira TEXT, creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS credenciales (
  id TEXT PRIMARY KEY, empleado_id INTEGER NOT NULL, llave TEXT NOT NULL, alg INTEGER NOT NULL,
  contador INTEGER DEFAULT 0, equipo TEXT, creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS retos (reto TEXT PRIMARY KEY, empleado_id INTEGER, tipo TEXT, expira TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dispositivos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL, nombre TEXT NOT NULL, sucursal_id INTEGER,
  token TEXT, serie TEXT UNIQUE, vinculo_codigo TEXT, vinculo_expira TEXT,
  ultimo_contacto TEXT, activo INTEGER DEFAULT 1, creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS registros (
  id INTEGER PRIMARY KEY AUTOINCREMENT, empleado_id INTEGER NOT NULL, tipo TEXT NOT NULL,
  ts TEXT NOT NULL, ts_captura TEXT, origen TEXT NOT NULL, metodo TEXT NOT NULL,
  lat REAL, lng REAL, precision REAL, distancia REAL, sucursal_id INTEGER, dispositivo_id INTEGER,
  fuera_de_cerca INTEGER DEFAULT 0, sin_conexion INTEGER DEFAULT 0, corrige_id INTEGER, nota TEXT,
  hash_prev TEXT, hash TEXT NOT NULL, creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_reg_emp_ts ON registros (empleado_id, ts);
CREATE TABLE IF NOT EXISTS fotos (registro_id INTEGER PRIMARY KEY, img TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS aclaraciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, empleado_id INTEGER NOT NULL, fecha TEXT NOT NULL,
  tipo TEXT NOT NULL, hora_propuesta TEXT, motivo TEXT NOT NULL, estado TEXT DEFAULT 'pendiente',
  respuesta TEXT, resuelto_por TEXT, registro_id INTEGER, creado TEXT NOT NULL, resuelto TEXT
);
CREATE TABLE IF NOT EXISTS bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT, usuario TEXT, accion TEXT NOT NULL, detalle TEXT, ts TEXT NOT NULL
);
