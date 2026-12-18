# Validación inicial del esquema D1

Fecha: 2026-12-18.
Rama: `plan/cloudflare-auth-d1`.
Alcance: pruebas locales de compatibilidad SQLite; no es una prueba contra D1 remoto.

## Archivos revisados

- `cloudflare/migrations/0001_auth_core.sql`: tablas, claves, índices, restricciones y límite de cinco dispositivos.
- `cloudflare/migrations/0002_auth_integrity.sql`: integridad de pairing/sesión y revocación de sesiones al revocar un dispositivo.

## Resultados en SQLite local

| Prueba | Resultado |
|---|---|
| Crear esquema inicial | PASS |
| Crear triggers de integridad | PASS |
| Impedir una segunda cuenta propietaria | PASS |
| Permitir cinco dispositivos autorizados | PASS |
| Rechazar el sexto dispositivo en INSERT | PASS |
| Rechazar la aprobación del sexto dispositivo | PASS |
| Rechazar una sesión vinculada a dispositivo revocado | PASS |
| Revocar sesiones activas al revocar dispositivo | PASS |

## Límites de esta validación

- Se ejecutó contra SQLite local desde un entorno de prueba, no mediante Wrangler contra D1.
- No se ha probado concurrencia real de aprobaciones en D1.
- No se ha medido el coste de PBKDF2 en Workers Free.
- No existe todavía binding D1 en `wrangler.toml`, porque falta crear la base y obtener su ID.
- No se ha ejecutado ninguna migración remota ni se ha desplegado el Worker.

## Siguiente paso seguro

Crear una base D1 de pruebas solo después de la confirmación del propietario, configurar el binding con el ID real, aplicar las migraciones en local y ejecutar la batería de pruebas en el runtime de D1. Después medir la derivación de PIN en Workers antes de definir el algoritmo final.
