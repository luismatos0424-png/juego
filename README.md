# Imperio de Bloques: Reinos Salvajes

## Correccion 1.1: no mas cuentas locales abiertas

Si al cerrar sesion veias una lista con gobernantes como `ext3` y `Luis` y el texto **Modo local**, el despliegue de Vercel no estaba recibiendo las variables de Supabase. Esas no eran sesiones privadas: eran cuentas locales guardadas en ese navegador.

Esta correccion:
- En produccion nunca muestra la lista local de gobernantes.
- Retira el guardado local viejo del navegador al cargar.
- Si faltan variables, bloquea Acceder/Registrarse y muestra cual variable falta.
- El modo local queda solo para `localhost`.
- Cerrar sesion cierra la sesion de Supabase en este navegador y limpia la pantalla.

### Arreglar Vercel
1. Abre tu proyecto en Vercel.
2. Ve a **Settings > Environment Variables**.
3. Confirma estos nombres exactos, sin comillas y con **Production** marcado:
   - `VITE_SUPABASE_URL` con valor tipo `https://TU-PROYECTO.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` con la clave publishable o anon de Supabase
4. Si agregaste o cambiaste variables, ve a **Deployments**, abre el despliegue mas reciente y pulsa **Redeploy**. Vite incrusta las variables al compilar, no al abrir la pagina.
5. Al recargar, el portal debe decir **Cuentas privadas · Supabase** y Acceder debe pedir correo y contrasena.

## Fase 1: cuentas privadas

Esta version cambia el antiguo reino compartido por cuentas privadas con Supabase Auth.

- Registro con correo y contrasena.
- Confirmacion de correo y recuperacion de contrasena.
- Usuario unico y civilizacion permanente.
- Capital asignada en un bloque libre del mapa mundial.
- `player_profiles`: perfil publico para ranking y futuras fases.
- `player_states`: estado privado protegido por RLS. Solo el dueno puede leerlo.
- `battles`: historial preparado para el PvP de la fase 2.
- El antiguo `game_records` queda cerrado para el navegador, sin borrar sus datos.

## Actualizar tu despliegue actual

Hazlo en este orden:

### 1. Supabase primero
1. Abre tu proyecto en Supabase.
2. Ve a **SQL Editor > New query**.
3. Copia todo `supabase.sql`, pegalo y pulsa **Run**.
4. En **Table Editor** confirma que existen `player_profiles`, `player_states` y `battles`.
5. Ve a **Authentication > URL Configuration**.
6. En **Site URL** pon tu URL de Vercel, por ejemplo `https://imperio-de-bloques.vercel.app`.
7. En **Redirect URLs** agrega la misma URL. Si usas dominio propio, agregalo tambien.
8. En **Authentication > Providers > Email** confirma que Email esta activado. Puedes dejar activada la confirmacion de correo; el juego soporta ese flujo.

### 2. GitHub despues
1. Descomprime este ZIP.
2. Reemplaza el contenido de tu carpeta local del repo con el contenido nuevo de `imperio-de-bloques`.
3. No borres tu carpeta `.git` si GitHub Desktop la usa.
4. En GitHub Desktop revisa los cambios, escribe `Fase 1 cuentas privadas`, pulsa **Commit to main** y luego **Push origin**.

### 3. Vercel se actualiza solo
Vercel detecta el push y despliega. Deja las mismas variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### 4. Probar
1. Abre tu URL de Vercel y pulsa **Registrarse**.
2. Crea tu cuenta con correo y contrasena.
3. Si Supabase pide confirmacion, abre el correo, confirma y vuelve al juego.
4. Entra desde **Acceder**. Debe fundarse tu imperio privado.
5. Cierra sesion y vuelve a entrar: debe cargar el mismo imperio.
6. Abre el juego en una ventana incognito: no debe dejarte entrar a tu imperio sin tu contrasena.
7. En Supabase revisa `player_profiles` y `player_states`: debe existir una fila en cada tabla.

## Nota sobre el progreso anterior
El gobernador creado en la version compartida no se convierte solo en cuenta privada, porque no tenia contrasena ni dueno verificable. Sus datos quedan guardados en `game_records`, cerrados al navegador, para una posible migracion manual posterior. La cuenta privada nueva empieza con capital nueva.

## Siguientes fases
2. Jugadores reales en el mapa con espionaje y ataque.
3. Chat y alianzas.
4. Misiones diarias y jefe mundial.
