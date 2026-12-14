# Pergamino TV

Micro app web (instalable en el iPhone) para:

- **Inventario de equipos**: qué hay en cada uno de los 10 móviles y en la oficina (stock de backup), fichas con fotos y traslados.
- **Documentación de los móviles**: seguro, VTV y patente, con avisos antes de que venzan.
- **Planillas de kilómetros**: foto de la planilla en papel, lectura con IA, revisión y reportes de kilómetros excedidos.

Stack: Next.js 16 (App Router) + TypeScript + Tailwind · Supabase (Postgres, Auth, Storage) · Vercel · API de Claude.

## Etapas

| Etapa | Contenido | Estado |
|---|---|---|
| 1 | Base: login, roles, PWA, dashboard de móviles y oficina, carga inicial del Excel | ✅ |
| 2 | Inventario: alta y edición de productos con fotos, ficha completa, PDF, categorías | |
| 3 | Traslados, historial de movimientos e importador de Excel/CSV | |
| 4 | Móviles: datos, seguro, VTV, patente, vencimientos y recordatorios | |
| 5 | Planillas: foto → lectura con IA → revisión → guardado | |
| 6 | Histórico de planillas por móvil y patente, calendario, registro de ediciones | |
| 7 | Reportes, resumen con IA, exportación a Excel/CSV/PDF | |

## 1. Crear el proyecto en Supabase

1. Entrá a [supabase.com](https://supabase.com) → **New project**. Elegí la región **São Paulo** (la más cercana). Guardá la contraseña de la base: la vas a necesitar en el paso 3.
2. En **Authentication → Sign In / Providers**, desactivá **Allow new users to sign up**. Los usuarios los crea el admin desde la app.
3. En **Project Settings → API Keys** vas a encontrar la URL del proyecto, la clave pública (*publishable* o *anon*) y la clave secreta (*secret* o *service_role*).

## 2. Configurar el proyecto en la compu

Necesitás Node.js 20.9 o más nuevo.

```bash
cp .env.example .env.local     # y completá los valores del paso 1.3
npm install
```

## 3. Crear las tablas

```bash
npx supabase login              # se abre el navegador
npm run db:link -- --project-ref TU_PROJECT_REF   # el código que aparece en la URL del proyecto
npm run db:push                 # pide la contraseña de la base
```

Esto aplica las migraciones de `supabase/migrations/`: tablas, reglas de permisos (RLS), los 10 móviles y la oficina, y las categorías.

**Sin la terminal:** en Supabase → SQL Editor → New query, pegá el contenido de cada archivo de `supabase/migrations/`, en orden, y tocá Run:

| Archivo | Qué crea |
|---|---|
| `20261214120000_etapa1_base.sql` | Usuarios, móviles, oficina, categorías, productos e historial de movimientos |
| `20261214150000_empleados.sql` | Nómina de empleados (solo administradores). Se puede correr más de una vez |

Si a la app le falta una tabla, la pantalla correspondiente avisa qué archivo hay que correr.

## 4. Crear tu usuario admin y cargar el inventario

```bash
npm run crear-admin
```

Copiá `Inventario_PTV.xlsx` a esta carpeta y corré:

```bash
npm run seed:inventario
```

El script muestra lo que va a cargar, la tabla de códigos repetidos que renumera (también la guarda en `importacion-renumerados.csv`) y pide confirmación antes de guardar. Solo corre si la base no tiene productos.

## 5. Probar en la compu

```bash
npm run dev
```

Abrí http://localhost:3000 e ingresá con el usuario admin.

## 6. Publicar en Vercel

La forma más simple, sin GitHub:

```bash
npx vercel login
npx vercel link                 # crea el proyecto en tu cuenta
npx vercel env add NEXT_PUBLIC_SUPABASE_URL
npx vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
npx vercel env add SUPABASE_SERVICE_ROLE_KEY
npx vercel --prod
```

Al agregar cada variable, marcá los tres entornos (Production, Preview y Development). La app queda en `https://<nombre>.vercel.app`. Si preferís GitHub, subí el repo y en Vercel usá **Add New → Project → Import**, cargando las mismas variables en **Settings → Environment Variables**.

Cada vez que haya cambios: `npx vercel --prod`.

## 7. Instalar en el iPhone

1. Abrí la dirección de la app en **Safari** (tiene que ser Safari).
2. Tocá **Compartir** (el cuadrado con la flecha hacia arriba).
3. Elegí **Agregar a inicio** y confirmá.

Queda un ícono "Pergamino TV" que abre la app a pantalla completa, sin la barra de Safari.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | Servidor local |
| `npm run build` | Compilación de producción |
| `npm test` | Pruebas (lectura del Excel y renumeración de SKU) |
| `npm run db:push` | Aplica migraciones nuevas a Supabase |
| `npm run crear-admin` | Crea un admin o promueve uno existente |
| `npm run seed:inventario` | Carga inicial desde el Excel |
| `npm run iconos` | Regenera los íconos (para usar el logo, ver `scripts/generar-iconos.mjs`) |

## Cómo está armado

- `supabase/migrations/`: esquema de la base, permisos y datos iniciales.
- `src/proxy.ts`: renueva la sesión y manda al login a quien no ingresó.
- `src/app/(app)/`: pantallas con sesión (inicio, ubicaciones, inventario, más).
- `src/lib/importacion/`: lectura del Excel y renumeración de códigos repetidos (la usan el script y, desde la Etapa 3, la pantalla de importar).
- `scripts/`: carga inicial, creación del admin e íconos.

Reglas que cuida la base, no solo la app:

- Cada alta y cada cambio de ubicación de un producto queda en `movimientos`, venga de un traslado, de una edición o de una importación. Ese historial no se puede modificar ni borrar.
- Los operadores ven el inventario y registran traslados con la función `registrar_traslado`, pero no pueden editar productos.
- Un usuario desactivado no ve nada y no puede ingresar.
