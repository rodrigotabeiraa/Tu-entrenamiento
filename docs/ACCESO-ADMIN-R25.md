# Entrada común a GYM MOTI — r25

## Experiencia
- Desde la URL habitual de GYM MOTI, el inicio deportivo dispone de un enlace
  «MOTI Admin · Acceso del propietario». Abre la pantalla administrativa
  existente, antes de escribir sus credenciales. No hace falta guardar otro enlace.
- Perfil de atleta también dispone de ese acceso, en una pestaña independiente
  con `noopener noreferrer`: conserva la sesión deportiva y no interrumpe la cola
  local de entrenamiento. La pantalla administrativa permite volver a GYM MOTI.
- No se combina la sesión del propietario con la de atleta/entrenador. El usuario
  elige explícitamente el acceso antes de autenticar; no se adivina el rol por correo
  ni se transfieren credenciales, tokens o códigos entre páginas. No se confía en
  visibilidad del enlace para autorizar el acceso.

## Seguridad y alcance
- Se conserva la página administrativa aislada, CSP, autenticación en memoria,
  RPC de propietario confirmado y doble factor TOTP con verificación del servidor.
  La entrada pública no cambia RLS, permisos, MFA, cuentas, rutinas ni datos.
- El cliente deportivo verifica el perfil propio mediante la política existente
  de Supabase antes de persistir una nueva sesión (solo perfiles atleta/profe).
  Una cuenta sin perfil deportivo, un perfil ajeno o una consulta inválida no
  se guardan. Se intenta revocar únicamente la sesión provisional rechazada
  (`scope=local`), sin cerrar otras sesiones. Si el servicio no responde, el
  token provisional se descarta localmente igualmente.
- La contraseña temporal conserva su flujo anterior; el nuevo control no
  condiciona el cambio de contraseña a los permisos de entrenamiento. Para
  sesiones antiguas que ya estaban guardadas pero no tienen un perfil deportivo,
  se elimina esa sesión local cuando la consulta al servidor confirma su ausencia.
  Un error temporal de red no borra una sesión deportiva existente.
- No hay migración, cambios de acceso administrativo, gastos ni contrataciones.

## Verificación
- `node --test tests/*.test.cjs`: 214 pruebas, incluidas nueve nuevas.
- `MOTI_CHROMIUM_MODULE=/ruta/node_modules/@sparticuz/chromium node tests/admin-entry-browser.cjs`
  (requiere Playwright; también se puede usar `MOTI_CHROME_PATH` o un navegador
  de Playwright). Chromium con las páginas reales y endpoints simulados,
  interceptando toda la red; no se utilizan cuentas reales ni producción.
  Verificado: acceso desde login a 320/390 px, retorno; rechazo de Admin en
  login deportivo sin persistencia; rechazo de atleta por Admin; TOTP incorrecto
  y correcto con RPC simulada; contraseña temporal, área del profe, atleta por
  alias, acceso desde Perfil y cierre administrativo con sesión deportiva intacta.
- Pendiente: comprobación del propietario en su iPhone con su cuenta ya configurada.
