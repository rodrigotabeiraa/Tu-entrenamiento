# Despliegue de la sincronización segura de sesiones

Esta etapa incorpora dos migraciones de seguridad que deben aplicarse en orden. Si se publica la rama acumulada con versionado de rutinas, sigue también `DEPLOY-GYM-ROUTINE-VERSIONS.md`:

1. `20261229010000_gym_session_validation.sql`: valida el formato de sesiones nuevas o actualizadas sin borrar registros antiguos.
2. `20261229020000_gym_session_compare_and_swap.sql`: agrega la función RPC `gym_sync_session` y retira los permisos de escritura directa a atletas para impedir que un cliente antiguo sobrescriba sesiones sin comprobar la revisión.

## Antes de publicar

- Comprueba las migraciones en un proyecto de prueba o entorno local de Supabase y realiza una copia de seguridad de la base de datos.
- Ejecuta `node --test tests/*.test.cjs` desde la raíz del repositorio.
- Navega con dos cuentas de prueba, verifica que cada atleta solo accede a sus sesiones y confirma que el profe puede seguir consultando los informes.
- Coordina la aplicación de las migraciones y la publicación del frontend actualizado en una ventana de mantenimiento mediante el flujo habitual de Supabase (por ejemplo, `npx supabase db push` **solo** después de verificar el proyecto vinculado y las migraciones pendientes). Pide a los usuarios que recarguen la aplicación. Las versiones antiguas dejarán de escribir directamente después de aplicar la segunda migración, pero conservarán los cambios pendientes en su almacenamiento local.

## Pruebas manuales recomendadas

- Desconecta internet durante una sesión abierta, registra varias series y vuelve a conectarte.
- Cierra la pestaña con cambios pendientes y accede de nuevo con la misma cuenta. Los cambios deben reaparecer y sincronizarse.
- Abre la misma sesión existente en dos dispositivos. Marca series diferentes, sincroniza ambos y comprueba que se conservan las dos modificaciones.
- Cambia el peso de la misma serie a valores distintos desde dos dispositivos: debe aparecer «Resolver diferencias», sin sobrescribir automáticamente la sesión.
- En el diálogo de conflicto, descarga ambas versiones, revisa los datos y elige una. La resolución guarda las versiones originales en el almacenamiento del dispositivo.
- Cierra sesión y accede con otro usuario. No deben mostrarse los entrenamientos pendientes de la cuenta anterior.
- Comprueba la lectura de historiales de más de 100 sesiones en atleta y profe.

## Alcance

Los cambios pendientes se guardan en el almacenamiento local por UUID de cuenta. No se necesita internet para registrar una serie durante una sesión ya abierta. Para iniciar la aplicación desde cero y autenticar una cuenta todavía se requiere conexión; la instalación y apertura totalmente sin conexión pertenecen a una futura etapa PWA.

Si se borra el almacenamiento del navegador o se agota su cuota, puede perderse el acceso a cambios que aún no llegaron a Supabase. Cuando falla el guardado local, la app avisa que no se debe cerrar la página. Las sesiones antiguas diferentes de las de la nube requieren revisión en vez de sobreescribirse por fecha.
