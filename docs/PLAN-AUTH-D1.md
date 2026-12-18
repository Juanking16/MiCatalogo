# Plan técnico: autenticación y sincronización con Cloudflare D1

Estado: esquema D1 remoto creado y validado; autenticación aún no implementada ni desplegada.
Rama de trabajo: `plan/cloudflare-auth-d1`.
Alcance: una cuenta propietaria, PIN, aprobación manual de dispositivos y máximo de cinco dispositivos autorizados.

## Decisiones confirmadas

- Una sola cuenta personal propietaria; no habrá registro público.
- Acceso inicial mediante PIN.
- Cada dispositivo nuevo queda pendiente hasta que un dispositivo autorizado lo apruebe.
- Máximo de cinco dispositivos autorizados simultáneamente.
- El primer dispositivo se registra mediante bootstrap administrativo.
- La recuperación o sustitución del PIN se realiza desde el entorno administrativo de Cloudflare; no habrá endpoint público de recuperación.
- D1 será la fuente de verdad para cuenta, dispositivos, sesiones y datos sincronizados.
- El almacenamiento local será caché temporal para tolerar desconexiones, nunca una confirmación de sincronización.
- El Worker será el único punto de entrada a D1. No se expondrá D1 directamente al cliente.

## Arquitectura objetivo

Cliente (Android móvil / Android TV / PC) -> Cloudflare Worker -> D1.

El Worker conservará los endpoints actuales de catálogo TMDB y añadirá módulos separados para autenticación, dispositivos, perfiles adaptativos y biblioteca. Los secretos de TMDB y de bootstrap permanecerán en secretos/configuración del Worker, nunca en el APK ni en el frontend.

D1 almacenará metadatos y preferencias. No se propone almacenar películas, series ni vídeo en D1, KV o R2.

## Modelo de datos inicial

La migración `0001_auth_core.sql` crea:
- `users`: identidad propietaria y estado.
- `user_credentials`: hash y salt del PIN, parámetros del algoritmo.
- `devices`: dispositivos pendientes, autorizados, rechazados o revocados.
- `device_pairings`: solicitudes temporales de emparejamiento.
- `sessions`: hashes de refresh tokens y familias de rotación.
- `auth_attempts`: eventos mínimos para limitar intentos.

La migración también añade índices y un trigger que impide superar cinco dispositivos autorizados, incluso ante solicitudes concurrentes. El trigger es una defensa de integridad; el flujo de aprobación deberá además comprobar el estado y efectuar las escrituras relacionadas en una operación D1 atómica.

## Flujo de bootstrap

1. El propietario crea la base D1 y aplica las migraciones. En esta rama ya existe una base de pruebas `micatalogo-db`; ver `D1-SCHEMA-VALIDATION.md`.
2. Configura un secreto de bootstrap de alta entropía en el entorno de Cloudflare.
3. Ejecuta un procedimiento administrativo controlado para crear el único usuario propietario y registrar el primer dispositivo.
4. El secreto de bootstrap se elimina o rota y el bootstrap queda deshabilitado.
5. No se implementará un endpoint público de creación de propietario.

El mecanismo concreto de bootstrap se implementará después de verificar el entorno Wrangler/D1 y las opciones administrativas disponibles. No se debe poner un PIN ni un secreto de bootstrap en el repositorio.

## Flujo de emparejamiento

1. Un dispositivo genera un identificador aleatorio estable de instalación; no se usa IMEI ni otro identificador de hardware.
2. El cliente solicita emparejamiento y presenta el PIN por HTTPS.
3. El Worker aplica límites de intentos y valida la credencial sin revelar si el PIN o la cuenta fueron incorrectos.
4. Se crea un dispositivo pendiente y una solicitud con secreto temporal aleatorio. En D1 solo se almacena el hash del secreto.
5. Un dispositivo propietario autenticado consulta solicitudes pendientes y aprueba o rechaza.
6. La aprobación verifica el límite de cinco y cambia el estado dentro de una operación atómica.
7. Solo después de la aprobación el dispositivo nuevo puede completar el intercambio y recibir tokens.

