# AGENTS.md — Tu Entrenamiento / GYM MOTI

Estas instrucciones aplican al repositorio completo. El objetivo es evolucionar la aplicación de entrenamiento de forma gradual, segura y verificable, manteniendo la experiencia y los datos de los usuarios actuales.

## Forma de trabajo

- Lee primero el pedido y el código relevante. Revisa el estado de Git, los cambios existentes y la rama de trabajo; usa la última versión antes de editar.
- Divide las tareas grandes en etapas con un objetivo claro. Prioriza errores y seguridad, luego funcionalidades y finalmente refinamiento visual.
- Reutiliza los componentes, funciones y estilos existentes. Haz cambios pequeños, coherentes y limitados al alcance acordado; evita volver a implementar sin necesidad.
- Continúa de forma autónoma dentro de la etapa autorizada. No te detengas tras cada cambio menor si puedes seguir y verificarlo.
- Consulta antes de decisiones que impliquen modificar o borrar datos reales, debilitar seguridad, cambiar servicios de producción fuera del alcance, realizar acciones irreversibles o generar costos.

## Arquitectura y experiencia

- La aplicación web usa `index.html` y módulos JavaScript/CSS en `assets/`. Revisa los módulos asociados antes de introducir lógica adicional en el HTML principal.
- Supabase gestiona el almacenamiento, la autenticación y los permisos. Conserva las migraciones y funciones en sus ubicaciones existentes dentro de `supabase/`.
- Mantén la separación clara entre las funciones de atleta, entrenador y futuras funciones de gimnasio.
- La frecuencia semanal se expresa en sesiones, no en días de la semana fijos. No reasignes ni alteres rutinas ya existentes al modificar este flujo.
- Respeta el diseño actual y el enfoque móvil: navegación, controles táctiles, formularios, consistencia visual y legibilidad. No cambies el nombre ni la marca sin una indicación expresa.

## Datos y seguridad

- Preserva rutinas, historial de entrenamiento, pesos, repeticiones, perfiles y credenciales existentes. Nunca utilices cuentas ni datos reales para experimentos que los modifiquen; usa datos o cuentas de prueba.
- Valida los permisos de cada rol en el servidor y en las políticas de acceso de Supabase, no solo en la interfaz. No desactives RLS para solucionar errores ni concedas permisos más amplios de lo necesario.
- No incluyas claves de servicio, tokens, contraseñas ni otros secretos en el código cliente, los commits, registros o documentación. Mantén las credenciales privilegiadas exclusivamente en el servidor.
- Conserva el flujo de contraseña temporal y restablecimiento seguro; los entrenadores no deben poder leer contraseñas personales de los atletas.
- Si una migración o modificación de datos es necesaria, explica sus efectos y prepara una forma de recuperación antes de aplicarla. Evita operaciones destructivas en producción.

## Pruebas y verificación

- Busca y ejecuta las pruebas existentes relacionadas con los cambios. Agrega pruebas de regresión para errores corregidos y funcionalidades nuevas cuando corresponda.
- Antes de una publicación de código, ejecuta la suite completa disponible y comprueba los flujos afectados desde la interfaz que usan los usuarios. Verifica especialmente inicio de sesión, creación de atletas, sesiones semanales, registro de series, sincronización y permisos cuando cambien.
- Revisa tanto los estados correctos como los errores, los límites y el acceso desde otros roles. No declares que algo funciona si no se ha podido verificar.
- Para cambios exclusivamente documentales, basta con revisar el contenido y el diff; no es necesario ejecutar toda la suite.
- Si actualizas un módulo que se carga con versión o modifica el sistema de caché, revisa las referencias y el mecanismo de actualización de la aplicación según el patrón existente.

## Git y entregas

- Evita sobrescribir cambios de otras tareas. No uses force-push ni reescribas el historial compartido. Si hay otro agente trabajando, coordina el alcance y revisa el estado remoto antes de integrar tus cambios.
- Mantén los commits enfocados y descriptivos. Revisa el diff antes de guardar o publicar cambios; no incluyas archivos ajenos a la tarea.
- Sigue el flujo de publicación del repositorio cuando la tarea lo autorice. Si la publicación requiere una operación de producción no autorizada, detente antes de realizarla.
- Al terminar cada etapa, presenta un resumen breve: archivos o funciones modificados, pruebas realizadas y resultados, riesgos o limitaciones, y siguiente paso. Conserva en documentación del repositorio el contexto técnico útil para futuras etapas, sin registrar datos privados.
