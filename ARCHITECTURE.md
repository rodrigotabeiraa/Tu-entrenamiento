# Arquitectura: objetivos y criterios de diseño

> Propuesta evolutiva para revisar contra el código y el esquema reales. No es un diseño de migración ejecutable ni una auditoría terminada. Véase [AGENTS.md](AGENTS.md), [PRODUCT_VISION.md](PRODUCT_VISION.md) y [ROADMAP.md](ROADMAP.md).

## Punto de partida

AGENTS.md documenta una aplicación web con index.html y módulos JavaScript/CSS en assets/, con Supabase para autenticación, persistencia y permisos y archivos de funciones/migraciones en supabase/. Conservar la arquitectura y las convenciones actuales mientras se determine qué cambios son necesarios. No introducir frameworks, servicios, dependencias ni reescrituras por anticipado.

## Identidad, roles y organizaciones

- Una identidad autenticada por persona, independiente de sus roles.
- Superadministrador global (solo propietario autorizado); atleta; entrenador; organización gimnasio con roles internos. No confundir el administrador local con el superadministrador.
- Separar identidad, perfil deportivo, rol global, membresía por organización y relación/vínculo atleta-entrenador. Precisar qué combinaciones admite la primera versión.
- Proteger el rol global mediante un mecanismo privilegiado en servidor; jamás a partir de un selector en el cliente, un correo codificado o metadatos editables por el usuario. Autenticación reforzada y recuperación segura.
- Un entrenador puede operar de forma independiente o en una organización. Una cuenta puede elegir el contexto activo sin cambiar su identidad; el backend comprueba el contexto en cada operación.
- Invitaciones de uso limitado, verificadas, con vencimiento y posibilidad de revocación. No conceder acceso deportivo o administrativo solo por conocer otro identificador.
- Los accesos dependientes de un vínculo cesan al desvincularse; probar conservación del historial personal y los registros legítimamente retenidos por la organización.

## Responsabilidad de cada dominio de datos

| Dominio | Alcance de acceso previsto |
| --- | --- |
| Perfil e historial deportivo personal | Atleta y accesos explícitos otorgados por vínculos vigentes |
| Rutinas propias / plantillas | Autor o entidad titular; entrega a destinatarios autorizados |
| Rutinas asignadas y ejecución | Atleta destinatario y entrenador con permisos vigentes; respetar historial y autoría |
| Socios, cuotas, pagos y asistencia de gimnasio | Organización y roles internos autorizados; vista propia del socio cuando corresponda |
| Planes, suscripciones y operaciones del SaaS | Propietario global y cliente en lo relativo a su cuenta |
| Auditoría y soporte | Accesos privilegiados delimitados, justificados, registrados y sujetos a retención |

Definir límites y propiedad de datos antes de escribir migraciones; la tabla es conceptual, no un esquema SQL. Mantener separadas las finanzas internas de cada gimnasio y las finanzas del SaaS. No duplicar un atleta por cada relación.

## Seguridad de Supabase y servidor

- Inventariar políticas RLS, grants, funciones privilegiadas, consultas y flujos de autenticación; verificar autorización de lectura, inserción, actualización y eliminación.
- Aplicar aislamiento y privilegio mínimo en el backend. No depender de ocultar botones, filtros en JavaScript o un identificador proporcionado por el cliente. No deshabilitar RLS.
- Las claves privilegiadas, secretos de proveedores y gestión de cuentas deben permanecer estrictamente del lado servidor; nunca documentar ni registrar credenciales o datos reales.
- Operaciones globales específicas con validación, confirmación, MFA y registros de auditoría de actor, acción, contexto y resultado; minimizar datos sensibles en los registros. No ofrecer exportación global indiscriminada.
- Evitar escalación de roles y acceso cruzado incluso mediante llamadas directas a la API; comprobar también revocación, permisos de storage y consultas agregadas.
- Mantener el flujo de contraseña temporal y restablecimiento seguro; no permitir que entrenadores o administradores consulten contraseñas personales.
- Aplicar consentimiento, minimización, retención y mecanismos de acceso, rectificación y eliminación de datos según corresponda; revisar obligaciones aplicables antes de comercializar.

