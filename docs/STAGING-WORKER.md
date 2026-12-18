# MiCatalogo staging Worker

Fecha: 18 de diciembre de 2026.

## Propósito

Worker independiente para validar el binding D1 y medir funciones criptográficas dentro del runtime Cloudflare. No reemplaza ni modifica `micatalogo-api`.

- Worker: `micatalogo-staging`
- URL: https://micatalogo-staging.juanseco0915.workers.dev
- D1 binding: `DB`
- Base D1: `micatalogo-db`
- Código fuente: `cloudflare/staging/worker.mjs`
- Compatibilidad: `nodejs_compat` para la prueba scrypt.

## Endpoints temporales

- `GET /_staging/probe`: ejecuta `SELECT 1`, lee el historial `d1_migrations` y comprueba las seis tablas de autenticación. No escribe datos.
- `POST /_staging/crypto-benchmark`: mide PBKDF2-SHA-256 con parámetros de prueba. No guarda credenciales.
- `POST /_staging/scrypt-benchmark`: compara configuraciones de referencia y dos configuraciones alineadas con las opciones de menor memoria de OWASP: N=16384, r=8, p=5 (aprox. 16 MiB) y N=32768, r=8, p=3 (aprox. 32 MiB). Cada configuración tiene un calentamiento excluido y tres mediciones secuenciales. Usa contraseña y salt de prueba efímeros; no guarda resultados ni credenciales.

Los tiempos son mediciones de pared con `performance.now()`, no CPU time facturado por Cloudflare. Tres muestras son una comprobación inicial, no un benchmark estadístico definitivo.

Los endpoints son temporales y deben retirarse o protegerse antes de cualquier uso prolongado. No enviar PIN real ni datos personales.

## Límites

El Worker no crea usuarios, no modifica tablas, no habilita registro ni expone operaciones de autenticación. No está conectado a producción. Los parámetros del benchmark no son todavía parámetros aprobados para producción.
