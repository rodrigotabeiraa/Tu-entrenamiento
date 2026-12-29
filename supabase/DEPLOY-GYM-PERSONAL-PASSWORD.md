# Contraseña personal obligatoria (r18)

Las cuentas ya existentes no se migran ni se restablecen: solamente la creación o el restablecimiento por el profe marca la cuenta como pendiente mediante `gym_password_change_required` en los metadatos administrados por Supabase Auth.

1. Aplicar la migración `20261229200444_gym_required_personal_password.sql` (producción: aplicada).
2. Publicar el frontend r18, compatible con cuentas con y sin el indicador.
3. Desplegar `supabase/functions/gym-user-admin/index.ts` conservando la verificación JWT del endpoint.

Al completar el cambio, la función verifica el token, el perfil activo del propio atleta, la contraseña temporal actual y que la nueva contraseña sea distinta. La contraseña y el indicador se actualizan a través de Auth, nunca se almacenan en la aplicación. El cliente pide ingresar de nuevo. Las políticas consultan el indicador actualizado en el servidor, y las sesiones previas al cambio no acceden a datos de entrenamiento. La función de sincronización aplica la misma comprobación.

Pruebas: `node --test tests/*.test.cjs`. En la base de datos se probó dentro de una transacción revertida una cuenta sintética (sin persistirla): bloqueo pendiente, bloqueo de sincronización, sesión antigua rechazada, nueva sesión autorizada y nuevo restablecimiento bloqueado. Para una prueba integral del formulario, crear una cuenta ficticia desde el profe, ingresar con la contraseña temporal, cambiarla, ingresar con la nueva, restaurarla desde el profe y repetir. No utilizar las cuentas de atletas reales para esta prueba.
