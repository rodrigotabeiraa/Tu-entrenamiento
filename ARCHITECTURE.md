# Arquitectura: criterios para tres productos independientes

> Propuesta evolutiva, no auditoría terminada ni migración ejecutable. La prioridad vigente es el piloto de un mes con la app actual. Ver [AGENTS.md](AGENTS.md), [PRODUCT_VISION.md](PRODUCT_VISION.md) y [ROADMAP.md](ROADMAP.md).

## Punto de partida

AGENTS.md documenta una aplicación web con index.html y módulos JS/CSS en assets/, Supabase para autenticación, persistencia y permisos y funciones/migraciones en supabase/. Conservar arquitectura y convenciones vigentes. Auditar estado real antes de diseñar cambios; no reescribir, añadir dependencias ni imponer migraciones anticipadas.

## Identidad, productos y límites de acceso

- Una infraestructura y una base de código con experiencias distintas, sin directorio ni conexiones comerciales entre **atleta individual**, **entrenador independiente** y **gimnasio**. No reutilizar las relaciones de la propuesta anterior como vínculos entre productos.
- Separar identidad autenticada, rol global, tipo de producto/espacio de trabajo, roles locales, perfil deportivo y asignación interna. Un correo/identidad coincidente no otorga permisos en otro ámbito. No fusionar ni transferir historiales automáticamente.
- El atleta independiente opera exclusivamente su cuenta y rutinas propias. El atleta de entrenador es un usuario autorizado en el espacio de ese entrenador. El socio/atleta del gimnasio pertenece al espacio de la organización.
- El entrenador interno de gimnasio se autoriza por rol y asignación de atletas en ese gimnasio. No requiere suscripción individual; recepción y administración no ven historial deportivo ajeno por defecto. El propietario local no equivale a superadministrador.
- Superadministrador exclusivo del verdadero propietario autenticado: autorización confiable en servidor, MFA, privilegios mínimos, auditoría, estado de cuenta y recuperación segura; no permitir correo codificado, metadatos editables ni selector en cliente para elevar roles.
- Invitaciones/altas internas seguras: tokens de uso limitado, expiración, revocación, verificación de destino y autorización del emisor. Mantener flujo actual de contraseña temporal/restablecimiento seguro; no mostrar contraseñas a entrenadores o administradores. Puede existir un mecanismo legal/operativo de exportar o recuperar datos propios; no es vinculación comercial entre productos.

## Responsabilidad de datos

| Dominio | Acceso previsto |
| --- | --- |
| Cuenta de atleta individual y su historial | Titular autorizado exclusivamente; no exponer a entrenador ni gimnasio |
| Rutinas/plantillas de entrenador y ejecución de sus alumnos | Entrenador autorizado y alumno destinatario en su espacio; respetar historial y autoría |
| Rutinas, ejecución y socios de gimnasio | Organización y roles autorizados; entrenador solo alumnos asignados y socio su información propia |
| Cuotas, asistencia, ingresos/egresos del cliente | Solo organización/entrenador autorizado según rol; socio consulta lo propio cuando corresponda |
| Planes, pagos y finanzas del SaaS | Superadministrador y clientes respecto de su propia suscripción |
| Métricas de uso y soporte global | Conteos/metadatos minimizados y reportes enviados por usuarios; acceso personal excepcional, justificado y auditado |

La tabla es conceptual. Definir titularidad, accesos y retención antes de escribir SQL. Preservar datos actuales y acceso legítimo a datos propios. Mantener separadas las finanzas del SaaS, entrenador y gimnasio. No crear enlaces de acceso cruzado.

## Suscripciones y capacidades comerciales

Separar autorización sobre datos de derechos por suscripción. Un plan pagado nunca concede acceso a datos ajenos. Atleta individual Free/Pro puede tener funciones deportivas diferenciadas; **todo atleta incluido en un espacio de entrenador o gimnasio tiene acceso deportivo completo sin suscripción individual**. Las diferencias de niveles son herramientas del cliente, número de atletas activos y número de entrenadores activos de gimnasio, marca avanzada y páginas comerciales. Control técnico antiabuso y presupuesto de IA de forma transparente, sin quitar funciones deportivas de atletas cubiertos por el nivel contratado.

- Modelar planes/capacidades y excepciones administrables; evitar valores fijos en frontend. Contar activos dentro del ámbito correcto; validar del lado servidor altas/reactivaciones/cambios de nivel, incluso operaciones concurrentes o reintentos.
- Archivar preservando datos y bloquear reactivación si supera cupo; ante reducción o vencimiento, gracia y bloqueo de nuevas altas y acciones que exceden capacidad. No borrar historial; definir condiciones y exportación/acceso propio antes de suspensiones.
- Excepción piloto gratuita explícita, administrada por el propietario: altas sin cupo comercial durante un mes, sin cobrar ni restringir alumnos actuales. Mantener controles técnicos de seguridad/abuso y monitoreo de recursos. Preparar vencimiento y revisión sin cortar inesperadamente uso ni borrar datos.
- No activar servicios pagos, pasarelas, precios ni consumo de proveedores externos sin autorización.

