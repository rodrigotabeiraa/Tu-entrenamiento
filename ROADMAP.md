# Hoja de ruta — GYM MOTI (piloto primero)

Dirección vigente: [PRODUCT_VISION.md](PRODUCT_VISION.md). Criterios de diseño y seguridad: [ARCHITECTURE.md](ARCHITECTURE.md); instrucciones obligatorias: [AGENTS.md](AGENTS.md).

**Prioridad aprobada:** continuar la aplicación actual y probarla durante un mes con el entrenador piloto, sus atletas actuales y cuantos alumnos voluntarios incorpore. No activar cobros, construir los tres productos completos ni alterar el uso actual para anticipar la comercialización. Las fases siguientes son propuestas, no funciones implementadas ni fechas comprometidas.

## P0 · Preparación del piloto

- Auditar último código, esquema, autenticación, permisos/RLS, migraciones, pruebas y versiones. Inventariar funciones verificadas, parciales y pendientes. Identificar riesgos, respaldo/recuperación y estrategia compatible.
- Verificar el recorrido actual entrenador-atleta: altas, contraseña temporal/restablecimiento, sesiones semanales, asignación de rutinas, registro, historial, gráficos, estadísticas, sincronización móvil y permisos; corregir fallos críticos antes del piloto.
- Definir acceso gratuito especial del entrenador piloto, sin límite comercial de altas durante el mes. Mantener los datos, rutinas y derechos actuales; nuevas altas solo por el entrenador autorizado y de forma segura, voluntaria y con aviso/consentimiento apropiado. No imponer cobros ni alterar rutinas existentes.
- Acordar dónde anotar errores, sugerencias, frecuencia de pruebas y criterios de aceptación, así como observación minimizada de uso y costos.
- Presentar al propietario brechas, riesgos y costos incrementales antes de cambios importantes. No efectuar migraciones destructivas, gastos ni despliegues de producción fuera del alcance.

## P1 · Durante el mes de prueba (4 semanas de seguimiento)

| Semana | Prioridad | Actividades y evidencia |
| --- | --- | --- |
| 1 | Línea de base y confiabilidad | Confirmar alta y contraseña segura, sesiones, rutinas, registro e historial; probar desde móvil; medir actividad inicial; recopilar incidencias. |
| 2 | Rutinas y variedad de datos reales | Incorporar nuevos atletas voluntarios según el ritmo del entrenador; probar distintos ejercicios, cargas, sesiones y niveles; detectar fallos y fricción; incorporar mejoras pequeñas. |
| 3 | MOTI Coach y seguimiento | Revisar recomendaciones, datos faltantes, estadísticas, gráficos, récords, resúmenes y alertas; medir utilidad y repetición; no inventar datos ni modificar rutinas sin aprobación. |
| 4 | Estabilizar y decidir | Usar una versión estable, repetir pruebas con cuentas de test, corregir defectos críticos y revisar incidencias, uso, utilidad, tiempo del entrenador, privacidad y costos. Presentar informe y prioridades. |

Todos los días/según uso: reportar incidencias desde la app si está disponible o por un canal acordado; preservar datos. Revisión semanal: listar problemas, prioridad, responsable/acción, evidencia de arreglo, pendientes y aprendizajes. No utilizar cuentas reales para pruebas destructivas ni datos personales como dataset fuera del propósito informado.

### Mejoras acotadas durante el piloto

1. **Obligatorio:** seguridad, confiabilidad, correcciones y mejoras deportivas/UX ya autorizadas, incluyendo MOTI Coach y gráficos. Mantener el funcionamiento del entrenador y atletas actuales; probar cada cambio.
2. **Recomendado, sujeto a auditoría y compatibilidad:** superadministrador mínimo del propietario, con autorización servidor/RLS, doble factor, datos agregados (altas, actividad, conteos, incidencias) y gestión del acceso gratuito piloto. No vistas de historiales personales por defecto. Si no puede implementarse con seguridad sin arriesgar la prueba, posponer y usar métricas minimizadas.
3. **Recomendado:** botón visible de errores/sugerencias para atleta y entrenador, envío al propietario, estado del reporte y gestión básica. No capturar automáticamente contenido sensible; adjuntos voluntarios. Si el panel seguro no existe aún, acordar un canal provisional respetuoso de la privacidad.
4. **Solo diseño y preparación:** tres contextos comerciales aislados, derechos por suscripción, cupos, configuración de marca, modelo de cobros e invitaciones. Documentar decisiones; no desplegar nueva arquitectura comercial ni módulos de gimnasios ni cobros durante el piloto.

