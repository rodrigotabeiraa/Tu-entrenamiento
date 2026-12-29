# Piloto r23 — candidato, no publicado

Alcance: MOTI Review, superadministración mínima y MOTI Feedback. Se preservan perfiles, rutinas, historial, sesiones flexibles y autenticación actual. Durante el piloto no se aplican cupos comerciales, cobros ni estructuras de organización. El entrenador autorizado conserva su flujo actual de alta. No se incorporan otros entrenadores independientes hasta verificar aislamiento por cartera.

## Cambios preparados

- MOTI Review: análisis por sesión con datos registrados, series previstas/extra, ejercicios confirmados, máximos históricos comparados solo con fechas anteriores y recomendaciones deterministas. Sin modificar rutinas, sin IA externa, sin estimar cargas máximas.
- Ayuda y sugerencias: acceso desde Perfil del atleta y Mi usuario del entrenador. Categoría, texto voluntario, versión de app, estado, respuesta e historial propio (hasta 50 recientes). No adjuntos todavía. No transmite automáticamente historial deportivo, nombre, correo, URL, captura, contraseña ni datos del dispositivo. Los usuarios deben evitar información personal o sensible en el texto.
- MOTI Admin: página separada, sesión solo en memoria, cuenta Auth distinta sin perfil deportivo, registro privado de un solo propietario, MFA TOTP, sesión válida y factor verificado. Conteos agregados, bandeja paginada y respuestas auditadas. No se muestran rutinas, usuarios individuales, identidad del remitente, medidas, contraseñas ni conversaciones deportivas. No administra cuentas/cupos ni altera privilegios deportivos en esta etapa.
- Indicadores: activos habilitados por rol, altas 7 días, actividad detectada por último inicio de sesión o actualización de sesiones en 7 días (aproximación, no visitas ni tiempo conectado), asignaciones de rutina, registros de sesión con fecha en últimos 7 días según Montevideo (no necesariamente entrenamientos completos), reportes abiertos. No hay telemetría de clics o consumo de MOTI Coach todavía.
- Límite técnico de 10 reportes/24 h por remitente; reintento de igual solicitud idempotente. El remitente se deriva del token, no del cliente. Las descripciones se representan como texto, nunca HTML ejecutable.

## Candidato de base de datos

`supabase/proposals/pilot_admin_feedback.sql` **no es una migración activa**. No se ejecutó en producción. Crea esquema privado no expuesto, tablas con RLS sin acceso directo de clientes y funciones explícitas con chequeos servidor; wrappers públicos SECURITY INVOKER y concesiones limitadas. No cambia las RLS/tablas actuales. No hay cuenta inicial ni correo codificado. Borrar una cuenta existente no queda bloqueado por reportes: se desvincula la referencia al remitente (se debe definir retención y eliminación de texto antes de activar producción). No activar si la configuración expone el esquema privado en Data API.

## Verificación y despliegue, por orden

1. Ejecutar `node --test tests/*.test.cjs`. Para la prueba real de permisos en PostgreSQL aislado, instalar PGlite fijado temporalmente fuera del repositorio e indicar su entrada ESM:
   `MOTI_PGLITE_MODULE=/ruta/temporal/node_modules/@electric-sql/pglite/dist/index.js node tests/pilot-db-check.mjs`.
   Usa esquema Auth simulado y la función existente de contraseña temporal; no se comunica con Supabase. No sustituye pruebas de Auth/PostgREST y MFA reales.
2. Probar en Supabase de pruebas con cuentas ficticias y configuración equivalente; no crear proyecto con costo sin aprobación. Verificar AAL1/AAL2, MFA TOTP (incluida asociación sessions.factor_id), ausencia/revocación de sesión, propietario sin perfil deportivo, falta de autorización de coach/atleta, no exposición de historial, reporte propio y respuesta, limitación, errores y reintentos, RLS/grants, recuperación y expiración. Ejecutar advisors. Comprobar flujos actuales y ambos dispositivos antes de publicación.
3. Acordar retención de reportes y auditoría, recuperación del propietario y respaldo. Apuntar el candidato a una migración versionada generada con CLI y revisar el diff. No aplicar a producción sin autorización de esta etapa.
4. Provisionar por vía privilegiada una nueva cuenta Auth exclusiva del propietario, email verificado y contraseña segura; nunca convertir su cuenta deportiva ni registrar contraseña/correo en código. Asociar UUID real solo por operación privilegiada a la fila singleton; no publicar el UUID. Configurar y verificar MFA desde el panel. No concederle rol coach. Para revocar acceso, eliminar exclusivamente la asignación privada (no la cuenta deportiva). Si MFA no está disponible, no activar administración.
5. Solo cuando la validación sea satisfactoria, publicar r23 (versión provisional; resolver si hay una publicación concurrente). Comprobar Pages, interfaz móvil y sesión temporal. En caso de incidente, retirar versión de interfaz y revocar los seis RPC públicos a authenticated; conservar reportes y auditoría bajo protección mientras se decide recuperación. No borrar tablas con datos reales. Se puede publicar MOTI Review por separado si la parte de administración debe esperar.

El PR de esta etapa permanece en borrador. No se activaron cobros, servicios pagos, migraciones, perfil propietario ni nuevas recogidas de datos en producción. Revisar al cierre del piloto con evidencia de uso y decisión del propietario.
