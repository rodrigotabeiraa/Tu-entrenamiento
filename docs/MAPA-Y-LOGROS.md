# Mapa muscular y logros personales

En Mi inicio → **Mapa y logros**, el atleta encuentra dos vistas nuevas.
No hay nuevas tablas, escritura adicional de entrenamientos ni cambios
en las rutinas. Los resultados se derivan del historial de la propia
cuenta y se recalculan si se corrige un registro.

## Mapa de actividad

- Vista esquemática frontal y posterior, con zonas seleccionables y una
  lista de botones equivalente para navegar sin el dibujo.
- Esta semana, semana anterior o últimas cuatro semanas, según la fecha
  real registrada en la sesión (si falta la fecha se usa el día programado).
- Gris: 0 series; bordó: 1–3; rojo: 4–7; rosa: 8 o más. Los colores solo
  representan el número de series registradas, no una recomendación de
  volumen, esfuerzo, fatiga o recuperación.
- Se incluyen series marcadas como realizadas, también extras y registros
  históricos conservados. En un combinado, una serie cuenta una vez por
  grupo principal distinto. Por eso la suma por grupo puede superar
  el total de series reales. No se asignan músculos secundarios ni se
  presupone actividad de un grupo ausente del catálogo; lo desconocido
  aparece como Otros.
- Al seleccionar una zona se enumeran los ejercicios y sus series.

## Logros y seguimiento

- Días con registros reales distintos, semanas activas consecutivas y
  seis hitos personales. No se importan asistencias históricas manuales
  para otorgar estos logros.
- Seguimiento de los días programados de esta semana: se registra el día
  cuando hay al menos una serie de su rutina marcada como realizada.
  No exige cumplir todos los entrenamientos, ni añadir series o entrenar
  si se necesita descansar. No hay ranking frente a otros atletas.
- Récords mejorados: solo cuando el máximo de carga registrado de esta
  semana supera una carga previa comparable del mismo ejercicio, con la
  lógica de identidad de Evolución individual. Una primera carga o un
  empate no se anuncian como un récord mejorado. No se prescribe subirla.

Si hay diferencias de sincronización pendientes de resolver, ambas
vistas avisan y esperan a que se resuelva el conflicto. Los datos no
salen de la aplicación, ni se almacenan distintivos o métricas nuevas
en Supabase.

## Pruebas

Ejecutar `node --test tests/*.test.cjs`. Cubren períodos, perfiles,
series incompletas, ejercicios combinados, extras, historial preservado,
nombres escapados, logros comparables y selección de grupo y período
sin soporte gráfico. Comprobar en móvil las dos vistas de la figura,
selección por toque, botones, cambio de período y el retorno a Progreso.
