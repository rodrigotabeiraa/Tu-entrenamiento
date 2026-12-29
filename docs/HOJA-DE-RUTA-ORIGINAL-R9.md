# GYM MOTI — seis propuestas originales y actualización r9

Referencia: primera revisión del repositorio y concepto de inicio compartido
por Rodrigo (fondo carbón, acento verde lima y tarjetas). Los seis apartados de
la propuesta **no son** las tres etapas técnicas de seguridad, sincronización
y versiones de rutinas desarrolladas posteriormente.

## 1. Problemas detectados

- Prioridad crítica: contraseñas en almacenamiento local; inyección de HTML
  en informes. Se corrigió el almacenamiento de credenciales y se reforzaron
  el renderizado y la validación de informes.
- Alta: sobrescrituras entre dispositivos y actualización de planes; se
  implementaron cola, conflictos, revisiones, versiones y recuperación.
  La publicación de rutinas y sincronización se verificaron con transacciones.
- Alta: privacidad de información histórica del repositorio. Queda revisar y
  migrar la asistencia manual antigua incluida en el código público; no se
  debe retirar sin plan de conservación de datos. Revisar los permisos restantes.
- Media: historial paginado, modularización, días de entrenamiento flexibles
  y pruebas. Hay paginación, módulos y pruebas; la app aún está estructurada
  para lunes, miércoles y viernes y mantiene dos HTML grandes.

## 2. Mejoras innovadoras

| Propuesta | Estado |
|---|---|
| MOTI Coach | Reglas explicables de progresión y esfuerzo; nueva tarjeta del inicio. Falta IA conversacional y recomendaciones contextualizadas con aprobación del profe. |
| Mapa muscular interactivo | Implementado: grupos, series y evolución. |
| Progresión inteligente | Implementada de forma conservadora: histórico de cargas, comparación de sesiones confirmadas y revisión del profe. Falta ampliar tipos de ejercicios. |
| Análisis de técnica por cámara | Pendiente; consentimiento y privacidad, sin prometer diagnóstico ni precisión de un entrenador. |
| Modo entrenamiento en vivo | Implementado: serie pendiente, descansos, referencias y navegación. Vibración sujeta a soporte del navegador; no equivale a funcionamiento offline completo. |
| Logros, niveles y desafíos | Logros, constancia y récords implementados; faltan niveles y desafíos ampliados. No incentivar carga, dolor ni entrenar cuando corresponda descansar. |

## 3. Nueva pantalla de inicio — r9

El concepto original mostraba saludo, tarjeta de entrenamiento del día,
tres indicadores, MOTI Coach y evolución de fuerza. En r8 el inicio conservaba
el rojo y resolvía la navegación; r9 adapta la estética de la propuesta:
- Cabecera compacta GYM MOTI verde lima con acceso a novedades y cuenta,
  sin ocultar estados o acciones de sincronización.
- Nombre del atleta, grupos planificados, ejercicios y series de la sesión
  de hoy (o próxima rutina). No incluye duración inventada; el ejemplo de
  45 minutos no era un tiempo medido.
- Indicadores: sesiones planificadas totalmente realizadas / previstas,
  ejercicios que superaron un máximo comparable este mes y semanas
  consecutivas con al menos una serie registrada. No sumar marcas de
  asistencia histórica a la constancia ni contar el primer registro como récord.
- MOTI Coach muestra una observación derivada de reglas o un récord registrado;
  nunca afirma que el profe haya propuesto cambios sin evidencia. Sigue siendo
  explicable, no una IA generativa. Las respuestas reales del profe están en
  Mi profe y la campana permite consultarlas.
- Evolución de la carga registrada en kg (convertida desde lb) con puntos
  de sesiones por movimiento; si solo existe una, no afirmar una tendencia.
  Ante conflictos de sincronización se ocultan récords, constancia y tendencia.
- Se mantienen agenda, resumen semanal, mapa, recuperación, datos corporales,
  progreso y cuenta. La estética r9 se limita al inicio del atleta; el área de
  entrenamiento, cuenta, profe y login mantienen sus estilos anteriores.
- No se cambia ninguna tabla de Supabase ni ningún registro de entrenamiento.

## 4. Mejoras para el área del profe

Radar, plantillas, biblioteca, comunicación directa, tendencias, historial
de versiones y sustituciones con aprobación: disponibles. Pendientes:
biblioteca personalizada más avanzada, observaciones específicas por serie
o sesión y encuesta de recuperación compartida **voluntariamente**. El diario
actual es privado y local; no se comparte sin consentimiento.

## 5. Plan de desarrollo recomendado (original)

- 1.1 Seguridad y estabilidad: implementaciones principales desplegadas;
  revisión continua de permisos, privacidad y pruebas reales.
- 1.2 Aplicación móvil: rediseño de inicio (r9), modo en vivo disponible.
  Próximo: PWA, offline al reabrir, control de actualización y pruebas iOS.
- 1.3 Progreso avanzado: mapa, récords, logros y radar disponibles;
  ampliar desafíos, visualizaciones y programación semanal flexible.
- 2.0 MOTI Coach: ampliar asistencia al atleta y al profe; no publicar
  recomendaciones automáticas ni cambiar objetivos por cuenta propia.

## 6. Ideas de mayor valor (priorización original)

| Idea | Impacto | Dificultad |
|---|---|---|
| Progresión inteligente | Muy alto | Media |
| Radar de atletas | Muy alto | Media |
| Modo sin conexión | Alto | Media |
| Mapa muscular | Alto | Media |
| Logros | Alto | Baja |
| MOTI Coach | Muy alto | Alta |
| Cámara | Alto | Muy alta |

La recomendación original fue resolver problemas críticos, desarrollar
progresión inteligente y rediseñar el inicio, conservando el control del profe.
Después de r9: PWA y offline robusto, ampliar MOTI Coach, área del profe y logros,
y por último análisis de técnica (mayor complejidad y privacidad).

### Validación r9
Se verificaron sintaxis y pruebas automatizadas (141). No se pudo ejecutar el
navegador local porque el binario de Chromium no está instalado; sigue
pendiente una comprobación visual en Safari/iPhone con una cuenta real.
