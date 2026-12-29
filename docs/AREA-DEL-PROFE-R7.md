# Área del profe r7 — plantillas, mensajes y solicitudes

## Biblioteca (profe → Plantillas)
- Seleccionar una rutina como origen y guardar sus ejercicios bajo un nombre
  reutilizable. La copia contiene exclusivamente la programación (días,
  nombres de ejercicios, tipos, series, repeticiones, indicaciones y partes).
  No incluye el nombre de la cuenta de origen, pesos, registros, esfuerzo
  ni identificadores del historial.
- Elegir un atleta activo, previsualizar y cargar la plantilla como
  borrador. La app pide confirmación si hay un borrador previo. No se
  publica automáticamente. Revisar los ejercicios y usar Publicar rutina;
  se mantiene el mecanismo de versiones y detección de conflictos.
- Un movimiento inequívoco del mismo día conserva su identidad previa;
  otros reciben una nueva. Esto mantiene la separación del historial.
- Eliminar una plantilla no afecta ninguna rutina ya publicada. Las
  plantillas pertenecen al profe que las creó.

## Comunicación (Mi inicio → Mi profe / Profe → Mensajes)
- Conversaciones por atleta en Supabase, con remitente autenticado y
  fecha de creación del servidor. Cualquier cuenta autorizada con rol
  de profe puede consultar y responder; un atleta solo accede a lo suyo.
- Requiere conexión. Actualizar para consultar nuevas respuestas; no
  tiene notificaciones push, archivo, edición o borrado de mensajes ni
  envío offline. Un mensaje enviado no puede cambiarse desde la app.
  Los textos no se comparten en informes ni en el diario de recuperación.

## Aprobación de alternativas
- En la rutina, Buscar alternativa temporal → elegir ejercicio y las
  series/reps propuestas → Solicitar aprobación. El profe verá los
  pendientes en Mensajes y alternativas; puede aprobar o rechazar con
  indicaciones. Consultar respuesta desde el diálogo o Mi profe.
- La solicitud pertenece al atleta, versión publicada, semana, día,
  ejercicio original, alternativa, series y repeticiones exactos.
  Requiere una rutina actual publicada. Una aprobación previa no sirve
  para una combinación diferente; debe enviarse otra solicitud.
- El servidor atribuye y fecha la decisión del profe; solo se puede
  resolver una vez. Las solicitudes de versiones anteriores no se
  pueden aprobar; el profe puede rechazarlas. Si se actualizó la rutina,
  abrirla de nuevo y consultar las opciones vigentes.
- Registrar con aprobación comprueba nuevamente el estado autenticado
  antes de crear el ejercicio extra. El ID de aprobación en el registro
  es una referencia: la decisión oficial es la fila protegida en
  Supabase, no una afirmación del registro del alumno.
- Se conserva la opción de registrar con confirmación personal del
  profe para entrenar sin aprobar desde la app (p. ej. consulta presencial).
  Esa opción no crea una aprobación digital. Ninguna alternativa marca
  como realizadas las series del ejercicio original.

## Tendencias (Profe → Informes → Evolución individual)
- Analiza tres sesiones recientes (hasta seis semanas entre primera y
  última, última reciente), de la misma identidad, mismo día, mismo
  objetivo y carga uniforme, con serie, reps y exigencia confirmadas.
  No utiliza informes importados manualmente, extras, sesiones futuras
  ni rutinas con borradores/conflictos pendientes.
- Separa variaciones de peso con mismas repeticiones, variaciones de
  repeticiones con igual carga y cambios mixtos. La estabilidad de las
  tres mediciones no demuestra estancamiento ni indica automáticamente
  que haya que subir la carga; es una observación para conversar.

## Despliegue
Primero aplicar la migración aditiva
`supabase/migrations/20261229100000_gym_coach_workspace.sql`.
Crea tres tablas con RLS y privilegios explícitos; no altera tablas de
entrenamientos, mediciones ni rutinas. Luego publicar los archivos web
de r7. Las versiones antiguas siguen funcionando sin dichas pantallas.
Las comunicaciones y solicitudes no tienen almacenamiento local ni
forman parte del mecanismo de recuperación de sesiones.
