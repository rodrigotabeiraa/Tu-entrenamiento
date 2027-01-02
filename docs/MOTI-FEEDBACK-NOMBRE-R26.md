# MOTI Feedback — nombre del remitente (r26)

## Alcance del piloto

En Ayuda y sugerencias, atleta y entrenador pueden compartir voluntariamente su nombre de perfil con MOTI Admin en cada reporte nuevo. La casilla empieza desmarcada y vuelve a estarlo después de enviar. La bandeja del propietario verificado con MFA muestra el nombre y el rol cuando existe permiso de ese reporte; de otro modo muestra el rol y «Nombre no compartido o no disponible». El historial propio muestra si se compartió el nombre.

No se identifica retroactivamente ningún reporte. La base guarda el consentimiento, no una copia del nombre: se consulta el nombre de perfil actual en el servidor, de modo que una modificación o eliminación del perfil también se refleja en la bandeja. No se exponen identificadores de usuario, correo, credenciales ni datos deportivos. Se conservan la autorización del remitente, acceso del propietario con MFA, auditoría, respuestas privadas, límite diario y reintentos idempotentes. Los clientes anteriores mantienen su envío sin nombre.

## Publicación (requiere autorización)

1. Verificar el esquema y permisos reales en Supabase antes de aplicar la migración aditiva `20270102125015_moti_feedback_sender_name.sql`. No modifica perfiles, entrenamientos ni contenido de reportes existentes. El valor por defecto para los reportes previos es falso.
2. Comprobar que el nuevo RPC esté disponible y que sigue funcionando el RPC anterior. Validar permisos sin modificar datos deportivos ni crear reportes reales de prueba.
3. Publicar el frontend r26 solo después de la migración y verificar su despliegue.
4. Si es necesario, volver al frontend anterior. Para ocultar inmediatamente los nombres en la API, aplicar previa autorización `supabase/proposals/rollback_moti_feedback_sender_name.sql`; restaura la bandeja anterior sin borrar reportes, respuestas ni consentimientos. No elimina el nuevo endpoint ni la columna, para conservar compatibilidad con clientes en caché.

## Verificación local

- Suite Node: 217 pruebas aprobadas.
- PostgreSQL aislado (PGlite): pruebas de piloto existentes y `tests/pilot-named-feedback-db-check.mjs` aprobadas. Verifican migración con reportes previos, clientes anteriores, consentimiento, roles, MFA, respuestas, límite diario, reintentos, auditoría y recuperación.
- Navegador con datos sintéticos: `tests/admin-entry-browser.cjs` aprobado, 62 peticiones simuladas, cero errores. Incluye envío y respuesta, nombre mostrado como texto, y controles a 320 y 390 px.
- Sin acceso a identidades de reportes reales ni cambios en producción durante el desarrollo.

## Aplicación en producción

Autorizada el 02/01/2027. Migración registrada por Supabase con versión `20270102125015`. Confirmadas las funciones existentes y nuevas, permisos privados intactos, denegación de acceso sin sesión y reportes previos sin consentimiento. El asesor de seguridad no mostró alertas nuevas; las advertencias anteriores quedan fuera del alcance de este cambio. No se crearon reportes de prueba en producción.
