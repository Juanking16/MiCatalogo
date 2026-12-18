# Perfiles adaptativos independientes

Estado: esquema creado y probado en D1 aislada de staging. La API autenticada queda pendiente de completar el módulo de sesiones.

## Decisión de arquitectura

Cada dispositivo autorizado tiene su propia fila en `device_adaptive_profiles`, identificada por `device_id`. Cambiar la calidad del televisor no modifica las preferencias del móvil ni del PC. No hay un único perfil global que se replique sobre todos los dispositivos.

D1 es la fuente de verdad una vez que el dispositivo está autenticado y sincronizado. El cliente podrá conservar una copia local como caché, pero debe distinguir entre cambios locales pendientes y cambios confirmados por el servidor.

## Campos

- `quality_mode`: `auto` o `manual`.
- `max_resolution`: auto, 480p, 720p, 1080p, 1440p o 2160p.
- `data_saver`: ahorro de datos activado/desactivado.
- `preferred_decoder`: auto, hardware o software.
- `target_frame_rate`: auto, 24, 30 o 60.
- `subtitles_enabled`, `subtitle_language`, `audio_language`.
- `revision`: versión incremental para detectar conflictos.
- `created_at`, `updated_at`: marcas Unix en segundos.

Las preferencias son objetivos del cliente. No garantizan que una fuente externa entregue esa resolución, códec o tasa de fotogramas.

## Integridad

- La fila pertenece a un dispositivo mediante clave foránea.
- Solo se puede crear para un dispositivo con estado `authorized`.
- Los valores enumerados se validan también en SQLite.
- Al eliminar un dispositivo, su perfil se elimina en cascada.
- La base de staging es `micatalogo-staging-db`; no comparte el identificador D1 con el Worker de producción.

## API prevista

Una vez terminado el middleware de access token y sesiones:

- `GET /api/profile/adaptive`: devuelve el perfil del dispositivo asociado a la sesión.
- `PUT /api/profile/adaptive`: valida y actualiza únicamente el perfil del dispositivo asociado a la sesión.
- El cliente no podrá enviar `device_id` ni `user_id`; ambos se obtienen de los claims de la sesión verificada.
- La actualización usará `revision` para evitar que una configuración antigua sobrescriba una nueva.
- No se habilita escritura ni lectura pública antes de completar autenticación. No se usa un secreto compartido embebido en el APK.

## Validación de staging

Se aplicaron las migraciones 0001, 0002 y 0003 en la base aislada. Una prueba creó dos dispositivos temporales (móvil y TV), guardó preferencias diferentes, leyó ambas filas y confirmó que no se sobrescribían. Los registros temporales fueron eliminados; la consulta final devolvió cero perfiles de prueba.

## Limitación del reproductor actual

La aplicación usa un iframe externo de Facilitoplay. El Adaptive Engine puede detectar dispositivo, pantalla y capacidades de red, y puede preparar las preferencias. No puede forzar la calidad interna de un iframe externo que no exponga controles o una API compatible.
