# Modo entrenamiento en vivo y evolución individual

## Atletas

En la rutina, el botón **Modo en vivo** permite enfocar una serie pendiente
sin buscar entre todas las tarjetas. Usa los mismos campos y la misma
sincronización de la vista clásica. No marca series ni cambia cargas por
activar/desactivar el modo. **Ver todas las series** abre los registros
anteriores para editar; **Ejercicios** recupera la lista. La técnica y
sugerencias del entrenador quedan en una sección desplegable. Al terminar
el ejercicio, la exigencia sigue disponible. El botón Siguiente pendiente
busca otro ejercicio activo con series sin marcar; al concluir el día
permite ver el resumen.

El próximo descanso puede configurarse en 60, 90, 120 o 180 segundos.
Durante el descanso se puede pausar, continuar, omitir o agregar 30
segundos. El temporizador usa un vencimiento real, no un contador de
pestaña, y conserva su estado en este navegador. Las preferencias de
vista y duración están aisladas por cuenta en este dispositivo; no se
sincronizan a otros teléfonos ni requieren migraciones.

En Inicio → Progreso → Evolución por ejercicio, seleccionar un movimiento
muestra su última carga máxima registrada, mayor carga histórica y hasta
12 sesiones recientes. Solo usa series realizadas con una carga positiva
registrada o heredada según la regla de la app. Las cargas se presentan
en lb y kg; no se estiman cargas máximas de una repetición ni se sugieren
incrementos automáticamente. Identidades y movimientos distintos se
mantienen separados, incluso cuando tienen el mismo nombre. Esto puede
dejar ejercicios extra o históricos con una sola sesión comparable.

## Profe

En Informes → Evolución individual se selecciona un atleta y luego un
ejercicio. Se usa el historial de sesiones de ese atleta obtenido por el
área del profe; se excluyen informes JSON importados manualmente. El
selector no mezcla perfiles ni cambia rutinas.

## Verificación

Ejecutar `node --test tests/*.test.cjs`. Las pruebas cubren navegación,
preferencias, plazos del temporizador, cargas registradas, perfiles,
ejercicios combinados y filtrado de informes. En el iPhone, probar
activar/desactivar la vista, editar una serie ya realizada, terminar un
ejercicio y registrar exigencia, escoger una duración de descanso y
volver al inicio. Confirmar «Sincronizado» y comprobar el historial.