El secreto temporal de consulta debe ser de un solo propósito, tener expiración corta y no aparecer en logs. Una solicitud expirada o consumida no puede reutilizarse.

## Sesiones y tokens

- Access token firmado, de vida corta (objetivo inicial: 10 minutos).
- Refresh token opaco y aleatorio, almacenado en D1 únicamente como hash; objetivo inicial de expiración: 30 días.
- Rotación del refresh token en cada uso.
- Detección de reutilización: revocar la familia de sesión afectada.
- Logout revoca la sesión actual; revocación de dispositivo invalida todas sus sesiones.
- No registrar PIN, access token, refresh token ni secretos de emparejamiento.

Los tiempos son parámetros iniciales, sujetos a pruebas y revisión de seguridad.

## Hash del PIN y presupuesto de Workers

No se debe fijar PBKDF2 ni un número de iteraciones sin medirlo en el runtime y el plan de Workers que se usará. El límite de CPU de Workers Free puede ser incompatible con un KDF costoso. Antes de implementar la validación real:
1. medir algoritmos disponibles en Workers Web Crypto;
2. probar coste real bajo el límite CPU del plan;
3. elegir parámetros que mantengan una resistencia razonable sin provocar fallos por presupuesto;
4. aplicar rate limiting adicional por cuenta/dispositivo y demoras progresivas.

No sustituir un KDF por un hash rápido simple del PIN. Un PIN corto tiene poca entropía; se recomienda que el propietario configure al menos ocho dígitos y que los intentos estén estrictamente limitados.

## Experimento específico para Workers Free (2026-12-18)

La cuenta de pruebas utiliza Workers Free. Se añadió al Worker aislado `micatalogo-staging` una pequeña batería de perfiles scrypt experimentales para medir si las configuraciones de menor coste caben en el presupuesto de CPU de Free:

- `experimental-8MiB`: N=8192, r=8, p=1.
- `experimental-4MiB`: N=4096, r=8, p=1.
- `experimental-2MiB`: N=2048, r=8, p=1.

Estos perfiles son exclusivamente diagnósticos. Reducir N por debajo de 16384 reduce la resistencia frente a ataques de diccionario y no se aprueba como configuración para guardar PIN. El objetivo es comprobar la viabilidad técnica, no relajar silenciosamente el estándar criptográfico.

El Worker se volvió a desplegar solo en `micatalogo-staging` el 2026-12-18. Se verificó que conserva el binding D1 `DB`, la fecha de compatibilidad y `nodejs_compat`. No se modificó `micatalogo-api`, `main` ni los datos D1. Deployment: `3e61ce3d7840499082a1182ffa8ce53f`.

Pendiente: ejecutar cada perfil una sola vez desde el cliente y revisar el campo **CPU time** de la invocación correspondiente en Observability. El tiempo total de `curl` no equivale a CPU. No se elegirá ningún perfil hasta contrastar CPU, límites de Free y resistencia criptográfica. Los resultados del benchmark usan entradas fijas de prueba y no se deben reutilizar para credenciales.

## Límite de cinco dispositivos

La regla debe ser garantizada en D1, no solo en JavaScript. La migración incorpora un trigger que rechaza la transición a `authorized` cuando ya existen cinco dispositivos autorizados del mismo usuario. El flujo de aprobación deberá ejecutar la comprobación, actualización del dispositivo, consumo de pairing y creación de sesión de forma atómica. Si cualquier paso falla, no se emiten tokens.

## API propuesta (no implementada todavía)

