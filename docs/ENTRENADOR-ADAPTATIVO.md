# Entrenador adaptativo · Primera versión

La evaluación se realiza en el navegador con reglas explícitas, sin servicios
de IA externos ni cambios automáticos de peso, repeticiones o rutina. Usa
exclusivamente los registros de entrenamiento de la cuenta autenticada, sin
datos corporales. La sensación del atleta se guarda en la misma sesión y el
profe puede verla en los informes web.

## Flujo

1. En Inicio → Progreso, el entrenador muestra qué ejercicios tienen datos
   suficientes para revisar la progresión y cuáles requieren más registros.
2. En cada ejercicio individual compatible se muestran sesiones comparables
   previas, con la carga en libras y kilogramos y su estado de confirmación.
3. El atleta puede registrar voluntariamente su sensación de esfuerzo en
   cualquier ejercicio, incluso sin carga o antes de completar las series.
   En movimientos compatibles, cuando todas las series previstas tienen
   carga positiva y repeticiones, puede confirmar además los datos exactos.
4. La confirmación queda ligada a los valores concretos de cada serie. Si se
   edita la carga, las repeticiones o una serie, la confirmación anterior ya
   no es válida, pero la sensación subjetiva se conserva. Una mezcla de cambios entre dispositivos tampoco la preserva
   si los datos no coinciden con los que el atleta confirmó.

## Reglas conservadoras

- **Posible progresión:** en dos sesiones previas recientes, con idéntico
  ejercicio, objetivo y carga constante, se completó el máximo de reps
  previsto y el atleta confirmó que tenía margen de al menos tres reps.
  La decisión queda en manos del profesor y del atleta; hay que comparar el
  mismo equipo y mantener una técnica controlada.
- **Consultar al profe:** el último registro confirmado no alcanzó el
  mínimo previsto o resultó al límite.
- **Carga estable:** al menos tres sesiones recientes con la misma carga y
  repeticiones mínimas alcanzadas; no se diagnostica un estancamiento.
- **Consolidar:** último objetivo mínimo conseguido, pero sin evidencia
  suficiente para recomendar revisar un incremento.
- **Recopilando datos:** sin confirmación, con historial antiguo, cambios
  de objetivo o diferencias de sincronización pendientes.

No se considera una sesión del mismo día de rutina de la semana actual
como un entrenamiento anterior. Se revisan hasta cuatro sesiones
de las últimas ocho semanas; no se extrapolan cargas de ejercicios
reemplazados, extras, series extra ni atletas diferentes. Las repeticiones
prellenadas y el historial sin confirmación son solo referencias.

No se calculan recomendaciones para superseries, ejercicios por tiempo,
objetivos por lado, ejercicios sin carga positiva ni movimientos con
prescripción ambigua. La app no puede verificar la técnica ni cuál es el
incremento mínimo de una máquina. No es un diagnóstico ni reemplaza la
supervisión del profe.

## Radar del profe

El área del profe reúne señales del historial sincronizado de atletas activos:
sesiones con marcas, sensaciones registradas, ejercicios con propuestas para
revisión y accesos a informes y rutinas. Es una vista de revisión, no una
autorización automática para cambiar las cargas o publicar planes.

## Compatibilidad y pruebas

No requiere migraciones de Supabase: `effortFeedback` y `adaptiveFeedback` se guardan como
propiedades opcionales del ejercicio en la estructura JSON existente, utilizando
la sincronización compare-and-swap. Los registros antiguos siguen válidos.
El PDF existente no incorpora todavía la sensación; el informe web sí.

Ejecutar `node --test tests/*.test.cjs`. Probar además en móvil y escritorio:
con una cuenta de prueba, completar series, confirmar, cambiar una
repetición, comprobar que se exige confirmar otra vez, recargar y verificar
que el profe ve la sensación confirmada. Comprobar el caso sin historial.
