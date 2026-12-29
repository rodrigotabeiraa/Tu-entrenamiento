# Visión del producto — Tu Entrenamiento / GYM MOTI

> Dirección vigente del producto. Sustituye la propuesta anterior de un ecosistema de perfiles conectados: son tres productos comerciales independientes, con una sola plataforma. No implica que las funciones estén implementadas ni autoriza adelantar desarrollos fuera del alcance actual. Ver [ROADMAP.md](ROADMAP.md), [ARCHITECTURE.md](ARCHITECTURE.md) y [AGENTS.md](AGENTS.md).

## Propósito y jerarquía

Evolucionar la aplicación existente hacia un SaaS deportivo, sin empezar de cero. Mercado inicial Uruguay; expansión según la validación. Mantener una base de código y una infraestructura comunes, con espacios de trabajo independientes.

- **Superadministrador:** propietario de toda la plataforma y responsable de su administración global.
- **Producto Atleta individual:** cuenta personal, gratuita o premium.
- **Producto Entrenador:** espacio privado del entrenador y sus atletas incorporados.
- **Producto Gimnasio:** espacio privado de la organización, con su marca, socios y entrenadores internos.

No habrá buscador, marketplace, catálogo público de entrenadores/gimnasios, ni vinculación entre productos comerciales. Un atleta independiente no ve ni se conecta a entrenadores o gimnasios desde su producto. Los atletas de un entrenador o gimnasio pertenecen a su correspondiente espacio de trabajo. Los entrenadores de un gimnasio tienen un rol interno, sin contratar otra suscripción para ejercerlo. No otorgar acceso a otros ámbitos por compartir identidad, correo o identificadores. Se mantiene la protección, acceso a datos propios y posibilidad de exportación/recuperación que corresponda, sin transferencia automática entre productos.

## Superadministrador (propietario de la plataforma)

Perfil exclusivo, distinto del administrador de un gimnasio. Control global de usuarios, organizaciones, planes, operaciones y soporte, sin acceso indiscriminado a información deportiva personal.

- **Primera versión para el piloto**, si puede introducirse sin comprometer los flujos actuales: dashboard agregado de usuarios activos y altas, actividad/uso, rutinas o sesiones registradas como conteos, incidencias y estado del servicio; listado administrativo mínimo; gestión del acceso gratuito especial del entrenador piloto; bandeja de errores y sugerencias.
- Todos los atletas y entrenadores deben poder enviar al propietario errores y sugerencias desde la app, incluso durante el piloto. Incluir categoría, descripción, estado, fecha y contexto técnico mínimo; adjunto opcional consciente, sin capturar contraseñas, claves ni historial deportivo automáticamente. Confirmar recepción y (cuando proceda) permitir seguimiento de la respuesta o estado. La bandeja pertenece al propietario y los usuarios solo consultan sus propios reportes.
- Posteriormente: crear y configurar planes y cupos, gestionar ampliaciones, pruebas gratuitas, descuentos, altas/bajas, suspensión, renovaciones, pagos y vencimientos.
- Finanzas propias del SaaS: ingresos, egresos, comisiones, comprobantes, flujo de caja, costos de infraestructura e IA, rentabilidad, ingresos recurrentes, proyecciones y exportación. La herramienta es administrativa, no sustituye facturación fiscal ni contabilidad profesional. No confundir cobros del SaaS con las cuotas de alumnos o socios de sus clientes.
- Soporte y operación: mensajes, avisos, incidencias, seguridad, registros técnicos minimizados, consumo y calidad de MOTI Coach.
- Seguridad: autenticar y autorizar en servidor, doble factor antes de exponer privilegios globales, auditoría y confirmaciones sensibles; ninguna cuenta comercial puede elevarse al rol global. Nunca mostrar contraseñas. Cuando sea imprescindible un acceso personal para resolver una incidencia, limitarlo a la finalidad, justificarlo y auditarlo.

## Producto 1 — Atleta individual

Cuenta personal autónoma sin visibilidad ni conexión con espacios de entrenadores o gimnasios. El atleta crea sus rutinas, registra entrenamientos por sesiones semanales, series, repeticiones, cargas, sensaciones y esfuerzo; consulta su historial y progreso.

- **Free:** rutinas propias, registro y su historial, estadísticas básicas y MOTI Coach básico.
- **Pro:** todas las funciones deportivas disponibles para el atleta, incluyendo evaluación de fuerza, récords, estadísticas e informes avanzados, objetivos y MOTI Coach avanzado.

La versión gratuita debe ser realmente útil. Los derechos se configuran por plan; preservar historial y datos propios al cambiar de plan.

## Producto 2 — Entrenador independiente

El entrenador administra su propio espacio privado: incorpora atletas por alta/invitación segura, asigna rutinas y sesiones, reutiliza/duplica plantillas, gestiona seguimiento, alertas, comentarios e informes; puede gestionar los cobros de sus alumnos en niveles superiores. Su objetivo es ahorrar trabajo presencial, online o híbrido.

Todos los atletas incorporados a un espacio contratado tienen la **experiencia deportiva completa**, sin suscripción personal adicional, independientemente del nivel contratado por el entrenador. No limitar funciones deportivas a un atleta cubierto por su entrenador. El nivel limita cupo de atletas activos y herramientas profesionales del entrenador, no sus permisos de seguridad ni el historial de sus alumnos.

Propuesta de niveles (cupos orientativos y configurables, sujetos a validación):

