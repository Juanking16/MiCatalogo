# MiCatalogo staging Worker

Fecha: 18 de diciembre de 2026.

## Propósito

Worker independiente para validar el binding D1 y medir PBKDF2 dentro del runtime Cloudflare. No reemplaza ni modifica `micatalogo-api`.

- Worker: `micatalogo-staging`
- URL: https://micatalogo-staging.juanseco0915.workers.dev
- D1 binding: `DB`
- Base D1: `micatalogo-db`
- Código fuente: `cloudflare/staging/worker.mjs`

## Endpoints temporales

- `GET /_staging/probe`: ejecuta `SELECT 1`, lee el historial `d1_migrations` y comprueba la presencia de las seis tablas de autenticación. No escribe datos.
- `POST /_staging/crypto-benchmark`: mide PBKDF2-SHA-256 con 100.000, 150.000 y 210.000 iteraciones usando únicamente datos de prueba efímeros. No guarda contraseñas, hashes ni sales.

El Worker está publicado en workers.dev para pruebas. Estos endpoints son temporales y deben retirarse o protegerse antes de cualquier uso prolongado. No enviar PIN real ni datos personales.

## Validación pendiente

El despliegue y el binding se confirmaron mediante Cloudflare API. Falta invocar los endpoints desde un cliente HTTP externo para confirmar el comportamiento real del runtime y recoger las latencias PBKDF2. No se considera validado el rendimiento hasta completar esa ejecución.

## Límites

El Worker no crea usuarios, no modifica tablas, no habilita registro ni expone operaciones de autenticación. No está conectado a producción.