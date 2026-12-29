# GYM MOTI r10 — diseño integral

Corrección de la revisión visual de Rodrigo: el diseño inicial de referencia
tenía cuatro bloques prioritarios y un menú inferior. Se adopta esa estructura
con rojo GYM MOTI (no verde lima) y fondo carbón. La insignia original conserva
su color. El verde de estados semánticos, como éxito, permanece.

- Inicio: saludo, sesión del día o próxima rutina, tres indicadores reales,
  MOTI Coach y gráfico de cargas registradas en kg con ejes numéricos,
  línea y área. Sin datos inventados ni estimación de tiempo. Cuando falta
  historial comparable, se indica en lugar de mostrar una curva ficticia.
- La barra inferior Inicio / Rutina / Progreso / Perfil está disponible para
  el atleta durante la sesión y en las otras pantallas, incluida la de resumen.
  Rutina llama a la navegación existente del día pertinente; permanece en la
  sesión si ya está abierta. No vuelve a abrir un entrenamiento si el atleta
  cambia de pantalla mientras se obtiene una actualización del plan.
- Perfil conserva agenda, mensajes, resumen, mapa y logros, recuperación,
  datos corporales, cuenta/contraseña y cerrar sesión (mismos controladores y
  permisos). La campana sigue llevando a mensajes.
- Progreso conserva los filtros, cargas e histórico y da acceso directo a
  mapa/logros y resumen. Se mantiene la navegación de días del entrenamiento.
- La barra del temporizador queda por encima del menú inferior, con espacio
  reservado para ambos y para el área segura del teléfono.
- Una hoja CSS común, cargada tras las reglas anteriores en ambos HTML, aplica
  el color, tarjetas, formularios, botones, listas, diálogos y tipografía al
  atleta (incluido login, sesión, resumen, perfil y progreso) y al área del
  profe. El profe mantiene su menú especializado de gestión.
- No se altera la base de datos, el contenido de las rutinas, las reglas del
  entrenador adaptativo ni la escritura/sincronización de series.

Validación: 144 pruebas automatizadas y análisis de sintaxis de ambos HTML y
módulos; incluyen navegación, preservación de características, gráfico con
cargas reales y posición del temporizador. La comprobación visual real en
Safari/iPhone sigue pendiente: el ejecutable completo del navegador local no
está disponible.
