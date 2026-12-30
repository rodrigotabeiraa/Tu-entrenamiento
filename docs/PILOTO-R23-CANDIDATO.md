# Piloto r23 — MOTI Review, Admin y Feedback

Alcance: piloto de un mes, con las cuentas deportivas, rutinas, sesiones flexibles y registros existentes. No se aplican cupos comerciales, cobros ni estructuras de organización. No incorporar otro entrenador independiente antes de aislar las carteras.

## Funciones

- MOTI Review: análisis por sesión con series previstas/extra, ejercicios confirmados, máximos históricos frente a fechas anteriores y recomendaciones deterministas. No modifica rutinas ni prescribe cargas. No usa IA externa.
- Ayuda y sugerencias: categoría, mensaje voluntario, versión, estado, respuesta e historial propio (50 recientes). No adjunta automáticamente entrenamientos, identidad visible del usuario, dispositivo, URLs, capturas ni contraseñas. No enviar información personal/sensible en el texto. El canal **no admite envíos hasta que exista un propietario confirmado con TOTP verificado**. La historia propia sigue disponible si se revoca ese acceso.
- MOTI Admin: página separada, sesión exclusivamente en memoria, cuenta Auth distinta sin perfil deportivo, registro privado de un solo propietario, sesión viva y MFA TOTP incluso en llamadas directas a API. Conteos agregados, bandeja paginada y operaciones auditadas. Sin listado individual, historiales, medidas, rutinas, conversaciones deportivas ni permisos de entrenador. No cambia cuentas ni cupos. Alta/recuperación de contraseña por enlace de Auth validado para el propietario; nunca compartir credenciales ni códigos.
- Indicadores: atletas y entrenadores habilitados, altas en 7 días, actividad detectada a partir de último ingreso o actualización de sesión en 7 días (aproximación), asignaciones de rutina, registros de sesión de los últimos 7 días (no equivalen a sesiones completadas), reportes abiertos.
- Límite técnico de 10 reportes por remitente/24 h; reintento idempotente; remitente derivado del token. El texto se representa como texto, no HTML.

## Seguridad y verificación

El esquema privado tiene RLS y no permite acceso directo de roles cliente. Solo wrappers públicos SECURITY INVOKER, con ejecución limitada. Las funciones privilegiadas están en esquema no expuesto y verifican sesión, identidad, rol y MFA donde corresponda. No se modifican tablas, RLS ni datos existentes. Las referencias de remitente/actor se desvinculan si se elimina una cuenta; durante el piloto conservar reportes para soporte y acordar purga/retención al cierre, sin eliminar automáticamente datos reales. En caso de revocar el propietario, no se aceptan nuevos reportes.

- Suite Node: `node --test tests/*.test.cjs`.
- Permisos PostgreSQL/WASM: instalación temporal de PGlite fuera del repo; `MOTI_PGLITE_MODULE=/ruta/node_modules/@electric-sql/pglite/dist/index.js node tests/pilot-db-check.mjs`.
- Prueba real ejecutada localmente con PostgreSQL 17.12, Supabase Auth (GoTrue) 2.201.0 y PostgREST 18.0, sin conexión a los datos de producción. Se verificaron tokens JWT firmados, autenticación, establecimiento de contraseña, TOTP (enrolamiento y nuevo inicio), asociación real del factor en auth.sessions, rechazo AAL1 y por roles, informes propios, respuesta, doble envío, cierre de sesión, revocación y canal deshabilitado antes de MFA. Las pruebas reproducibles `tests/pilot-auth-stage.cjs` y `tests/pilot-auth-e2e.cjs` usan solo puertos loopback 55439/55440/55441 y base descartable `motitest2`; requieren los servicios locales, roles iniciales, binario PostgREST y secreto de JWT exclusivamente local en un directorio `MOTI_STAGE_DIR` separado. Los esquemas de entrenamiento son datos de prueba que reproducen las columnas y permisos relevantes; no es una copia de producción.
- Confirmación por API del proyecto: solo se exponen esquemas public, graphql_public. No se expone el privado. Se revisa el resultado de la migración, permisos y advisors antes de publicar.

## Activación y recuperación

La migración versionada es aditiva; `supabase/proposals/pilot_admin_feedback.sql` conserva el candidato verificable para pruebas. No hay propietario por defecto. El alta se hace mediante Supabase Auth (cuenta distinta, verificación de correo y contraseña elegida por el titular); registrar el UUID por operación privilegiada únicamente, sin publicar correos, UUID ni credenciales. Habilitar TOTP antes de recibir reportes. Mantener el identificador de cuenta y la recuperación bajo control del propietario; revocar eliminando solo la asignación del esquema privado si se pierde el control. No cambiar la cuenta atleta.

Si hay un incidente, revocar EXECUTE de los siete RPC `moti_pilot_*` públicos a authenticated (y las rutinas correspondientes del esquema privado si procede); retirar UI por un commit correctivo y mantener reportes y auditoría protegidos. No borrar tablas con datos reales. La app deportiva no depende de estos RPC. El propietario debe completar su configuración personalmente.

La migración aditiva `20261230011917_gym_moti_pilot_admin_feedback.sql` fue aplicada en el proyecto del piloto tras las pruebas aisladas. Al terminar la migración no había propietario asignado y Feedback permanecía cerrado. La activación de la cuenta es una operación separada.

### Corrección de reintento del doble factor

Un enrolamiento TOTP interrumpido conserva su nombre de factor incluso si no se verificó. Al preparar otra clave, el cliente consulta los factores del usuario autenticado y retira solo una configuración no verificada de tipo TOTP denominada MOTI Admin; nunca un factor verificado ni de otra aplicación. La comprobación AAL2 del servidor no cambia. La clave se muestra y se puede copiar solo durante la configuración; no se guarda en la app. El mensaje de error indica usar la clave y el código actuales. Pruebas: 200 pruebas Node pasaron, más flujo real de GoTrue/PostgREST/PostgreSQL aislado y pantalla móvil con reintento tras cerrar sesión, código incorrecto y acceso verificado. Sin migraciones ni modificación administrativa de factores en producción.