## Derechos de suscripción

Separar permisos de seguridad (quién puede acceder a qué datos) de capacidades comerciales (qué funcionalidades y límites tiene cada plan). Configurar derechos por cuenta u organización y contexto; resolver de forma explícita la cobertura de atletas vinculados para no cobrar dos veces por las mismas capacidades. No usar un plan pagado como autorización para datos ajenos. Validar límites también del lado servidor. Prever altas, períodos de prueba, suspensión, renovación y cancelación sin borrar historiales ni bloquear indebidamente el acceso a datos propios.

No activar pasarelas, cobros ni consumo pago externo hasta contar con autorización y validación de costos.

## MOTI Coach y analítica

- Calcular indicadores sobre registros autorizados, con definiciones, unidades, ventanas temporales, datos mínimos y fuentes explícitas. Reutilizar cálculos entre atleta y entrenador.
- Separar hechos calculados de interpretaciones, sugerencias y contenido educativo. No inventar estadísticas ni indicar IA generativa si el resultado viene solo de reglas.
- Diseñar respuestas con incertidumbre, casos sin datos suficientes, justificación de alertas y control de cambios de rutinas por el profesional.
- Si se evalúa IA externa: llamadas desde servidor, minimización de datos personales, control de acceso previo al envío, límites y presupuesto, latencia, calidad, fallback y revisión de privacidad. No exponer datos de una organización a otra ni al proveedor sin necesidad y base apropiada.
- Registrar métricas de consumo y calidad sin conservar innecesariamente datos sensibles. Permitir activar/desactivar capacidades por etapas.

## Interfaz y PWA

Mantener un producto web responsive, con módulos reutilizables y navegación diferenciada por rol. Revisar primero el estado actual de instalación, manifest, service worker y estrategia de caché; no asumir que son inexistentes. Evitar guardar contenido personal o datos financieros en cachés compartidas. Verificar cierre de sesión, actualizaciones y sincronización, y no prometer funcionamiento offline completo hasta implementarlo y probarlo. Preparar variables de marca sin renombrar el producto sin aprobación.

## Migraciones y operación

- Auditar esquema real y dependencias antes de definir tablas. Preferir cambios aditivos, compatibilidad transitoria, backfills verificables y migraciones versionadas.
- Antes de cambios de datos: respaldo, plan de recuperación, pruebas en entorno controlado, revisión de resultados y aprobación del alcance. Evitar migraciones destructivas y modificaciones experimentales en producción.
- Medir costos, rendimiento de consultas y almacenamiento; optimizar según necesidad; separar contextos de desarrollo y producción cuando proceda.
- Mantener documentación de decisiones, incidencias, pruebas y cambios de versión. Preservar el historial de Git y no interferir con otras tareas.

## Pruebas de aceptación esenciales

- Los flujos actuales de inicio de sesión, rutinas por sesiones, asignación, registro de series, historial, sincronización y recuperación de cuentas continúan funcionando.
- Un atleta independiente puede usar la plataforma sin pertenecer a una organización.
- Entrenadores y gimnasios distintos no leen ni modifican registros entre sí sin autorización.
- Cambiar de rol, aceptar/revocar invitaciones y finalizar membresías no eleva privilegios ni elimina historial personal.
- Un usuario comercial no puede convertirse en superadministrador; las operaciones globales quedan auditadas.
- Cada funcionalidad nueva tiene pruebas de permisos negativos y positivos, errores y límites; las migraciones son verificadas en datos de prueba.
- MOTI Coach no expone información de terceros, no inventa datos y expresa cuándo no hay información suficiente.

## Decisiones abiertas para la auditoría

Revisar modelo de datos real y forma segura de migrarlo; modelo concreto de titularidad de rutinas y vínculos; políticas y permisos actuales; mecanismo de superadministración; estado real de PWA; alcance mínimo de gimnasios; arquitectura de MOTI Coach existente; pruebas disponibles, mecanismos de despliegue y estimación de costos. No tomar estas decisiones como definitivas sin evidencia y aprobación.
