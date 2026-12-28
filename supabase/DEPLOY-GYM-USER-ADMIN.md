# Desplegar la administración de usuarios

La web está publicada en GitHub Pages. Para que el panel del profe pueda crear cuentas y restablecer contraseñas, hay que desplegar la función segura `gym-user-admin` en Supabase una sola vez.

Desde PowerShell, en la carpeta del proyecto, ejecuta:

```powershell
npx supabase login
npx supabase link --project-ref sqfziboliplkftfwwfxk
npx supabase functions deploy gym-user-admin --use-api
```

El primer comando abre el inicio de sesión de Supabase y pide autorizar el CLI. Los siguientes conectan esta carpeta al proyecto y publican la función. No copies claves secretas al sitio ni a GitHub: la función usa las credenciales disponibles dentro de Supabase.

Cuando termine el despliegue, abre de nuevo la página, entra con la cuenta del profe y usa **Crear usuario** o **Restablecer contraseña**. La contraseña nueva debe tener al menos 8 caracteres.