- `POST /api/auth/setup`: solo bootstrap administrativo de un solo uso; preferible ejecutar bootstrap fuera de una ruta pública.
- `POST /api/auth/pair/request`: iniciar emparejamiento.
- `GET /api/auth/pair/status`: consultar estado con secreto temporal.
- `GET /api/auth/devices/pending`: listar solicitudes pendientes; propietario autenticado.
- `POST /api/auth/devices/approve`: aprobar y completar vinculación.
- `POST /api/auth/devices/reject`: rechazar solicitud.
- `POST /api/auth/token/refresh`: rotar refresh token.
- `GET /api/auth/me`: consultar cuenta.
- `GET /api/auth/devices`: listar dispositivos.
- `POST /api/auth/logout`: revocar sesión actual.
- `POST /api/auth/devices/revoke`: revocar dispositivo y sesiones.
- `POST /api/auth/pin/change`: cambio con reautenticación del propietario.

Los endpoints son una propuesta. Se pueden ajustar para reducir superficie de ataque y evitar exponer el bootstrap por HTTP.

## Seguridad y operación

- HTTPS obligatorio.
- CORS limitado a los orígenes reales de la app cuando se conozcan; CORS no sustituye autenticación.
- Validación estricta de método, tipo de contenido, tamaño de cuerpo y parámetros.
- Rate limiting y enfriamiento progresivo para intentos de PIN y pairing.
- Respuestas genéricas para fallos de autenticación.
- Tokens y secretos nunca en logs ni mensajes de error.
- Consultas SQL parametrizadas.
- Revocación de sesiones al revocar un dispositivo.
- Limpieza periódica de pairing expirados y eventos antiguos de intentos.
- Verificar límites vigentes del plan Cloudflare antes de producción; no prometer coste cero ilimitado.

## Orden de implementación

1. Auditar el Worker y el frontend actuales; conservar endpoints TMDB.
2. Crear D1 y aplicar la migración en entorno de pruebas. COMPLETADO para `micatalogo-db`; falta probar el binding desde un Worker de staging.
3. Diseñar y probar bootstrap administrativo.
4. Implementar PIN, emparejamiento y aprobación.
5. Implementar sesiones, rotación y revocación.
6. Añadir middleware de autenticación y límites de intentos.
7. Añadir pantalla de dispositivos autorizados y pendientes.
8. Incorporar perfiles adaptativos independientes por dispositivo.
9. Incorporar biblioteca y sincronización con confirmación de D1.
10. Ejecutar pruebas de seguridad, concurrencia, desconexión y compatibilidad móvil/TV/PC.

## Criterios antes de producción

- El límite de cinco se mantiene bajo aprobaciones simultáneas.
- No se puede acceder a endpoints privados sin sesión válida.
- Un refresh token usado dos veces provoca la política de revocación definida.
- Revocar un dispositivo invalida sus sesiones.
- Pairing expirado/rechazado/consumido no puede completarse.
- Ningún secreto aparece en frontend, APK, repositorio o logs.
- La aplicación distingue caché local de datos confirmados por el servidor.
- Migraciones y pruebas pasan en un entorno D1 de staging.

## Estado real al 2026-12-18

- Base D1 de pruebas creada: `micatalogo-db`.
- ID: `b330d1dd-a769-4fdf-b120-d1d8b45feb2b`.
- Binding `DB` declarado en `cloudflare/wrangler.toml` en esta rama.
- Migraciones 0001 y 0002 ejecutadas directamente en D1; los objetos fueron verificados en `sqlite_master`.
- Los nombres de las dos migraciones se registraron en `d1_migrations` para que Wrangler reconozca el estado aplicado.
- Pruebas remotas confirmaron el límite de cinco dispositivos y la revocación automática de sesiones. Los datos de prueba fueron eliminados.
- El Worker no ha sido desplegado ni modificado en producción.
- No se ha creado la cuenta propietaria real ni se ha configurado un PIN.
- El Worker todavía no usa `env.DB` desde su código; falta validar el binding en runtime.

La ejecución de SQL se hizo mediante la API de D1, no con `wrangler d1 migrations apply`. Antes de nuevas migraciones, verificar el historial con Wrangler para confirmar que detecta ambas como aplicadas.
