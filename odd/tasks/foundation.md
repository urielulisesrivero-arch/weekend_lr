# Foundation: app base, tests, and CI

Objective: a runnable base with accounts, roles, bookings and points rules, covered by automated tests and GitHub Actions.
Branch: `feat/foundation`. Delivery: `ask-on-risk`. Test runner: Vitest (unit, integration) and Playwright (e2e).

## Specs

- S1 Tests: "quiero que hagas los test de integracion tambien los e2e y los github actions y si vos ves que faltan otros agrega los necesarios".
- S2 Accounts: "que se puedan registras los usuarios o iniciar sesión que pongan si o si su nombre y apellido completo, el numero de teléfono y correo electrónico"; also "que en el apartado de registrarse ponga su fecha de nacimiento no importa la edad".
- S3 Phone: "que salga un alerta o algo por que si no pone bien el numero"; "quiero que después lo pueda editar si lo coloco mal".
- S4 Roles: "2 roles el de admin y usuario"; the admin can "ver que usuarios se registro y darle de baja".
- S5 Bookings: "pendiente no se le cargan los puntos rechazado igual no se cargan los puntos y confirmado si se le cargan los puntos". A receipt is required: "una vez que suba ahí recién habilitar el botón de reservar turno".
- S6 Reversal: "si es que no vino o se le devolvió el dinero sacarle esos de ese turno o si canjeo los puntos y no pudo ir al turno devolverle los puntos que canjeo".
- S7 Codes: "un código de 5 dígitos que sea irrepetibles y que sean solo alfanumerico por los puntos y que el admin los pueda comprobar".

Assumptions, pending the shop owner: several barbers are supported; prices, durations, and points are sample data; phones are Argentine unless an international prefix is given.

Out of scope here: visual design, booking and points screens, statistics, birthday discount, WhatsApp tab, PWA installation.

## Tasks

- [x] T1 Project scaffold and tooling (S1). Inline. Commit: `chore: scaffold`.
- [x] T2 Accounts, phone validation, and roles: schema, screens, tests (S2-S4). Inline. High risk: item 2. Commit: `feat(auth)`.
- [x] T3 Bookings and points rules: schema and tests (S5-S7). Inline. High risk: item 4. Commit: `feat(bookings)`.
- [ ] T4 E2E flows and GitHub Actions (S1). Inline. High risk: item 5. Commit: `ci`. Pending: first run on GitHub.

## Log

- L1 (2026-12-22) Original request: "quiero que hagas los test de integracion tambien los e2e y los github actions y si vos ves que faltan otros agrega los necesarios". It follows the offer to start the base in Next.js and Supabase; tests need that base, so it is built here.
- L2 (2026-12-22) Evidence: lint and types clean; 20 unit, 44 integration, and 26 e2e tests passed. Six rules broken on purpose were each caught by the integration tests.
- L3 (2026-12-22) Docker Desktop does not start on the development machine, so the local e2e run used a temporary stand-in for the Supabase API over the real migrations. The run against real Supabase is pending in GitHub Actions.
- L4 (2026-12-22) Finding: the users table overflowed on phones and hid the "Dar de baja" button. Fixed with a scrollable region.
- L5 (2026-12-22) Independent verification found one blocker in S6: points redeemed for a booking were lost when the code was already marked as used. Fixed with a failing test first. Also rejected mobile numbers without an area code. Open for the shop owner: a code stays valid when the booking that earned its points is later cancelled, which leaves a negative balance.
