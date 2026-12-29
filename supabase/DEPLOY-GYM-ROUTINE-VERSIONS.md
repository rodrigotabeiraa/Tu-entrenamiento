# Publicación de rutinas con versiones

La migración `20261229030000_gym_routine_versions.sql` añade el campo
`version` a la rutina publicada, una tabla de versiones históricas y la
función transaccional `gym_publish_routine`.

La primera versión de cada rutina existente es una copia de su plan
actual, no una reconstrucción de cambios anteriores. Las siguientes
publicaciones guardan una versión nueva únicamente si el plan cambia.
Una versión anterior puede cargarse como borrador y publicarse después
como una nueva versión: no se elimina el historial.

## Comportamiento de la app

- Los ejercicios no iniciados adoptan la nueva programación al abrir el
  día de esta semana o al pulsar «Aplicar nueva rutina».
- Los ejercicios iniciados conservan sus series, repeticiones, cargas y
  objetivo original en esa sesión.
- Cuando se retira o sustituye un ejercicio que tiene registros, queda
  como registro conservado de solo lectura; las series no realizadas
  dejan de contar como pendientes.
- Un movimiento sustituido no hereda las cargas de otro movimiento.
- Los ejercicios extra del atleta no se eliminan.
- Las semanas anteriores no se vuelven a programar.
- Si dos profes o dispositivos intentan publicar desde la misma versión,
  la publicación más reciente no se sobrescribe; el borrador puede
  descargarse y compararse con la rutina publicada.

## Antes de desplegar la rama acumulada

1. Comprueba que todas las migraciones anteriores estén aplicadas en un
   proyecto de prueba y haz una copia de seguridad de la base de datos.
2. En el repositorio ejecuta `node --test tests/*.test.cjs`.
3. Aplica las tres migraciones nuevas en orden: validación de sesiones,
   sincronización compare-and-swap y versionado de rutinas.
4. Publica inmediatamente la nueva versión del frontend y pide a los
   usuarios que recarguen. Las páginas nuevas requieren las funciones y
   columnas nuevas; las antiguas dejarán de escribir por REST directo
   después de las migraciones. Coordina este cambio en una ventana de
   mantenimiento para no presentar un frontend incompatible.
5. Verifica que un atleta no pueda publicar ni editar una rutina por REST,
   que el profe pueda consultar el historial y que dos publicaciones
   concurrentes no destruyan ninguna versión.

Repite manualmente las pruebas de añadir, retirar, cambiar y reordenar
ejercicios sobre un entrenamiento en curso, incluido un registro
pendiente sin conexión. Confirma que el informe y el PDF conservan
las series realizadas y que los ejercicios retirados no cuentan como
trabajo pendiente.

La migración y el flujo interactivo deben validarse en el entorno de
pruebas antes de que los cambios lleguen a producción.

## Registro de publicación · 29/12/2026

Las tres migraciones de esta etapa se aplicaron juntas a producción
mediante una transacción registrada en Supabase como
`20261229034233_gym_moti_release_20261229`. Se comprobó la correspondencia
de los registros originales, la copia interna privada de las tablas
afectadas, las operaciones RPC y las políticas de acceso. Las escrituras
de comprobación se revirtieron dentro de la misma transacción.
GitHub Pages publicó el commit `1bed9def44ef511ad541ba05b5c78c712f8837d1`.

Las migraciones de esta publicación **ya están aplicadas** en producción.
El historial de Supabase registra la ejecución agrupada; no se deben
volver a ejecutar los tres archivos individualmente contra ese proyecto.
Antes de usar `supabase db push` en producción, revisar y reconciliar el
historial local con el remoto. Las migraciones previas al registro se habían
aplicado manualmente.
