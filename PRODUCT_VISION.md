# Visión del producto — Tu Entrenamiento / GYM MOTI

> Documento de dirección del producto, no inventario de lo que ya está implementado. El nombre y la identidad vigentes se mantienen hasta una decisión expresa. La hoja de ruta está en [ROADMAP.md](ROADMAP.md); los criterios técnicos, en [ARCHITECTURE.md](ARCHITECTURE.md).

## Propósito

Evolucionar la aplicación existente hacia una plataforma deportiva SaaS que conecte atletas, entrenadores y gimnasios, con un cuarto perfil de propietario de la plataforma. Una sola aplicación y una base de código compartida, con experiencias y permisos diferenciados. El mercado inicial es Uruguay, con posibilidad de expansión a Latinoamérica.

La propuesta debe resolver problemas reales: entrenamiento y progreso personal, ahorro de tiempo para los entrenadores y gestión deportiva y administrativa para los gimnasios. No se considera validada la demanda ni la rentabilidad por el mero hecho de desarrollar las funcionalidades.

## Los cuatro perfiles

### 1. Superadministrador de plataforma (propietario)

Perfil global, exclusivo del dueño de la plataforma, distinto del administrador de un gimnasio. Su función es administrar el servicio y el negocio, no acceder indiscriminadamente a los historiales personales.

- Dashboard global: usuarios y organizaciones activos/inactivos, altas, uso de la aplicación, suscripciones, crecimiento y estado del servicio.
- Gestión de cuentas, roles y organizaciones: altas, suspensiones, recuperación segura, invitaciones, vinculaciones y soporte. No puede consultar contraseñas.
- Gestión comercial: planes, funcionalidades, límites, pruebas, promociones, altas, renovaciones, cancelaciones, cobros y vencimientos.
- Administración interna del negocio: ingresos, egresos, cobros, morosidad, comprobantes, flujo de caja, presupuestos, rentabilidad e ingresos recurrentes; control de costos de infraestructura e IA; exportación de informes. No sustituye la facturación fiscal autorizada ni la contabilidad profesional.
- Administración técnica: estado de servicios, errores, copias de seguridad, límites de consumo, versiones y avisos de mantenimiento.
- Administración de MOTI Coach: disponibilidad por plan, consumo, calidad de recomendaciones y contenidos.
- Comunicación y soporte: anuncios, solicitudes, notificaciones y sugerencias.
- Seguridad reforzada: autenticación multifactor, auditoría, confirmación de acciones sensibles, privilegios mínimos necesarios y acceso justificado a datos personales. Reservar este rol desde las primeras etapas; ningún usuario comercial puede autoasignárselo.

### 2. Atleta

Una persona puede empezar sin entrenador ni gimnasio y conservar su historial cuando cambia de proveedor.

- Rutinas propias o asignadas, planificación por sesiones semanales, biblioteca de ejercicios e instrucciones.
- Registro de series, repeticiones, cargas, sensación/esfuerzo y entrenamiento realizado.
- Historial, récords, objetivos, evolución de fuerza, gráficos, estadísticas, logros y resúmenes semanales/mensuales.
- MOTI Coach con recomendaciones contextualizadas, explicaciones y seguimiento del progreso.
- Vinculación voluntaria con uno o más servicios de entrenamiento y, cuando corresponda, consulta de su membresía, asistencia, cuotas y avisos.

### 3. Entrenador

Para profesionales presenciales, online o híbridos. El objetivo medible es reducir trabajo repetitivo y mejorar el seguimiento; no obligar a duplicar registros o usar la aplicación durante cada ejercicio presencial.

- Gestión de atletas autorizados, planificación de sesiones, rutinas, plantillas reutilizables, duplicación y asignación.
- Seguimiento de ejecución, asistencia, cargas, volumen, evolución, esfuerzo y constancia.
- Comentarios, informes, alertas, propuestas de ajustes y análisis de MOTI Coach.
- Gestión de pagos/vencimientos propios de sus alumnos cuando corresponda.
- Capacidad de trabajar independientemente o dentro de una o varias organizaciones, con permisos delimitados por cada vínculo.

