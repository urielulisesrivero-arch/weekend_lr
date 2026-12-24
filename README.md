# Weekend LR

Barbershop booking web app (PWA) with bank transfer payments, a points system, and an admin panel.

Stack: Next.js and Supabase. Working today: registration, sign-in, roles, profile, user management, services with their prices and points, opening days and hours, the payment and WhatsApp details of the shop, bookings with a payment receipt, points that customers redeem for discounts, and a birthday discount. Admins review bookings and their receipts from the panel. Customers book a day, not a time or a barber.

## Run it

Requires Node.js 22 or later, and Docker for the local database.

```sh
npm install
npm run db:start
npx supabase status
npm run dev
```

Before `npm run dev`, create `.env.local` with the values that `supabase status` prints:

```sh
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Every new account is a customer. To create the first admin, register and then run this in the Supabase SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## Tests

| Command | What it checks | Needs |
|---|---|---|
| `npm run test:unit` | Business rules, next to their code | Nothing |
| `npm run test:integration` | Migrations, permissions, bookings, and points on an embedded Postgres | Nothing |
| `npm run test:e2e` | Full flows and accessibility on desktop and phone sizes | Local Supabase, `npx playwright install chromium`, and the variables above plus `SUPABASE_SECRET_KEY` set in the shell |

GitHub Actions runs all of them, plus lint, type checks, and a CodeQL security analysis, on every pull request and on `main`. Dependabot proposes dependency updates weekly.

## Test site

The test site runs on Cloudflare Workers through OpenNext, at `prueba.weekendclub.com.ar`. Its settings are in `wrangler.jsonc`.

1. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the test project. They become part of the build.
2. Run `npm run cf:build`.
3. Run `npm run cf:preview` to try that build locally.
4. Apply the new migrations to the test project: `npx supabase db push --remote --dry-run` lists them, and the same command without `--dry-run` applies them. Without this step, new features fail on the test site.
5. Run `npm run cf:deploy` to publish, right after the migrations.

OpenNext support for `src/proxy.ts` is experimental. After updating Next.js or OpenNext, run the e2e tests against the Cloudflare build:

1. Set the variables for your local Supabase, never the test project: the tests register accounts in the project the build points to.
2. Run `npm run cf:build`, then `npm run cf:preview`.
3. In another terminal, run `npm run test:e2e` with `E2E_REUSE_SERVER=true`.
4. Before the next `npm run cf:deploy`, set the test project variables again and repeat `npm run cf:build`.

## Folder structure

```text
src/
  app/                   Routes and pages only, no business rules
    (public)/            Landing page
    (auth)/              Login and registration
    (customer)/          Customer bookings, points, and profile
    (admin)/admin/       Admin panel
  features/              One folder per business capability
    auth/                Sign-up, sign-in, and roles
    users/               Profiles, phone number, and account deactivation
    services/            Haircuts, prices, and points per haircut
    schedule/            Opening hours and availability
    bookings/            Bookings and their statuses
    payments/            Payment receipts
    points/              Points history and redemption codes
    birthday-discount/   Birthday discount
    statistics/          Sales ranking and charts
    settings/            Transfer details, WhatsApp number, and other business settings
  shared/                Code used by several features
    components/          Generic UI components
    lib/                 Supabase client and utilities
    types/               Shared types
supabase/migrations/     Database schema changes
public/icons/            PWA icons
tests/
  integration/           Database and server tests
  e2e/                   Full user flow tests
```

Each feature has the same three folders:

- `components/`: the feature's UI.
- `domain/`: business rules, with no dependency on Next.js or Supabase.
- `server/`: database access and server actions.

## Teamwork

Issues, pull requests, and reviews are written in Spanish.

### Tasks

Each issue has a code: `U` for customers, `A` for admins, and `G` for general work. It ends with a `Depende de` section that lists the code and number of each issue that must be finished first, or `Nada`.

1. Pick an issue whose dependencies are closed. Assign it to yourself and move it to "En progreso" before you start.
2. Create a branch from an updated `main`. Name it with the type of change, the issue number, and a short name, such as `feat/7-puntos`. If a tool names the branch for you, `Closes #` in the pull request still links it to the issue.
3. Open a pull request with `Closes #` and the issue number, and request a review from your teammate. Move the issue to "En revisión".
4. Merge when it is approved, its conversations are resolved, and the checks pass. Then delete the branch.

The status in the [project board](https://github.com/users/urielulisesrivero-arch/projects/1) always matches the branch:

| Status | When |
|---|---|
| Pendiente | Nobody has started it. |
| En progreso | It has an assignee and a branch. |
| En revisión | Its pull request is open. |
| Terminado | Its pull request is merged. Closing the issue moves it here. |

### Reviews

Read the changes yourself before you approve, even if an AI helped you review. Check that:

- It meets every condition in the issue.
- The database and the server enforce permissions, not only the page.
- New behavior has tests, and the checks pass.
- It has no keys, receipts, or personal data. This repository is public.

Write the review in this order, and leave out the sections that do not apply:

```md
Revisé <commit> contra las condiciones de U1 (#5). <Se cumplen todas y lo apruebo. | Pido un cambio.>

## Qué hay que cambiar

1. **El problema en una oración.** Cómo se reproduce, qué efecto tiene y cómo se puede corregir.

## Sugerencias (no bloquean)

1. **La mejora en una oración.** Por qué conviene.

## Qué revisé

- **Permisos:** qué comprobaste y qué resultado dio.

## Qué probé

- Tests: cuántos pasaron y dónde los corriste.
- Lo que no pudiste probar.
```

| Choose | When |
|---|---|
| Approve | Nothing has to change. It can include suggestions. |
| Request changes | Something under "Qué hay que cambiar" must be fixed before merging. |
| Comment | You only have questions. It does not count as an approval. |

If a problem is in a specific line, comment on that line. The author fixes each suggestion in the same pull request, creates an issue for it, or replies with the reason for not doing it. New commits remove the approval, so ask for another review after pushing them.

## Rules

- `app` imports from `features` and `shared`.
- `features` import from `shared`. When one feature needs another, it uses that feature's `domain`, `components`, or `server` files directly.
- `shared` never imports from `features`, and `domain` never imports Next.js or Supabase.
- Unit tests live next to the file they test.
- Secrets go in `.env.local`, which is never committed.