### Criterios propuestos al cierre del mes

- No hay defectos bloqueantes conocidos en flujos de autenticación, alta, rutinas, registro de sesiones o preservación de historial; regresión aprobada en cuentas de prueba. Sin accesos cruzados ni escalación de privilegios; incidentes de privacidad tratados antes de ampliar.
- Entrenador y atletas pueden usar sus flujos esenciales de principio a fin; recoger comentarios de utilidad, dificultades y ahorro de tiempo observado/percibido; no imponer a usuarios reales objetivos de rendimiento.
- Resúmenes de usuarios activos, altas voluntarias, sesiones y rutinas como conteos, incidencias por severidad/estado, uso de MOTI Coach, tiempo de soporte y costo incremental. Si faltan datos, documentarlo.
- Recomendaciones comprensibles y basadas en datos disponibles, sin falsas capacidades ni recomendaciones repetitivas sin justificación.
- El propietario revisa resultados y decide continuar, extender piloto o ajustar alcance. La salida del mes no es autorización automática de lanzamiento comercial.

## P2 · Fundamentos comerciales (después de aprobar el cierre)

- Separar tres productos: atleta individual, entrenador independiente y gimnasio; no construir vínculos, directorios o marketplace entre ellos.
- Diseño aditivo de contextos de acceso, identidades, altas internas, planes configurables, límites activos y RLS; preservar todos los datos actuales y las relaciones entrenador-atleta existentes dentro de su espacio.
- Completar superadministración segura según necesidad: cuentas, derechos, planes, autorizaciones, soporte y auditoría.
- Pruebas positivas/negativas por espacio, permisos y cupos; plan de migración/restauración aprobado.

## P3 · Atleta individual

- Alta independiente sin acceso a entrenadores ni gimnasios; rutinas propias, registro e historial; Free/Pro con derechos configurables.
- Conservar funcionalidades deportivas existentes. Probar cambios de nivel y preservación/exportación de historial. Validar PWA en dispositivos objetivo.

## P4 · Entrenadores independientes

- Espacios privados separados por entrenador, invitaciones/asignaciones internas, atletas completos incluidos, cupos activos y mejoras de gestión/plantillas/alertas.
- Probar aislamiento entre entrenadores, altas concurrentes, archivado y reactivación, expiración/gracia y cambios de nivel sin pérdida de datos.
- Validar con profesionales externos tiempo ahorrado e intención de pago antes de construir todas las herramientas; página web profesional opcional/Elite según demanda.

## P5 · Gimnasios, por incrementos

1. Organizaciones aisladas, propietario local, entrenadores internos y socios/atletas completos incluidos; límites configurables.
2. Desde el nivel inicial, logo, nombre y colores propios. Implementar socios, asistencia, cuotas y vencimientos.
3. Niveles superiores: más entrenadores y socios, roles y asignaciones, informes, morosidad, QR, comunicaciones y personalización avanzada.
4. Solo con demanda verificada: página web comercial, clases/reservas, análisis agregado MOTI Coach, varias sedes.

## P6 · Comercialización y expansión medida

- Validar cada segmento, disposición a pagar y economía por cliente (infraestructura, IA, almacenamiento, comisiones, soporte). Mantener propiedad del software; una app con marca por contexto.
- Completar panel de propietario: suscripciones, gestión financiera del SaaS, proyecciones, cobros, comprobantes, vencimientos, soporte, consumo y auditoría. Finanzas de cada cliente separadas.
- Antes de cobrar, resolver privacidad, condiciones, obligaciones fiscales/facturación, seguridad y soporte; iniciar cobros manuales donde proceda, automatizar con autorización. Contrataciones y servicios externos de pago requieren aprobación.
- Páginas comerciales, personalización avanzada y tiendas móviles solo cuando el producto y la demanda lo justifiquen. Revisar nombre y marca únicamente si el propietario lo autoriza.

## Durante todas las fases

Cambios pequeños, verificables y reversibles; preservar datos y credenciales. Reutilizar código actual, respetar RLS, pruebas y AGENTS.md. Documentar hechos comprobados y propuestas aparte. No suponer que una función ya existe. No publicar precios ni datos privados.
