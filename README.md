# Imperio de Bloques: Reinos Salvajes

Juego React + Vite listo para GitHub, Vercel y Supabase.

## Orden correcto de despliegue

### 1. Supabase
1. Entra a supabase.com y crea un proyecto nuevo.
2. Espera a que termine de crearse.
3. Abre **SQL Editor**, pulsa **New query**.
4. Copia todo el contenido de `supabase.sql`, pegalo y pulsa **Run**.
5. Ve a **Table Editor** y confirma que existe la tabla `game_records`.
6. Ve a **Project Settings > API** y copia **Project URL**.
7. Ve a **Project Settings > API Keys** y copia la clave **Publishable** (`sb_publishable_...`) o la **anon** antigua.
8. No copies nunca la clave **Secret** ni **service_role**.

### 2. GitHub
La forma mas facil es GitHub Desktop:
1. Descomprime el ZIP.
2. Abre GitHub Desktop e inicia sesion.
3. **File > Add Local Repository** y elige la carpeta `imperio-de-bloques`.
4. Si dice que no es un repositorio, pulsa **create a repository** para esa carpeta.
5. Escribe un resumen como `Primera version del juego` y pulsa **Commit to main**.
6. Pulsa **Publish repository**, elige nombre y si sera publico o privado, y confirma.

Importante: en la raiz del repo deben verse `package.json`, `index.html` y la carpeta `src`. No debe quedar una carpeta dentro de otra carpeta.

### 3. Vercel
1. Entra a vercel.com con tu cuenta de GitHub.
2. **Add New > Project**.
3. Importa el repositorio del juego.
4. Framework Preset: **Vite**. Root Directory: `./`.
5. Build Command: `npm run build`. Output Directory: `dist`.
6. Antes de desplegar, abre **Environment Variables** y agrega:
   - `VITE_SUPABASE_URL` = Project URL de Supabase
   - `VITE_SUPABASE_ANON_KEY` = clave Publishable o anon
7. Marca Production, Preview y Development si Vercel te deja elegir.
8. Pulsa **Deploy**.

### 4. Probar que Supabase quedo conectado
1. Abre la URL de Vercel.
2. Arriba debe decir **Guardado: Supabase**.
3. Registra un gobernador de prueba.
4. Recarga la pagina: debe seguir apareciendo.
5. En Supabase abre **Table Editor > game_records**: debe existir una fila con collection `gobernantes`.

Si dice **Guardado: Este navegador**, faltan las variables en Vercel o no se hizo un redeploy despues de agregarlas.

## Actualizar el juego
Haz cambios en la carpeta, en GitHub Desktop pulsa **Commit to main** y luego **Push origin**. Vercel despliega solo cada push a main.

## Seguridad
Esta version es un reino compartido de demostracion: quien tenga el enlace puede ver y continuar gobernantes guardados. Para cuentas privadas con contrasena hay que activar Supabase Auth y cambiar las politicas RLS por usuario.