| Plan | Atletas activos | Funciones del entrenador |
| --- | ---: | --- |
| Coach Starter | 10 | Rutinas, plantillas, seguimiento, comentarios y MOTI Coach |
| Coach Pro | 30 | Además, dashboard, informes, alertas, gestión de cobros y perfil profesional |
| Coach Elite | 60 | Además, página web profesional con marca, servicios, contacto y captación; informes de marca y soporte prioritario |

Página profesional como extra configurable para otros niveles. Debe ser una página comercial independiente basada en plantillas, no una copia de la aplicación por cliente. Publicar únicamente información profesional autorizada; nunca exponer alumnos o sus datos.

## Producto 3 — Gimnasio

Cada gimnasio cuenta con un espacio privado personalizado con **nombre, logo y colores en todos sus niveles**. Gestiona socios, cuotas, vencimientos, pagos, asistencia y actividad deportiva. Todos sus atletas reciben la experiencia deportiva completa sin suscripción adicional. El propietario/administrador local está separado del superadministrador global; se define un rol de entrenador interno y otros roles locales (administración, recepción, socio) con autorización mínima. El acceso administrativo del propietario local no consume cupo de entrenador salvo que además ejerza ese rol.

| Plan | Atletas activos | Entrenadores activos | Funciones de la organización |
| --- | ---: | ---: | --- |
| Gym Starter | 40 | 1 | Marca básica, socios, rutinas, cuotas, vencimientos, cobros y asistencia |
| Gym Pro | 100 | 4 | Además, asignación de atletas, roles, QR, informes financieros, avisos y personalización avanzada |
| Gym Elite | 250 | 10 | Además, página web comercial de marca, actividades/clases/reservas, retención, informes y MOTI Coach agregado, soporte prioritario |
| Gym Corporativo | Configurable | Configurable | Capacidad y necesidades de organizaciones mayores o varias sedes, tras validar demanda |

Los entrenadores internos ven sus alumnos asignados y las funciones deportivas autorizadas, no las finanzas del gimnasio por defecto. No necesitan contratar Coach Starter/Pro/Elite. La página web comercial es propia de la organización, con información autorizada, servicios y contacto.

## Suscripciones y límites

- Diferenciar permisos de acceso a datos de capacidades comerciales. Máximo de atletas activos por espacio de entrenador o gimnasio y número de entrenadores activos por gimnasio. Cupos orientativos, administrables por el propietario; no codificar valores ni condiciones de manera inflexible.
- Validar altas y reactivaciones del lado servidor, de forma segura ante operaciones concurrentes. Si se alcanza un cupo, informar y ofrecer actualización; no crear cuentas que lo excedan.
- Archivar cuentas inactivas conservando historial y acceso legítimo a datos propios; al reactivar, contar nuevamente contra el límite. Si hay vencimiento o reducción de plan, aplicar gracia y bloqueo de nuevas altas antes de restringir capacidades; nunca borrar datos automáticamente. Definir condiciones antes de comercializar.
- El propietario puede conceder una suscripción de piloto gratuita especial al entrenador actual con altas sin límite comercial durante el mes de prueba, bajo controles de seguridad, consentimiento, monitoreo de recursos y límites técnicos de abuso. No activar cobros durante el piloto ni reducir capacidades de los atletas actuales.
- Gestión manual inicial de pagos del SaaS; automatizar solo tras validar demanda, reglas, privacidad, costos y obligaciones. Mantener la propiedad del software y la infraestructura común. Ofrecer eventualmente configuración, páginas web, dominio, importación o capacitación como servicios adicionales.
- No publicar precios, presupuestos, proyecciones ni datos privados en el repositorio. Nombres de planes y capacidades son orientativos.

## MOTI Coach, diferencial central

Debe aportar información basada en datos reales, no mensajes genéricos ni repetitivos.

- Atletas: tendencia de fuerza, progresión, carga/volumen, constancia, objetivos, récords, estancamientos, recuperación, consejos y explicaciones. Distinguir versión básica/avanzada solo para el atleta independiente; los atletas cubiertos por una suscripción de entrenador/gimnasio tienen las funciones deportivas completas.
- Entrenador y entrenador interno: análisis autorizado, alertas justificadas, informes y sugerencias revisables. En gimnasios, análisis agregado de asistencia y retención en una fase posterior.
- Resúmenes y datos deportivos variados con comparaciones contextualizadas y verificables; distinguir reglas/estadísticas de IA generativa real y explicar incertidumbre/datos faltantes.
- No inventar resultados, sustituir profesionales ni modificar una rutina asignada sin la autorización correspondiente. Priorizar cálculo determinista reutilizable y medir costo/uso; implementar controles técnicos transparentes contra abuso sin quitar funcionalidades deportivas por nivel a atletas cubiertos. No contratar servicios de pago sin autorización.

## Prioridad inmediata: piloto de un mes

Continuar la app actual con el entrenador piloto, los atletas actuales y nuevos atletas que incorpore voluntariamente el entrenador. Mantener acceso gratuito y sin límite comercial de altas del entrenador piloto durante el mes. Analizar calidad de rutinas y registros diversos, facilidad de uso, errores, reportes, MOTI Coach y consumo; proteger la privacidad, evitar experimentos que modifiquen datos reales y no reutilizar información personal para otros fines sin autorización.

Priorizar estabilidad, UX y mejoras deportivas ya acordadas. Implementar superadministración mínima y reportes de errores/sugerencias solo si se puede hacer de manera compatible, segura y acotada. Preparar la arquitectura en documentación sin imponer migraciones ni lanzar módulos comerciales durante la prueba. Después revisar resultados y decidir la siguiente fase; no asumir que un mes prueba la rentabilidad ni autoriza lanzamiento.
