# Pergamino TV

Micro app web (instalable en el iPhone) para:

- **Inventario de equipos**: qué hay en cada uno de los 10 móviles y en la oficina (stock de backup), fichas con fotos y traslados.
- **Documentación de los móviles**: seguro, VTV y patente, con avisos antes de que venzan.
- **Empleados**: nómina con fotos del DNI y la licencia (la IA completa los datos) y aviso de vencimiento de licencias.
- **Planillas de kilómetros**: foto de la planilla en papel, lectura con IA, revisión, historial y calendario.
- **Multas**: foto o PDF de la multa, lectura con IA y cruce con las planillas para saber quién manejaba.
- **Reportes**: km totales y excedidos por período, móvil, camarógrafo y cliente, resumen con IA y exportación a Excel, CSV y PDF.

Stack: Next.js 16 (App Router) + TypeScript + Tailwind · Supabase (Postgres, Auth, Storage) · Vercel · API de Claude.

## Etapas

| Etapa | Contenido | Estado |
|---|---|---|
| 1 | Base: login, roles, PWA, dashboard de móviles y oficina, carga inicial del Excel | ✅ |
| 2 | Inventario: alta y edición de productos con fotos, ficha completa, PDF, categorías | ✅ |
| 3 | Traslados, historial de movimientos e importador de Excel/CSV | ✅ |
| 4 | Móviles: datos, seguro, VTV, patente, vencimientos y recordatorios | ✅ |
| 5 | Planillas: foto → lectura con IA → revisión → guardado | ✅ |
| 6 | Histórico de planillas por móvil y patente, calendario, registro de ediciones | ✅ |
| 7 | Multas: lectura con IA, quién manejaba según las planillas, estados y vencimientos | ✅ |
| 8 | Reportes, resumen y preguntas con IA, exportación a Excel/CSV/PDF | ✅ |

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
| `20261214150000_empleados.sql` | Nómina de empleados (solo administradores) |
| `20261215090000_fotos.sql` | Espacios para las fotos del DNI y la licencia de los empleados y las fotos de los productos |
| `20261215100000_moviles.sql` | Datos de los móviles: seguro, VTV, patente y sus vencimientos |
| `20261215110000_planillas.sql` | Planillas de km con sus turnos, registro de correcciones y espacio para las fotos |
| `20261215120000_multas.sql` | Multas y espacio para sus fotos y PDF (solo administradores) |
| `20261217090000_mochilas_siguen_planillas.sql` | La mochila de cada planilla se traslada sola al móvil de la planilla más nueva |
| `20261217100000_mantenimiento.sql` | Services, cubiertas y reparaciones de cada móvil, y su próximo service |
| `20261218090000_km_moviles.sql` | Km actual de cada móvil: se actualiza solo con la última planilla, o se carga a mano |
| `20261218100000_multas_responsables_y_borrar.sql` | Varios responsables por multa; borrar multas y planillas con la contraseña de administrador (después de correrla: `select public.fijar_clave_borrar('…');` una vez en el SQL Editor, sin guardarla en el repo) |
| `20261218110000_tarifa_km.sql` | Valor del km adicional, que solo se ve con la contraseña (después de correrla: `select public.fijar_tarifa_km(…);` en el SQL Editor; para un valor nuevo desde una fecha, pasar también la fecha) |
| `20261218120000_importes_admin.sql` | Los administradores ven siempre los importes del km adicional; los demás, con la contraseña |
| `20261218130000_km_camaras_comparten.sql` | Km adicionales: Cámara 1 y Cámara 2 comparten los km cubiertos y LAPEGUE no suma; recalcula las planillas cargadas |

Todas menos la primera se pueden correr más de una vez sin romper nada.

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

El código está en GitHub y Vercel lo publica solo cada vez que se sube un cambio a `main`.

1. En Vercel: **Add New → Project → Import** y elegí el repositorio.
2. Antes de **Deploy**, en **Environment Variables** cargá:

   | Variable | De dónde sale |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → API Keys → *Publishable key* |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API Keys → *Secret key* |
   | `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |

3. **Deploy**. La app queda en `https://<nombre>.vercel.app`.

`vercel.json` fija la región de las funciones en Cleveland (`cle1`), al lado de la base de Supabase (us-east-2, Ohio): cada consulta a la base tarda ~1 ms.

Sin GitHub también se puede: `npx vercel login`, `npx vercel link`, `npx vercel env add …` (las cuatro variables) y `npx vercel --prod`.

### Dónde quedan los datos

Vercel solo corre la app: los datos (planillas, empleados, multas, inventario) y las fotos están en **Supabase**. En el plan gratis de Supabase el proyecto se pausa tras una semana sin uso (no se borra), no hay copias de seguridad automáticas y el espacio para fotos es de 1 GB. Para uso diario conviene el plan **Pro** (copias diarias, sin pausas y mucho más espacio).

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
| `npm test` | Pruebas (Excel, SKU, vencimientos, planillas, multas, reportes…) |
| `npm run demo` | La app con datos de ejemplo, sin Supabase (no guarda nada) |
| `npm run db:push` | Aplica migraciones nuevas a Supabase |
| `npm run crear-admin` | Crea un admin o promueve uno existente |
| `npm run seed:inventario` | Carga inicial desde el Excel |
| `npm run iconos` | Regenera los íconos (para usar el logo, ver `scripts/generar-iconos.mjs`) |

## Cómo está armado

- `supabase/migrations/`: esquema de la base, permisos y datos iniciales.
- `src/proxy.ts`: renueva la sesión y manda al login a quien no ingresó.
- `src/app/(app)/`: pantallas con sesión (inicio, ubicaciones, inventario, más).
- `src/lib/importacion/`: lectura del Excel y renumeración de códigos repetidos (la usan el script y la pantalla de importar).
- `src/lib/ia/`: lo que se le pide a Claude (DNI y licencia, planillas, multas y resumen de reportes). Sin `ANTHROPIC_API_KEY` la app funciona igual y los datos se cargan a mano.
- `src/lib/planillas.ts`, `src/lib/multas.ts`, `src/lib/reportes.ts`: cuentas de km, validaciones, cruce de multas con planillas y reportes (con pruebas).
- `src/app/api/`: lecturas con IA, exportaciones y PDF (van por acá y no como acciones del servidor para poder correr varias a la vez).
- `scripts/`: carga inicial, creación del admin e íconos.

Reglas que cuida la base, no solo la app:

- Cada alta y cada cambio de ubicación de un producto queda en `movimientos`, venga de un traslado, de una edición o de una importación. Ese historial no se puede modificar ni borrar.
- Los operadores ven el inventario y registran traslados con la función `registrar_traslado`, pero no pueden editar productos.
- Un usuario desactivado no ve nada y no puede ingresar.
- Las planillas no se pueden borrar. Solo un administrador las corrige, con un motivo, y cada corrección queda registrada con cómo estaba antes y después.
- Los km totales y excedidos de una planilla los calcula la base al guardar (no se confía en lo que manda la pantalla).
- Las multas las ven y cargan solo los administradores.
