# Radar del profe r14
- Consola con tarjetas de prioridad, estados, buscador por atleta y filtros por alertas, propuestas, sin alertas y sin actividad.
- Las alertas se marcan como revisadas; las propuestas pueden aceptarse para evaluar presencialmente, editarse con nota o descartarse. Todas las decisiones son definitivas para la señal concreta; un cambio de evidencia genera una nueva señal.
- La clave estable se calcula a partir del atleta, tipo, origen y evidencia. La asistencia sin actividad se vuelve a recordar semanalmente. Los datos no confirmados, importados, incompatibles o futuros no califican para progresión.
- Tendencia estable: tres sesiones recientes confirmadas, comparables, carga y repeticiones idénticas y al menos una exigencia sin margen amplio. No se diagnostica estancamiento ni se sube el peso automáticamente.
- Las revisiones se guardan en Supabase, de forma privada para el profe, sin alterar rutinas ni sesiones. El historial muestra las 50 intervenciones más recientes y las señales actuales se consultan por clave.
- Si el profe elige enviar un mensaje, se registra de forma atómica con la decisión en el canal privado existente. El atleta lo verá en Mi profe al actualizar. No hay push ni envío automático, y descartar no envía mensajes.
- La propuesta aceptada es una decisión de seguimiento, no una publicación ni un cambio de carga. Para actualizar el plan, seguir usando Revisar rutina y Publicar rutina.
- RLS: solo coaches autenticados leen y crean revisiones, con destinatario activo, atribución por auth.uid, sin update/delete. El trigger de mensaje invoca los permisos del usuario y RLS existente; la revisión y la notificación se guardan juntas.
- Pruebas locales: node --test tests/*.test.cjs. Probar en navegador móvil/escritorio; en producción usar una alerta real únicamente cuando el profe decida revisarla.
