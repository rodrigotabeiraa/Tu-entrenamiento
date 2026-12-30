# MOTI Coach — candidato piloto r24

## Alcance
Enfoque semanal personalizado en Inicio (versión breve) y Progreso (versión completa).
Ambas vistas comparten los mismos registros y el mismo conteo reconciliado de sesiones
previstas del atleta. Con datos sintéticos se verificaron las dos vistas reales.

- Prioriza sensaciones al límite y revisiones con el entrenador, confirmaciones pendientes
  de cargas/repeticiones, sensaciones voluntarias no registradas y posibles progresiones
  suficientemente respaldadas por confirmaciones. No promueve la progresión si hay
  señales de revisión o esfuerzo al límite.
- Muestra el avance de sesiones previstas (el objetivo lo define el entrenador), sensaciones
  registradas y confirmaciones de ejercicios con datos comparables. No inventa una meta
  cuando falta planificación ni sugiere añadir sesiones al completar la semana.
- Mantiene los consejos diarios, registros, análisis por ejercicio, MOTI Review, mensajes
  y las demás opciones existentes. Si el historial está bloqueado por sincronización,
  no muestra objetivos ni recomendaciones que dependan de esos datos.
- El enfoque usa reglas deterministas dentro del navegador, no un modelo generativo.
  No requiere nuevas tablas, migraciones, permisos, servicios externos, ni escribe
  nuevas métricas o modifica sesiones, rutinas o cargas. No es una prescripción médica.

## Validación del candidato
- Suite completa de Node: 205 pruebas (incluye cinco nuevas de enfoque semanal).
- Prueba local de las vistas reales de Inicio y Progreso en Chromium, con atleta y
  ejercicios ficticios, ancho de pantalla 320 y 390 px y red externa interceptada:
  navegación, prioridad por sensación al límite, medidores 1/3 y cobertura,
  ausencia de desbordamientos horizontales, y ocultación con historial bloqueado.
- Pendiente: revisión del entrenador y prueba con los participantes del piloto
  antes de aprobar/publicar. Este candidato no modifica producción ni datos existentes.

## Fuera de alcance
Conversación generativa, metas personales editables, cambios automáticos a la rutina,
nuevas funciones comerciales, precios o ampliación de permisos. Se evaluarán según el
resultado del piloto y la hoja de ruta vigente.
