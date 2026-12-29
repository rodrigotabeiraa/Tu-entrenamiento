# Diario de recuperación y alternativas de ejercicios (r6)

## Mi inicio → Recuperación

Registro voluntario por fecha: horas de sueño, calidad del descanso,
energía y cansancio (todos opcionales; al menos uno para guardar).
Se puede consultar, editar o borrar el diario. No calcula un diagnóstico,
un índice de recuperación ni recomienda cambiar cargas o rutinas.

Los datos se conservan exclusivamente en el almacenamiento local del
navegador, en una clave separada por identificador de cuenta. No se
envían a Supabase ni se comparten con el profesor. No es almacenamiento
cifrado; quien tenga acceso al navegador podría inspeccionarlo. El diario
no se sincroniza entre dispositivos. Para conservarlo al cambiar de
dispositivo, descargar el respaldo JSON e importarlo desde la misma
cuenta; las fechas existentes nunca se reemplazan en la importación.
Eliminar datos del navegador sin respaldo puede destruir el diario.

## Rutina → Máquina ocupada / alternativa

Puede abrirse una alternativa temporal para un ejercicio individual de
repeticiones con series pendientes y grupo principal conocido. Se
proponen movimientos del catálogo clasificados en el mismo grupo,
excluyendo los ya incluidos en el plan de ese día. No se supone que dos
máquinas sean intercambiables ni que compartan carga. No se proponen
alternativas para ejercicios combinados o por tiempo.

El atleta confirma que lo consultó con el profesor y registra las
series y repeticiones acordadas. La casilla es una declaración del
atleta, no una aprobación realizada por el profesor dentro de la app.
El ejercicio alternativo se añade con su propio ID, como extra
vinculado al original. Comienza sin pesos ni series hechas. El original
queda intacto con sus series pendientes; el modo en vivo puede dirigir
al atleta a la alternativa si cubre todas las series pendientes. El total previsto no se modifica: lo
realizado en la alternativa aparece como extra, tanto para el atleta
como en el informe del profesor y los PDF. El mapa muscular recoge los
ejercicios efectivamente registrados. Los extras no generan una
recomendación adaptativa de cargas.

No cambia el plan publicado, las tablas de Supabase ni el mecanismo
de sincronización. Si cambia la rutina o se abre una versión anterior,
la alternativa permanece como ejercicio extra en el registro histórico.
Si dos dispositivos modifican la sesión en conflicto se conserva el
mecanismo de revisión explícita existente.
