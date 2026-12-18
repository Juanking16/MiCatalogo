# Validación del esquema D1

Fecha: 2026-12-18.
Rama: `plan/cloudflare-auth-d1`.
Base remota de pruebas: `micatalogo-db`.
Identificador: `b330d1dd-a769-4fdf-b120-d1d8b45feb2b`.
Alcance: ejecución de migraciones y pruebas SQL directamente en Cloudflare D1. No se desplegó el Worker.

## Migraciones aplicadas

- `0001_auth_core.sql`: tablas, índices, restricciones y límite de cinco dispositivos autorizados.
- `0002_auth_integrity.sql`: integridad de pairing/sesión y revocación de sesiones al revocar un dispositivo.

Las dos migraciones se ejecutaron en D1 y se verificaron en `sqlite_master`. Se registraron los nombres de ambas en `d1_migrations` para que futuras operaciones de Wrangler reconozcan el estado aplicado.

## Objetos verificados en D1

Tablas de aplicación:
- `users`
- `user_credentials`
- `devices`
- `device_pairings`
- `sessions`
- `auth_attempts`

También están presentes los índices definidos por las migraciones y los ocho triggers de integridad.

## Resultados de pruebas remotas

| Prueba | Resultado |
|---|---|
| Crear las tablas e índices en D1 | PASS |
| Crear los ocho triggers | PASS |
| Registrar las dos migraciones en `d1_migrations` | PASS |
| Insertar una cuenta propietaria temporal | PASS |
| Autorizar cinco dispositivos | PASS |
| Intentar insertar el sexto dispositivo | RECHAZADO correctamente por `device_limit_reached` |
| Crear una sesión de prueba para dispositivo autorizado | PASS |
| Revocar el dispositivo | PASS |
| Comprobar revocación automática de su sesión | PASS |
| Eliminar los datos temporales de prueba | PASS |
| Verificar que no quedan usuario, dispositivos ni sesión de prueba | PASS |

La prueba de revocación confirmó que D1 escribió automáticamente `revoked_at` en la sesión cuando el dispositivo cambió a estado `revoked`.

## Validación local anterior

Las pruebas SQLite locales también habían pasado:
- Restricción de una sola cuenta propietaria.
- Límite de cinco dispositivos tanto en inserción directa como en transición de pendiente a autorizado.
- Integridad de pairing y sesiones.

## Límites pendientes

- No se ha probado concurrencia real de aprobaciones de dispositivos.
- No se ha medido el coste de PBKDF2 ni se ha fijado el KDF definitivo del PIN en Workers Free.
- No se ha creado todavía la cuenta propietaria real ni se ha configurado un PIN.
- No se han implementado los endpoints de autenticación.
- No se ha conectado el Worker a D1 en producción ni se ha desplegado una versión nueva.
- La base es un entorno de pruebas separado; no contiene datos personales ni credenciales reales.

## Siguiente paso seguro

Revisar el binding y el historial de migraciones con Wrangler en entorno local, medir la derivación del PIN en el runtime Workers y diseñar el bootstrap administrativo. No habilitar autenticación ni desplegar hasta completar esas verificaciones.


## Aislamiento real de staging (2026-12-18)

Se detectó que el identificador D1 usado por el antiguo staging también estaba configurado en `cloudflare/wrangler.toml` del Worker de producción. Para evitar cualquier riesgo de modificar datos de producción, se creó una base D1 exclusiva:

- Nombre: `micatalogo-staging-db`.
- ID: `5699e9ff-d841-4a31-9101-692a3699fc0b`.
- Región primaria: WNAM.
- El Worker `micatalogo-staging` ahora usa exclusivamente esta base en `cloudflare/staging/wrangler.toml`.
- El Worker de producción `micatalogo-api` conserva su configuración anterior; no se cambió.

Se aplicaron en la nueva base aislada las migraciones 0001, 0002 y 0003. La migración 0003 crea `device_adaptive_profiles`.

La prueba de aislamiento creó dos dispositivos temporales autorizados (móvil y TV), guardó preferencias distintas para cada uno y verificó que ambas filas conservaran sus valores. Luego eliminó el usuario de prueba y confirmó cero filas temporales restantes.

**Importante:** los resultados históricos de esta sección sobre la base `b330d1dd-a769-4fdf-b120-d1d8b45feb2b` corresponden a la base anterior y no deben interpretarse como una garantía de aislamiento respecto a producción. Las pruebas nuevas de staging deben ejecutarse únicamente contra `micatalogo-staging-db`.
