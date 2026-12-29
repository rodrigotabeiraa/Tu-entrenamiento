# GYM MOTI r8 — inicio y estabilidad

## Nuevo inicio del atleta
- Resumen de la rutina actual, día de entrenamiento de hoy o próximo día
  programado de esta semana, y acceso directo al día seleccionado.
  En días sin plan próximo, puede consultar el plan semanal; no invita a
  recuperar entrenamientos perdidos o añadir carga para cumplir una racha.
- Series previstas realizadas y extras por separado. La vista reconcilia
  una copia del plan con el historial actual, sin escribir registros.
- Tres días de rutina, días activos y series registradas de la semana.
  La pantalla no indica una sesión completada por el simple hecho de
  abrirla. Mantiene la advertencia de conflictos de sincronización.
- Accesos rápidos a progreso, mapa, recuperación, datos corporales y
  cuenta. Cálculos costosos de progreso se ejecutan al abrir esa sección.
- Mi profe muestra la fecha del mensaje recibido más reciente y el
  estado de la decisión de alternativa más reciente. La marca “Nueva”
  es local en este navegador y desaparece cuando la respuesta se
  muestra en Mi profe. No es un recibo de lectura compartido ni una
  notificación push. No se almacenan textos de mensajes en esa marca.
- Los borradores de conversaciones se mantienen solo en memoria de la
  página autenticada, separados por remitente y destinatario; se eliminan
  al cerrar la sesión o recargar la página. Los mensajes enviados se
  mantienen en Supabase. Si falla una respuesta de envío, el reintento
  usa el mismo ID y verifica el mensaje exacto.

## Rutinas y borradores (etapa 3)
Cada cambio válido de una rutina no publicada se guarda localmente por
identificador de profe y atleta, con su versión publicada de origen y una
revisión local. Al volver a iniciar sesión se recupera ese borrador. Si
otro profe publicó una versión mientras tanto, se mantiene el conflicto
y no se sobrescribe el plan; la revisión local también detecta cambios
en otra pestaña antes de guardar (no sustituye el bloqueo transaccional
de Supabase). Se dispone de Descargar borrador y Descartar y cargar
publicada. Si algún campo es temporalmente inválido, se conserva el
último borrador válido y se indica el problema. El borrador local no se
sincroniza entre dispositivos ni se publica automáticamente.

## Seguridad
Aplicar primero `supabase/migrations/20261229110000_gym_access_hardening.sql`.
La vista de mediciones del profe conserva nombre y columnas de la API;
opera con Security Invoker y una proyección restringida en
`gym_security` (esquema no expuesto). Mantiene la RLS del origen sin
permitir al profe acceder a edad y sexo de otros usuarios. Se revoca la
ejecución de dos funciones de triggers a los roles de la API. Los RPC
de sincronización y publicación conservan sus comprobaciones de identidad
y versión. No se elimina ni modifica ningún registro de entrenamientos
o rutinas.

## Estado de etapas 2 y 3
Las migraciones se publicaron previamente y fueron verificadas de nuevo:
la prueba transaccional de sincronización confirmó que una revisión
obsoleta no sobrescribe un registro; la de publicación confirmó que se
genera un historial, una versión obsoleta no publica y los registros
del entrenamiento permanecen intactos. Se revirtieron todas las pruebas.
Se verificó también que los atletas no puedan publicar rutinas.
Falta la validación visual/interactiva desde los celulares de los
usuarios. El modo totalmente offline al volver a abrir la app cerrada
y la instalación PWA pertenecen a una etapa posterior; se mantiene el
guardado local y reintento de sesiones de la etapa 2.
