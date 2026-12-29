# Hoja de ruta — evolución de GYM MOTI

Dirección acordada: [PRODUCT_VISION.md](PRODUCT_VISION.md). Restricciones y principios técnicos: [ARCHITECTURE.md](ARCHITECTURE.md) y [AGENTS.md](AGENTS.md).

Este documento describe **fases propuestas**, no estados de implementación ni fechas comprometidas. Antes de programar estas etapas hay que auditar la última versión real del repositorio y acordar el alcance con el propietario. No sustituir tareas ya autorizadas ni asumir que un punto está terminado sin comprobarlo.

## P0 · Seguridad, diagnóstico y continuidad

1. Leer AGENTS.md y revisar rama, estado de Git, módulos, base de datos/migraciones existentes y pruebas.
2. Inventariar funciones por perfil: implementadas y verificadas, parciales, inexistentes; registrar evidencias (archivos, políticas, pruebas).
3. Mapear modelo de datos, autenticación, permisos/RLS, vínculos, dependencias y flujos actuales. Identificar riesgos, datos que deben conservarse y migraciones compatibles.
4. Evaluar qué se reutiliza, alternativas de bajo costo y costo incremental por área (infraestructura, correo, almacenamiento, IA, pagos, soporte).
5. Presentar al propietario un plan ajustado con prioridades y criterios de aceptación. No ejecutar cambios de arquitectura, migraciones, servicios pagos ni publicaciones de producción como resultado de la auditoría sin el alcance autorizado.

Salida: informe de brechas y plan acordado; pruebas de referencia y estrategia de recuperación.

## P1 · Base común y superadministración mínima

- Diseñar identidad única, roles por contexto, organizaciones, relaciones atleta-entrenador y membresías.
- Introducir de manera compatible el rol exclusivo del propietario y un panel mínimo de gestión global de cuentas/organizaciones, con autorización de servidor, MFA y auditoría.
- Definir derechos por plan sin activar cobros ni imponer precios. Revisar separación de datos, permisos y escenarios de usuarios con múltiples roles.
- Conservar todas las rutinas, usuarios, credenciales y registros actuales.

Salida: pruebas de aislamiento y permisos negativos entre usuarios/organizaciones, regresión de los flujos existentes y plan de migración reversible. Sin escalación de privilegios desde el cliente.

## P2 · Experiencia de atleta independiente

- Consolidar flujos existentes y permitir incorporación de atletas sin entrenador.
- Rutinas propias, registro sencillo de entrenamiento, historial y estadísticas.
- Objetivos, biblioteca de ejercicios y vinculación/desvinculación posterior.
- Diseño móvil y PWA, comprobando instalación y comportamiento real en dispositivos seleccionados.

Salida: piloto en el que un usuario sin entrenador pueda registrarse, entrenar y consultar su progreso de principio a fin, sin romper las rutinas asignadas.

## P3 · Entrenadores independientes y multi-organización

- Aislar carteras de atletas y permisos por relación; crear invitaciones y permisos revocables.
- Reutilizar plantillas, planificación actual y flujos de asignación de rutinas.
- Mejorar seguimiento y reportes sin duplicar trabajo.
- Habilitar prueba gradual con entrenadores externos y recoger evidencia de ahorro de tiempo, adopción e intención de pago.

Salida: dos entrenadores de prueba aislados entre sí, un atleta capaz de vincularse o desvincularse de forma segura y los flujos previos funcionando.

## P4 · MOTI Coach como función central (evolución iterativa)

- La mejora de MOTI Coach puede continuar en etapas anteriores si se mantiene acotada y segura.
- Revisar y aprovechar las funcionalidades existentes; ampliar recomendaciones, gráficos y explicaciones con datos reales y criterios comprobables.
- Probar ausencia de datos, estancamientos, comparaciones válidas, recomendaciones no repetitivas y resultados inconsistentes.
- Implementar primero análisis reutilizable para atleta; después vistas y alertas de entrenador. Evaluar IA generativa solo si añade valor frente a reglas y estadísticas.
- Preparar controles de calidad, privacidad, límites de consumo y revisión humana.

Salida: recomendaciones útiles, trazables a datos y comprensibles, sin comprometer permisos ni modificar rutinas automáticamente.

## P5 · Validación comercial inicial (en paralelo con P2–P4)

- Entrevistar atletas, entrenadores presenciales/online y propietarios de gimnasios.
- Piloto voluntario con el equipo actual y una muestra de usuarios externos. Medir uso y retención, tiempo requerido, valor percibido, disposición a pagar y motivos de rechazo.
- Identificar necesidades administrativas concretas antes de construir un sistema integral.
- Revisar prioridades y modelo freemium/suscripciones según resultados.

Salida: evidencia suficiente para decidir qué segmento y módulo merece inversión. Si no hay tracción, iterar o reducir alcance; no asumir rentabilidad.

## P6 · Gimnasios, por incrementos

1. Organizaciones, membresías, roles, asignación de profesores y socios.
2. Asistencia, cuotas/vencimientos y registro de pagos básicos.
3. Reportes administrativos/deportivos, comunicaciones y personalización visual.
4. Solo con demanda comprobada: QR, clases, automatización, funciones avanzadas y análisis agregado de MOTI Coach.

Salida: piloto de un gimnasio con roles internos aislados, cuotas/asistencia gestionables y feedback del propietario y su equipo.

## P7 · Comercialización

- Completar el panel del propietario: planes, derechos, suscripciones, gestión financiera interna, soporte, métricas de consumo, auditoría y alertas.
- Definir términos, privacidad, obligaciones fiscales, facturación, protección de datos, recuperación y procedimiento de soporte antes de aceptar clientes de pago.
- Iniciar gestión manual de cobros donde sea apropiado; automatizar con controles de seguridad y conciliación.
- Página comercial, dominio y eventual nueva identidad, solo al ser aprobados.
- Verificar economía por cliente: ingreso recurrente, costos variables, comisiones, infraestructura, IA y tiempo de soporte. No comprometer gastos sin autorización.

Salida: lista de comprobación de lanzamiento, piloto de clientes de pago autorizado y proceso de alta/baja, cobro y soporte probado.

## P8 · Expansión

Evaluar tiendas móviles, nuevas integraciones, automatización y otros mercados a partir de evidencia. Revisar costos, cumplimiento y escalabilidad antes de cada incorporación.

## Durante todas las fases

- Cambios pequeños, revisables y reversibles; sin reiniciar el proyecto.
- Preservar datos existentes; usar entornos/cuentas de prueba y planes de respaldo.
- Respetar AGENTS.md, pruebas y registro de decisiones. Separar propuestas de hechos verificados.
- Mantener el estado, alcance y prioridades actualizados cuando el propietario apruebe cambios.