### 4. Gimnasio

Organización que puede ofrecer a sus socios una experiencia digital bajo su identidad visual, sin mantener una aplicación separada.

- Socios, membresías, altas/bajas, entrenadores y asignaciones.
- Cuotas, vencimientos, pagos, morosidad, ingresos/egresos e informes administrativos de la organización.
- Asistencia, avisos, actividades, clases, rutinas y seguimiento deportivo autorizado.
- Estadísticas de actividad, crecimiento y retención; personalización de marca y, posteriormente, acceso por QR.
- Roles internos: propietario del gimnasio, administración, recepción, entrenador y socio. Cada cuenta solo accede a la información necesaria para sus funciones.
- MOTI Coach para análisis agregado de actividad y gestión en una etapa posterior.

## Cómo se conectan

1. El atleta crea su cuenta y registra sus entrenamientos.
2. Si contrata un entrenador, ambos establecen un vínculo autorizado mediante invitación.
3. El entrenador asigna rutinas y consulta los datos permitidos por ese vínculo.
4. Si el gimnasio utiliza la plataforma, el atleta puede asociar su membresía a la misma cuenta.
5. El historial deportivo personal permanece en su cuenta; desvincularse revoca accesos dependientes del vínculo sin borrar el historial personal ni los registros legítimos de la organización.
6. El propietario de la plataforma administra cuentas, organizaciones y suscripciones desde el panel global.

Una misma identidad puede ejercer varios roles (por ejemplo, entrenador y atleta), con contextos de acceso explícitos. No duplicar cuentas, historiales ni datos por una vinculación.

## MOTI Coach, diferencial central

Debe aportar información basada en datos reales, no mensajes genéricos ni repetitivos.

- Atletas: tendencia de fuerza, progresión, carga/volumen, constancia, estancamientos, objetivos, recuperación, récords, explicaciones y consejos.
- Entrenadores: análisis de sus atletas autorizados, alertas justificadas, informes y sugerencias revisables de ajustes.
- Gimnasios: análisis agregado de asistencia y retención, cuando el módulo correspondiente esté validado.
- Resúmenes y datos deportivos variados, con comparaciones contextualizadas y verificables.
- Distinguir reglas/estadísticas de IA generativa real; no simular capacidades ni inventar información. Explicar motivos, datos faltantes e incertidumbre. No recomendar intervenciones médicas ni sustituir decisiones del profesional; los cambios de una rutina asignada requieren la aprobación que corresponda.
- Priorizar cálculos deterministas reutilizables; si se incorporan proveedores externos, proteger datos, medir calidad, uso y costo y contemplar límites por plan.

## Modelo de producto

Una PWA responsive instalable en móviles y accesible desde navegadores de escritorio. Las aplicaciones nativas y publicación en tiendas son opcionales y posteriores a la validación.

- Atletas: versión gratuita para registro y rutinas esenciales; opción premium para análisis y funciones avanzadas.
- Entrenadores: suscripciones por capacidad y herramientas de seguimiento.
- Gimnasios: suscripciones por capacidad de socios, funciones administrativas y personalización.
- Evitar cobrar dos veces por la misma funcionalidad cubierta por un entrenador o gimnasio. Los derechos de uso deben poder configurarse por plan y contexto.
- Mantener la propiedad del software y monetizar el acceso al servicio. Los precios y condiciones definitivos se definirán tras validar necesidades y disposición a pagar; no están fijados en este documento.
- Los pagos podrán gestionarse de forma manual inicialmente; automatizarlos cuando exista demanda y estén resueltas las obligaciones de privacidad, facturación y soporte.

## Principios de validación

Empezar con la aplicación actual y pilotos controlados. Medir uso recurrente, tiempo ahorrado al entrenador, utilidad para el atleta, necesidades del gimnasio, intención de pago, costos operativos y soporte. No invertir en desarrollo de módulos grandes, servicios de pago, publicidad ni tiendas solo por ampliar el número de funciones. Priorizar lo que resuelve una necesidad comprobable.
