# Actualizaciones y recuperación de entrenamientos

La aplicación de atletas consulta `app-version.json` al abrirse, volver al
primer plano, recuperar conexión, ante un error de sincronización y
periódicamente. Una publicación más reciente muestra un aviso. Nunca
recarga automáticamente. El botón comprueba que los cambios locales sean
duraderos y advierte si quedan cambios sin sincronizar o una sesión abierta.
Las pestañas anteriores a esta versión necesitan una recarga manual inicial.

## Si una sesión queda pendiente

- Conservar la pestaña abierta y no borrar datos de Safari.
- Usar Actualizar para reintentar la sincronización. Descargar el respaldo
  de pendientes si aparece el botón correspondiente.
- Al iniciar sesión, se vuelven a revisar registros locales antiguos de la
  cuenta, incluidos cambios posteriores a una migración previa.
- En Mi resumen se puede importar un informe semanal propio o un respaldo
  de pendientes de la cuenta autenticada. El archivo nunca se publica.
  Si existe una sesión diferente en la nube, el sistema pide revisar ambas
  versiones antes de reemplazarla. Los archivos duplicados no crean sesiones
  nuevas. No borrar el respaldo hasta verificar el resultado.
- Un fallo de almacenamiento o de conexión no se presenta como
  «Sincronizado». Si el almacenamiento local también falla, conservar
  la página y descargar el respaldo.

## Próximas publicaciones

Actualizar conjuntamente el contador numérico y la etiqueta de release en
`assets/app-update.js`, `app-version.json` e `index.html`. Versionar
los enlaces a scripts y estilos que hayan cambiado para evitar una mezcla
de versiones por caché. Ejecutar las pruebas y revisar el flujo de edición,
sincronización y recuperación en móvil. Confirmar la publicación de Pages.

Mantener la compatibilidad del RPC de sincronización con versiones previas
de la app. Si un cambio de API incompatible resulta imprescindible, crear
una nueva versión del RPC primero y mantener el contrato anterior seguro
durante la transición. No volver a conceder escritura directa a la tabla
de sesiones ni eliminar copias locales como medida de actualización.
