# Cloudflare D1: preparación y bootstrap administrativo

Estado: guía operativa; todavía no ejecutar en producción.
Rama: `plan/cloudflare-auth-d1`.

## Objetivo

Preparar D1 para MiCatalogo sin publicar un endpoint de bootstrap, sin almacenar el PIN en claro y sin alterar el Worker activo. La cuenta propietaria solo se creará cuando el algoritmo de credenciales y el flujo de autenticación estén implementados y probados.

## 1. Requisitos previos

- Node.js compatible con la versión actual de Wrangler.
- Acceso a la cuenta Cloudflare propietaria.
- Wrangler autenticado con la cuenta correcta.
- Confirmar que se está trabajando en el proyecto MiCatalogo y no en otro Worker.

Comprobar la sesión:

```bash
npx wrangler whoami
```

No compartir la salida si contiene información de cuenta que no quieras publicar.

## 2. Crear D1

Este comando crea un recurso en la cuenta Cloudflare; no lo ejecutes hasta confirmar que quieres crear la base de datos:

```bash
npx wrangler d1 create micatalogo-db
```

Cloudflare devolverá un `database_id`. Ese identificador se necesita para configurar el binding del Worker. No inventarlo ni reutilizar el ID de otra base.

## 3. Configurar el binding

Cuando exista el ID real, añadir a `cloudflare/wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "micatalogo-db"
database_id = "PEGAR_EL_ID_REAL_DEVUELTO_POR_CLOUDFLARE"
migrations_dir = "migrations"
```

El marcador no es un valor válido de producción. No desplegar mientras permanezca sin sustituir. Mantener separado el entorno de pruebas y el de producción cuando se configuren.

## 4. Aplicar migraciones primero en local

Desde la carpeta `cloudflare/`:

```bash
npx wrangler d1 migrations apply micatalogo-db --local
```

Inspeccionar las tablas:

```bash
npx wrangler d1 execute micatalogo-db --local --command "SELECT name FROM sqlite_master WHERE type IN ('table','trigger') ORDER BY type, name;"
```

La migración inicial es `migrations/0001_auth_core.sql`; la segunda añade integridad entre dispositivos, emparejamientos y sesiones.

## 5. Aplicación remota: requiere aprobación explícita

La aplicación remota modifica el recurso D1 de la cuenta Cloudflare:

```bash
npx wrangler d1 migrations apply micatalogo-db --remote
```

No ejecutar este comando hasta que:
- el esquema haya pasado pruebas locales y en un entorno D1 de staging;
- el binding y el nombre de base hayan sido verificados;
- el propietario confirme explícitamente que autoriza la modificación remota.

Este documento no autoriza crear recursos, aplicar migraciones remotas ni desplegar el Worker.

## 6. Bootstrap de la cuenta propietaria

No crear todavía la fila de propietario ni insertar un PIN manualmente. Primero deben completarse y probarse:

1. Medición del coste de PBKDF2/Web Crypto en el runtime real de Workers Free, para seleccionar parámetros compatibles con el límite de CPU.
2. Una única implementación de derivación/verificación de PIN que use exactamente el mismo algoritmo y parámetros en alta y login.
3. Un comando administrativo local que genere salt aleatorio y hash sin imprimir ni persistir el PIN.
4. Una operación de bootstrap idempotente y protegida contra segunda ejecución, ejecutada por un operador autenticado mediante Wrangler.
5. Creación del primer dispositivo propietario dentro de la misma operación administrativa, con identificador aleatorio de instalación.
6. Verificación posterior de que existe exactamente un propietario y una credencial válida.

No se expondrá `POST /setup` públicamente. El bootstrap no usará un PIN fijo, no incluirá credenciales en Git y no dependerá de una clave secreta guardada en el frontend.

## 7. Pruebas de aceptación

- Aplicar las migraciones en una base local vacía sin errores.
- Confirmar que el índice parcial impide una segunda cuenta propietaria.
- Autorizar cinco dispositivos y comprobar que el sexto se rechaza.
- Comprobar que una sesión solo puede pertenecer a un dispositivo autorizado del mismo usuario.
- Revocar un dispositivo y comprobar que sus sesiones quedan revocadas.
- Comprobar que un pairing no se puede crear para un dispositivo de otro usuario o que no esté pendiente.
- Confirmar que los pairing completados requieren `consumed_at`.
- Repetir la aplicación de migraciones según el flujo Wrangler para comprobar que no hay cambios manuales fuera del sistema de migraciones.

## 8. Estado de seguridad y despliegue

La base de datos aún no está creada ni vinculada al Worker. No se han aplicado migraciones en Cloudflare. No se ha creado ninguna cuenta, PIN, sesión o dispositivo real. El Worker activo y su URL permanecen sin cambios.