## Seguridad del backend y Supabase

- Inventariar RLS, grants, funciones privilegiadas, storage, consultas, autenticación y recuperaciones; revisar lectura, creación, edición y borrado.
- Aislar cada espacio y rol también en llamadas directas a API, agregaciones y archivos; no confiar en ocultar botones, filtros cliente ni identificadores proporcionados por el usuario. Nunca deshabilitar RLS.
- Claves de servicio, secretos de proveedores y gestión privilegiada solo servidor. No registrar credenciales ni datos personales innecesarios.
- Operaciones globales específicas con MFA, validación, confirmación de acciones sensibles y auditoría de actor/acción/contexto/resultado. Para el piloto, priorizar un dashboard de conteos y actividad sin historiales personales; acceso individual de soporte excepcional solo según finalidad, alcance y registro.
- Reportes de errores y sugerencias: creación por atleta o entrenador autenticado, descripción voluntaria, categoría, fecha/estado y contexto técnico minimizado del cliente. RLS para que el remitente pueda consultar solo sus reportes y su estado/respuesta; bandeja autorizada del propietario. Evitar envío automático de datos deportivos, secretos y capturas; adjuntos voluntarios con controles y retención.
- Consentimiento, información al usuario, minimización, acceso, rectificación y eliminación según corresponda; no usar registros reales para experimentos destructivos ni usos fuera de finalidad. Revisar obligaciones antes de comercializar.

## MOTI Coach y analítica

- Cálculos reproducibles de fuerza, carga, constancia, volumen y progreso con definiciones y ventanas explícitas; separar resultados, interpretación, sugerencias y datos educativos.
- No inventar estadísticas ni afirmar IA si solo son reglas; tratar datos insuficientes, incertidumbre, alertas, consejos variados y decisiones del profesional. No modificar rutinas asignadas automáticamente.
- Si se evalúa IA externa: servidor, autorización previa del conjunto de datos, minimización/privacidad, costo, calidad, latencia, límites técnicos, fallback y supervisión. No enviar datos de otros espacios. Medir uso y calidad en el piloto con métricas no sensibles.
- Los productos comerciales comparten módulos de análisis, no registros de usuarios.

## Interfaz, PWA y marca

Mantener app web responsive y modular; comprobar manifest/service worker/instalación y caché antes de cambios. Evitar datos personales/financieros en cachés compartidas; verificar cierre de sesión y cambio de contexto. No prometer offline completo sin pruebas. Aplicar marca (nombre, logo, colores) a todos los gimnasios desde Starter mediante configuración segura por ámbito, no forks ni aplicaciones separadas. Niveles superiores pueden personalizar secciones, informes y página web. Páginas públicas opcionales para coach/gym, con contenido autorizado y sin datos de alumnos/socios; evaluar dominio y costos.

## Migraciones, operación y pruebas

- Auditar esquema real; preferir cambios aditivos, compatibles, versionados y recuperables, con pruebas de regresión. Respaldo, recuperación y aprobación antes de migrar datos. No realizar cambios destructivos ni experimentar con cuentas reales.
- Pilotar durante un mes con app actual; comenzar por correcciones, supervisión agregada y reportes si es seguro. No imponer nueva estructura comercial en producción durante la prueba.
- Probar autenticación, contraseña temporal, sesiones semanales, asignaciones, historial, series, recuperación y sincronización. Verificar aislamiento entre productos y organizaciones, permisos de entrenador interno/administrador local, imposibilidad de escalar a superadministrador, cupos activos concurrentes, archivado/reactivación y preservación de historial tras cambios de plan.
- Probar reportes: usuario solo ve lo propio, propietario autorizado responde, se evita contenido sensible automático; dashboard agregado no filtra historiales de particulares.
- Probar recomendaciones de MOTI Coach con datos autorizados y sin datos suficientes. Documentar resultados, costos, problemas y decisiones.
- No afirmar que funciones, entorno o flujos están listos hasta verificar; mantener AGENTS.md y evitar interferir con otras tareas.

## Decisiones abiertas

Estado real de esquema/RLS/PWA y pruebas; mecanismo privilegiado y MFA compatible; excepción de piloto, métricas autorizadas y reportes mínimos; modelo de datos y migración compatible; reglas de gracia, derechos y cupos; costo de IA y alcance de páginas personalizadas. Revisar con el propietario antes de cambios importantes.
