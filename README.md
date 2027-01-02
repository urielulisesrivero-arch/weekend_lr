# Weekend LR

Barbershop booking web app (PWA) with bank transfer payments or payment at the shop, a points system, and an admin panel.

Stack: Next.js and Supabase. Working today: registration, sign-in, roles, profile, user management, services with their prices and points, opening days and hours with special and closed dates, the payment and WhatsApp details of the shop, bookings with a payment receipt or to pay at the shop, points that customers redeem for discounts, missions that give extra points for paid bookings or for something that an admin approves, and a birthday discount. A cancelled or missed booking leaves its confirmed payment in favor of the customer, who books again with it, and admins write notes on that balance. Admins review bookings and their receipts, and see sales statistics, from the panel. Customers book a day, not a time or a barber, and can change the day or cancel until the day before.

Customers choose whether to receive news by email, when they register or from their profile. Admins write those emails from the panel, and a birthday email goes out on its own. Every email has a link to unsubscribe.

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

Then sign in, and add the [authenticator app](#second-step-of-the-admins) that every admin needs.

## Tests

| Command | What it checks | Needs |
|---|---|---|
| `npm run test:unit` | Business rules, next to their code | Nothing |
| `npm run test:integration` | Migrations, permissions, bookings, and points on an embedded Postgres | Nothing |
| `npm run test:backup` | A backup that is restored. It deletes everything in the local Supabase | Local Supabase and Docker |
| `npm run test:e2e` | Full flows and accessibility on desktop and phone sizes | Local Supabase, `npx playwright install chromium`, and the variables above plus `SUPABASE_SECRET_KEY` set in the shell |

GitHub Actions runs all of them, plus lint, type checks, and a CodeQL security analysis, on every pull request and on `main`. Dependabot proposes dependency updates weekly.

## Test site

The test site runs on Vercel, at `prueba.weekendclub.com.ar`. Cloudflare only manages the domain. The site uses the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` of the test project, which are set in Vercel. `vercel.json` runs it in Oregon, next to that database.

Vercel publishes `main` after every merge, and creates a preview for each pull request. Previews use the test project too.

If a pull request has migrations, apply them to the test project right before you merge it. Otherwise the new features fail on the test site:

1. From the branch of the pull request, run `npx supabase db push --remote --dry-run` and check the list.
2. Run the same command without `--dry-run`.

## Daily tasks

`vercel.json` starts them once a day, only on the published site. They need the `CRON_SECRET` and `SUPABASE_SECRET_KEY` of the [emails](#emails). To run one by hand, open Cron Jobs in the project settings of Vercel.

| Task | When, in Argentina | What it does |
|---|---|---|
| `/api/cron/receipts` | Between 5:00 and 6:00 | Deletes the receipts that no booking uses, a day after they were uploaded, and the ones of cancelled and rejected bookings, after 7 days |
| `/api/cron/reminders` | Between 9:00 and 10:00 | Tells the admins which bookings came to their day and nobody confirmed, and reminds the customers of the ones of the next day, confirmed or to pay at the shop |
| `/api/cron/birthday` | Between 10:00 and 11:00 | Sends the birthday emails |

The receipt of a cancelled or rejected booking is deleted 7 days after that change, as the owner decided. The number is in `20261229000400_delete_unconfirmed_receipts.sql` and in `RECEIPT_DAYS`. The other receipts are only deleted with the [data of their customer](#personal-data). If a customer takes more than a day to book after uploading a receipt, the page asks for it again.

A customer can have 10 receipts without a booking, and 5 pending bookings from today on, so nobody can fill the storage or the panel. The database checks it, in `20261228000700_customer_limits.sql`. The pages have the same numbers in `MAX_UNUSED_RECEIPTS` and `MAX_PENDING`, so change both places together.

The receipts of the bookings that were cancelled, rejected, or never answered count too: a customer can have 20 in 30 days without a confirmed payment, `MAX_UNCONFIRMED_RECEIPTS`. Without it, booking and cancelling would fill the storage. The last version of that check is in `20261229000200_receipts_of_unconfirmed_bookings.sql`.

"Turnos" warns the admins when a pending booking has the same file as another one, and says which. It compares the fingerprint that Supabase gives to each file. The booking keeps a copy in `receipt_etag`, so it still works after the file is deleted. But it does not notice another screenshot or photo of the same transfer. Admins still have to look for the payment in the account of the shop.

A pending booking never changes by itself, not even when its day passes. "Turnos" puts those first and says what to do with each one. From the day of the booking, the admins who turned on the [alerts](#booking-emails) also get one email each morning with the ones that still wait, except the ones to pay at the shop. It names 10, the ones of that day first, and says how many more there are.

The owner decided that the money of those bookings is not given back: the booking passes to another day. "Pasar a otro día", in "Turnos", confirms the payment and changes the day at once, so the points and the missions count for the new day. The price stays, also with the birthday discount on a day that does not have it, because the customer paid in time. It is not one of the 3 changes of the customer. `reschedule_booking` checks everything.

### Know when one fails

Without this, a failure is only in the logs of Vercel. [Healthchecks](https://healthchecks.io), the service that watches the [backups](#backups), writes when a task fails, and also when it did not run.

1. In the project of Healthchecks, create three checks with these exact slugs: `receipts`, `reminders`, and `birthday`. Each one expects a signal every day, with 3 hours of margin. Choose who gets the emails.
2. In the settings of that project, create a ping key.
3. In Vercel, add `CRON_PING_URL` to the Production environment only, with the value `https://hc-ping.com/` and the ping key. Then publish again.
4. In Cron Jobs, run each task by hand, and look for its signal in Healthchecks.

Only the name of the task and whether it worked leave the site, never data of customers. If Healthchecks does not answer, the task is done anyway.

When an email arrives:

- **It failed:** look for the time in the logs of Vercel. An error of the emails is often the daily limit of Brevo. Run the task again by hand the same day: it only does what is missing.
- **It did not run:** check in Vercel that Cron Jobs are on, and that the last publication worked. Then run the task by hand.

## Bookings for several people

A customer can book for up to 5 people, for example for themself and their child, and each one has a service. It is one booking: one payment, one answer from the admins, and one booking in the statistics and the missions. Its price and points are the ones of everyone, and the points go to the account of the customer. A code or the birthday discount is only for the service of the customer.

`bookings.service_id` is the service of the customer, and `booking_companions` has the ones of the others. The site does not ask who they are. The limit is in `create_booking` and in `MAX_PEOPLE`, so change both places together.

## Customers without an account

Some customers, like older people, do not use the site. An admin adds them in "Usuarios", "Agregar cliente", with only their name if the shop does not know more. Each time they come, the admin records the visit with its service. A visit is a confirmed booking of that day, already paid at the shop, so its points, missions, and sales are the same as always. The admin can also spend their points in a discount, or apply the birthday one.

They are a row in `profiles` without `account_id` and email: there is no user in Supabase, so nobody can sign in as them, and they get no emails. `add_visit` and `remove_visit` only work with them. "Quitar" is for a visit recorded by mistake: it takes back its points and leaves no money in favor, unlike cancelling a booking. That is why "Turnos" has no buttons for a visit, only a link to the page of the customer.

If one of them creates an account later, it is another customer, with its own points.

## Money that is paid at the shop

A customer can book without a transfer and pay at the shop. The page says that the bookings paid by transfer have priority. In "Turnos", those bookings are in "Próximos" with "Paga en el local", after the ones of the same day that were paid by transfer. The button "Cobré" records the payment, and only then the booking counts for points, missions, and sales. If the customer does not come, "No vino" closes it without points, debt, or money in favor.

The owner decided that a customer who misses a booking with the birthday discount loses the discount of that year, even without having paid. If the customer cancels it by the day before, or the shop cancels it, the discount can be used again.

They have nothing to answer, so they are not in "Pendientes" until their day passes without a payment. A customer can have only one of them to come at a time, because not showing up costs nothing. The database checks it, in `20261231000100_pay_at_shop.sql`.

Customers can move a booking to another open day in "Mis turnos", until the day before, without paying again. The owner decided up to 3 times for each booking: change the number in a new migration, in `move_booking` and the check of `moves`, and in `MAX_MOVES`. The price and the receipt stay the same. The points are calculated for the new day, because Thursdays give double, and so are the missions, which can take back points and annul codes that were not used, as when a booking is cancelled. A booking with the birthday discount can only move to another day of that discount, because its price has it.

A customer with some money in favor can book something more expensive, and owes the difference. "Turnos" shows it as "Falta cobrar", and its button records the payment once, so nobody has to write a note with the amount. If a note already covered a part, it asks only for the rest. Only the last booking with the balance can have a difference: to book again that way, the customer needs money in favor, which covers the earlier one first. Cancelling the booking later leaves that payment in favor too.

## Personal data

`/privacy` tells customers what the site saves, for what, where, and for how long. Update it in the same pull request that saves something new, uses another service, or keeps something for another time. The owner has to approve the text.

When a customer asks to delete their data, an admin does it in "Usuarios", "Saldo y notas". The account, points, balance, notes, and the [changes](#changes-that-the-admins-make) of the account are deleted at once, and the [daily task](#daily-tasks) deletes the receipts. The bookings and the codes stay without a customer, so the statistics do not change. Do not delete the account in Supabase, because that deletes its bookings too.

The [backups](#backups) keep the data for up to 30 days.

Brevo keeps its own log of the emails. Delete the contact and its logs there if the customer asks for it.

## Security

Anyone can call the API of Supabase without the site, because its address and its public key are in the browser. The permissions of the database protect the data, and `tests/integration/permissions.test.ts` checks them.

When you add a table, a view, or a function in a migration:

1. Enable row-level security in the table, or create the view with `security_invoker = true`.
2. Supabase gives new tables and functions every permission. Revoke them from `public`, `anon`, and `authenticated`, and grant only what is needed.
3. Give each function `set search_path = ''`, and never build SQL from texts with `execute`.
4. Run `npm run test:integration`. If the new permissions are right, add them to the lists in the test. A function that customers can call goes in `OWN_FUNCTIONS` if it only works with their own data, or in `ATTACKS` with what someone would send to reach the data of another customer.
5. If the table has data of customers, add a row for the customer in `createVictim`.

Each page tells the browser what it can load, in `src/shared/lib/content-security-policy.ts`. If a page needs something from another site, such as an image or a map, add its address there. Otherwise the browser blocks it, and `tests/e2e/security.spec.ts` fails. The other security headers are in `next.config.ts`.

### Second step of the admins

Admins sign in with their password and with a code of 6 numbers that an authenticator app shows on their phone, such as Google Authenticator. It is included in the free plan of Supabase. Customers are never asked for it.

The first time, `/second-step` shows a QR code to add the app. Until an admin adds it, whoever knows their password, or can read their email, could add their own. So ask each new admin to sign in and add it as soon as you give them the role.

The database checks it too. `private.is_admin()` is false in a session without the second step, so that session only has the permissions of a customer. Use that function in every permission of an admin, never the role alone.

To change a forgotten password, an admin needs the code of the email and the one of the app.

In a hosted project, check in Supabase, in Authentication, Multi-Factor, that the authenticator app (TOTP) is enabled. It is by default.

If an admin loses or changes their phone:

1. Make sure that it is them, in person or in a call. Whoever asks could have stolen the password. If the phone was stolen, they first change the password of their email, or the thief could use it to recover the one of the site.
2. In the Supabase SQL editor, remove their app and close their sessions, which includes the one of the lost phone:

   ```sql
   delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'admin@example.com');
   delete from auth.sessions where user_id = (select id from auth.users where email = 'admin@example.com');
   ```

3. Ask them to sign in at that moment and scan the new QR code. If the phone was stolen, they change their password in `/recover` instead of signing in, and then scan it.

A session that was open can last up to one more hour, also after closing all of them in "Mi perfil". To stop it at once, deactivate the account from another admin in "Usuarios", and activate it again after that hour.

If someone stops being an admin, run the first of those lines too. Otherwise they need the app to recover their password, and the page does not ask customers for its code.

### Automatic attempts

[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) checks that a person registers, signs in, or asks for a code. It is free, and people almost never see it. Supabase also limits the attempts of each address. The site asks Supabase for everyone, so it says the address of each visitor. Without the variables below, nobody is checked, and all the visitors share the same limits. The [privacy page](#personal-data) names Cloudflare only when `TURNSTILE_SITE_KEY` is there.

Do it in this order. If the last step goes before the others, nobody can sign in.

1. In Cloudflare, in Turnstile, create a widget in "Managed" mode for the domain of the site.
2. In Supabase, in Authentication, Rate Limits, turn on the forwarding of IP addresses.
3. In Vercel, add these variables to Production, and publish again:

   | Variable | Value |
   |---|---|
   | `TURNSTILE_SITE_KEY` | The site key of the widget |
   | `TURNSTILE_SECRET_KEY` | The secret key of the widget |
   | `CLIENT_IP_HEADER` | `x-real-ip`. Vercel writes it, and visitors cannot change it. In another host, use its own header. If Cloudflare stops managing only the domain and the visits go through it, this one has the address of Cloudflare |
   | `SUPABASE_SECRET_KEY` | The one of the [emails](#emails). It has to start with `sb_secret_`, because Supabase does not believe the address with the old keys |

4. Add `CLIENT_IP_HEADER` and `SUPABASE_SECRET_KEY` to Preview too, or nobody can sign in there after the last step. Previews do not have the check of Cloudflare, so keep the Vercel Authentication of Deployment Protection on for them.
5. Sign in on the published site, and check in the Auth logs of Supabase that the address is yours.
6. In Supabase, in Authentication, Attack Protection, turn on the CAPTCHA protection with Turnstile and the same secret key. It stops who calls Supabase without the site. The site does its own check, and Supabase skips this one for its secret key.

If Cloudflare fails and nobody can sign in, remove `TURNSTILE_SITE_KEY` from Vercel and publish again.

## Backups

`.github/workflows/backup.yml` copies the data every day, at 4:23 in Argentina, from the project that the site uses. GitHub can start it late or skip it, so it tries again at 8:41, 12:37, and 16:53 when the day has no backup yet. The copy has the database, the accounts with their passwords, the receipts, and the photos of the news and of the home page. It is encrypted before it is saved in the releases of another repository, which is private. Nothing stays in this one, which is public. Once a week, someone also [copies the last backup to a disk](#copy-one-to-a-disk).

What a customer asks to delete has to be gone from the backups in 30 days, counting the two that the receipts can take, as the [privacy page](#personal-data) says. So GitHub keeps each backup for 26 days, and the disk for 14, because it is only cleaned when someone uses it. If you change those numbers in `scripts/backup/layout.ts`, change that page too. A file that was deleted from the site stays until no backup has it.

Each new backup deletes the old ones of the same place, and nothing else. If the backups stop for good, delete by hand the releases of the private repository, and the folder of the disk.

### Set them up

1. In GitHub, create a **private** repository only for the backups, with a README so it is not empty. The backups refuse to use a public one. Only give access to who needs it.
2. In the GitHub settings of its owner, in Developer settings, create two fine-grained tokens that can only use that repository, and choose when they expire:
   - One with "Contents: Read and write", for the daily backup.
   - One with "Contents: Read-only", for the disk.

   Write here when they expire: _not created yet_. When the first one expires, the backups fail until someone changes it.
3. On your computer, run `npm run backup:key`. Save the private key in two safe places outside GitHub, such as the password managers of two people, and never on the disk of the backups. **Without it, nobody can open the backups.**
4. In [Healthchecks](https://healthchecks.io), create a check that expects a signal every day, with some hours of margin, and choose who gets the emails. It writes when a backup fails, and also when there is none. GitHub stops the schedule of a public repository after 60 days without activity. If that happens, turn it on again in Actions, Backup.
5. In the settings of this repository, in Environments, create `backup`, and allow only the `main` branch. Add these secrets there:

   | Secret | Value |
   |---|---|
   | `SUPABASE_DB_URL` | In Supabase, in Connect, the "Session pooler" address with the password of the database. GitHub cannot use the direct one. Encode the symbols of the password: `#` is `%23`, `@` is `%40`, and `/` is `%2F` |
   | `SUPABASE_SECRET_KEY` | The secret key of the Supabase project |
   | `BACKUP_TOKEN` | The token that can write |
   | `BACKUP_PING_URL` | The address of the check, without a slash at the end |

6. In Secrets and variables, Actions, Variables, add these variables. `BACKUP_REPOSITORY` goes last, because it turns on the backups:

   | Variable | Value |
   |---|---|
   | `SUPABASE_URL` | The address of the Supabase project |
   | `SUPABASE_DB_CERTIFICATE` | The content of the certificate that Supabase gives in the database settings, in SSL Configuration |
   | `BACKUP_PUBLIC_KEY` | The public key of step 3 |
   | `BACKUP_REPOSITORY` | The private repository, such as `owner/backups` |

7. In Actions, Backup, choose "Run workflow". GitHub limits how many files can be uploaded in an hour, so the first backup can fail if there are more than about 400. Run it again an hour later, and it continues.
8. Copy that backup to a disk, restore it in an empty project, as below, and delete the project.

### Copy one to a disk

Someone does it once a week, on a computer with this project. It works on Windows, without Docker and without the private key, and needs Node.js 22.18 or later. The token of GitHub can also delete the backups, so this copy is the one that is left if someone steals it. Keep the disk disconnected the rest of the time.

The first time, create a folder on the disk, and a file `.env.backup` in this project. Git ignores it.

```
BACKUP_REPOSITORY=owner/backups
BACKUP_TOKEN=the token that can only read
BACKUP_FOLDER=E:/weekend-backups
```

Then, each week, connect the disk and run:

```bash
npm run backup:download
```

It copies what is missing, and says the date of the backup, which has to be from today or yesterday. It also saves the code of the site in `code.zip`, to restore the backup if GitHub is not available. If two weeks go by without doing it, delete the folder, or the disk keeps data for longer than the privacy page says.

### Restore one

It needs a Supabase project without accounts. It never writes on one that has them.

1. Create the project, and apply the migrations that the backup had with `npx supabase link` and `npx supabase db push`. If `main` has newer ones, use the commit of that day. Without GitHub, unzip `code.zip`, run `npm ci`, and take out of `supabase/migrations` the ones after the backup. The next step says which one is the last.
2. Write in `.env.backup` the `SUPABASE_URL`, `SUPABASE_DB_URL`, `SUPABASE_SECRET_KEY`, and `SUPABASE_DB_CERTIFICATE` of the **new** project, with the values in double quotes, and `BACKUP_PRIVATE_KEY` with the private key. With `BACKUP_FOLDER`, it reads the disk. Without it, it reads GitHub, with `BACKUP_REPOSITORY` and `BACKUP_TOKEN`.
3. Run `npm run backup:restore`, or `npm run backup:restore -- 2026-12-28` for another day. It checks that every row and file is there. If it stops in the middle, run it again.
4. Delete those lines from `.env.backup`, above all the private key.
5. Set up the [account emails](#account-emails) in the new project, and change the keys of Supabase in Vercel and in the backups. People keep their password, but have to sign in again. The admins add their [authenticator app](#second-step-of-the-admins) again, because the backup does not have it.
6. Delete again the data of the customers who asked for it after that day.

`npm run test:backup` tries all of this on the local Supabase, with a GitHub that is not real, and deletes what the database has.

## Emails

News and birthday emails go through [Brevo](https://www.brevo.com). Until it is set up, admins can write a message and see its preview, but not send it.

1. In Brevo, add the domain in Senders, Domains, and create the DNS records that it shows. They go in Cloudflare.
2. In Brevo, add the address of `EMAIL_FROM` as a sender. The emails of a sender that is not verified may be accepted and never arrive.
3. In Brevo, in SMTP & API, API keys, check that unknown IP addresses are not blocked. Vercel changes its address, so Brevo would refuse the emails. Brevo may turn on the blocking by itself after some weeks, so look here first if the emails stop.
4. In Brevo, create an API key. If it lets you choose the permissions, allow only sending emails. Keep the key only in Vercel, because it works from any address.
5. In Vercel, add these variables to the Production environment only, so previews never write to customers. Then publish again.

| Variable | Value |
|---|---|
| `BREVO_API_KEY` | The API key from Brevo, not the SMTP key |
| `EMAIL_FROM` | The sender, such as `Weekend LR <novedades@weekendclub.com.ar>` |
| `EMAIL_FROM_BOOKINGS` | The sender of the emails about a booking, such as `Weekend <cuentas@weekendclub.com.ar>`. Without it, they use `EMAIL_FROM` |
| `SITE_URL` | The address of the site, such as `https://prueba.weekendclub.com.ar`. The preview of a shared link also uses it |
| `CRON_SECRET` | A long random text. Vercel sends it when it starts the [daily tasks](#daily-tasks) |
| `SUPABASE_SECRET_KEY` | The secret key of the Supabase project. The daily tasks and the alerts about bookings use it |
| `CRON_PING_URL` | Optional. Where the [daily tasks](#daily-tasks) tell how they ended |

If Brevo refuses a message, for example because the daily limit is over, the panel says how many people are missing and lets the admin continue during the next 7 days. Nobody gets the same message twice. Only the customers who confirmed their email get news and birthday emails.

A message can have one photo. The browser of the admin makes it smaller and removes the data that phones add, such as the place, and it is uploaded only when the message is sent. It stays in the public `news` bucket of Supabase, because emails load it from there without a session. Nobody can replace or delete it from the site. If someone asks to remove a photo, delete the file in Supabase, in Storage. It then disappears from the emails that were already sent, except where an email app keeps a copy.

Brevo adds its own link to unsubscribe in the header of each email, which some email apps show next to the sender. Whoever uses it stops getting the emails of that sender, but the site does not know, so the profile still says that they accept news. The link at the end of the email does change the profile.

News and birthday emails share the limits of the Brevo plan. The free plan allows 300 emails per day and adds the Brevo logo. If news use up the daily limit before the birthday emails start, the greetings of that day are lost, because they are not sent later. Send long lists after 11:00, or choose a plan with a higher limit.

### Changes of the payment details

Whoever changes the alias receives the transfers of the customers. When an admin saves another alias, CVU, account holder, Mercado Pago link, or WhatsApp in "Pagos y contacto", the panel shows what is going to change and asks first. Then every active admin gets an email, also the one who made the change, because someone else may be using their account.

A trigger of the database keeps who made each change, when, and the value before, in `settings_changes`. The panel shows the last 50. Nobody can change or delete them from the site, not even with the secret key. A change made in Supabase is kept too, without a name, but it sends no email.

### Changes that the admins make

Other triggers keep what changes in the services, the benefits, the missions, the birth dates, and the status of the accounts, in `admin_changes`. Every admin can read it in "Cambios". Like the changes of the payment details, nobody can change or delete it from the site, and a change made in Supabase is kept without a name.

When a customer is deleted, the changes of their account are deleted too. What stays is that an account was deleted, when, and by whom. To keep another column, add it to the trigger of its table in a new migration, and to `src/features/admin-changes/domain/change.ts`.

### Booking emails

Customers get an email when an admin confirms, rejects, or cancels their booking, or passes it to another day, even if they do not accept news. Give it a sender that is not the one of the news, because whoever unsubscribes from a sender with the link of Brevo stops getting all its emails. The one of the account emails works.

The booking changes even if the email fails. The email is not sent again, and the panel tells the admin to write on WhatsApp. These emails count for the daily limit of the Brevo plan too.

Customers also get an email when an admin closes a day that they booked. The panel asks first, and then lists those customers until their bookings are cancelled or the day opens again. Closing a day does not cancel its bookings.

The day before a confirmed booking, a [daily task](#daily-tasks) reminds its customer, unless the shop is closed that day. Whoever books or is confirmed later that day gets no reminder. If the task fails, for example because the daily limit is over, start it again by hand the same day: it only takes the ones that are missing. The admins do get again the email about the bookings that nobody confirmed.

Admins can turn on an email for each booking that a customer makes, moves to another day, or cancels, in their profile. It needs the `SUPABASE_SECRET_KEY` of the [emails](#emails). It is sent after the customer gets the answer, so a failure does not change the booking. Only the first 3 bookings of each customer in 24 hours send one, the first 3 changes of day, and the first 3 that they cancel, so nobody can use up the daily limit by booking many times.

These emails fit in the 300 per day of the free plan: with 40 bookings in a day and 2 admins with the alerts, they are 80 alerts, 40 answers, and 40 reminders, which leaves 140 for the codes of the accounts and the alerts of the bookings that are moved or cancelled. A message of news to many customers can use up the rest, so send it when the shop is closing.

### Account emails

Supabase sends the email that confirms a new account and the one that recovers a password. Its own service only writes to the team of the project, so each hosted project sends through [Brevo](https://www.brevo.com), like the news. The domain has to be verified there first.

1. In Brevo, add `cuentas@weekendclub.com.ar` as a sender. It is not the one of the news, because whoever unsubscribes from a sender with the link of Brevo stops getting all its emails.
2. In Brevo, in SMTP & API, SMTP, create an SMTP key. It is not the API key that Vercel uses. In Settings, Security, Authorized IPs, check that unknown addresses are not blocked for SMTP keys, because Supabase does not send from a fixed one.
3. In Supabase, in Authentication, SMTP Settings, turn on custom SMTP. The host is `smtp-relay.brevo.com` and the port `587`. The username is the whole login that Brevo shows next to the key, with its `@smtp-brevo.com`, and the password is the key. The sender is `cuentas@weekendclub.com.ar`, with the name `Weekend`.
4. In Authentication, Email Templates, "Confirm signup", paste `supabase/templates/confirmation.html`, and in "Reset password", `supabase/templates/recovery.html`. In the emails about security, turn on "Password changed" and paste `supabase/templates/password_changed.html`. The subjects are in `supabase/config.jsonc`.
5. In Authentication, Sign In / Providers, Email, check that the length of the email OTP is 6, because the page only accepts codes of 6 numbers, and set its expiration to 900 seconds. In Phone, check that the phone confirmation is not turned off. If it is, registering an email that already has an account shows an error, which tells who is a customer.
6. In Authentication, Sign In / Providers, Email, turn on "Secure email change", "Secure password change", and "Require current password when updating". They need each other: the last one skips the sessions that were opened with a code.
7. There too, turn on "Confirm email". Do it last, because nobody can confirm an account if the emails do not arrive.

The emails have a code instead of a link, because Brevo changes the links to count the clicks, and [Supabase says that its links do not work like that](https://supabase.com/docs/guides/auth/auth-email-templates).

The code has 6 numbers and lasts 15 minutes. The page can send another one, after a minute. Whoever closes the page can sign in with their password to enter the code, or register again if the password is not accepted.

A password has at least 8 characters, and cannot be one of the most used, such as `Contraseña123` or `boca juniors`, nor only a date, nor the email of the person. The list is in `src/features/auth/domain/common-password.ts`. It is written by hand, so it does not have every leaked password. Customers who already had one of those go on with it, but admins cannot sign in until they choose another in `/recover`. An admin who is already signed in finds out the next time.

Only the site checks that list. Whoever registers with the API of Supabase can still choose a common password, which only puts their own account at risk. To refuse them there too, Supabase has its own list of leaked passwords, in Authentication, but it needs the Pro plan. None of the hooks of the free plan gets the new password.

Whoever forgot their password asks for a code in `/recover`, and writes it there with the new password. The answer is the same if the email has no account. The change closes the sessions of the other devices, which can take up to one hour.

Sessions do not expire on their own, also the ones of the admins, as the owner decided. Supabase can close them after some time without use, but only in the Pro plan. Whoever loses a phone closes the session of all their devices in "Mi perfil". The other devices cannot renew theirs, so they are out in an hour at most.

Anyone with an open session can call the API of Supabase without the page, so a borrowed phone must not be enough to take the account. With the settings above, a new password needs the current one, and also a code from the email if the session is older than 24 hours. A session opened with a code can change it during its first 24 hours, which is what `/recover` does. Each change sends an email to the person. If the email of an account changes, in the API or in the dashboard, a trigger copies it to the profile.

Supabase starts with 30 account emails per hour, and from the same address, every 5 minutes, 30 attempts to sign in and 30 to enter a code. Keep the last two: a person never gets there, a shop with several people on the same Wi-Fi hardly does, and a robot gets 90 tries in the 15 minutes of a code, which has a million combinations. They only count each visitor apart after setting up the [automatic attempts](#automatic-attempts), so do that before many people register. All of them can be changed in Authentication, Rate Limits. They also count for the daily limit of the Brevo plan, which is 300 emails on the free one. If the news use it up, nobody can confirm a new account or recover a password until the next day, so choose [another plan](https://www.brevo.com/pricing/) before more than about 250 customers accept the news.

### Check the emails

Use an account with an email of yours that accepts the news.

1. Register a new account. The email arrives in Spanish with a code, which confirms the account and signs in. If the email does not arrive or the code does not work, turn off "Confirm email" until it is solved, so people can register. The reason is in the Auth logs of Supabase: `535 Authentication failed` means that the username or the key of Brevo is wrong. Whoever registered meanwhile has to register again, and keeps their first password.
2. Sign out and use "Olvidé mi contraseña". The code changes the password, the previous one stops working, and another email says that it changed.
3. In "Novedades", write a message with a photo and check how many people will get it, because it goes to all of them. Send it, check that the photo is below the text, and open the link to unsubscribe. The profile then shows that the account does not accept news.
4. Accept the news again. As an admin, in "Usuarios", change the birth date of that account to today's day and month. In Vercel, open Cron Jobs in the project settings and run `/api/cron/birthday`. It greets everyone whose birthday is today, once.

If an email does not arrive, look for it in the transactional logs of Brevo, and in the spam folder.

## Design

`src/app/globals.css` has the colors and styles of the whole site: black, white, grey, and a bit of beige. It styles plain HTML, so a new form, list, or table already looks right. A few classes cover the rest, such as `button` for a link that looks like a button, `secondary` and `quiet` for lighter buttons, `card`, `rows`, `badge`, `fields`, and `actions`.

The icons next to the words are in `src/shared/components/icon.tsx`: `<Icon name="calendar" />`. Screen readers skip them, so a button that only shows an icon also needs a hidden text or an `aria-label`.

Each color has a light and a dark version there, so use the variables instead of fixed colors. The site follows the mode of the device until the person presses the button in the header, which saves their choice in the `theme` cookie.

## Installed app

People can install the site from the browser menu. On an iPhone, the option is "Add to Home Screen", in the share menu.

- `src/app/manifest.ts` has the name, icons, and colors of the app.
- `public/sw.js` shows `public/offline.html` when there is no connection. That page is the only thing it keeps on the device. Do not add other pages there, because they have personal data. After you edit `offline.html`, change the number in `sw.js`.
- `src/shared/components/offline-notice.tsx` warns when the connection is lost. Until it comes back, no form is sent, so people keep what they wrote.

The icons come from `src/app/icon.svg`. If the logo changes, export them again in `public/icons/` and `src/app/apple-icon.png`.

## Haircuts

The home page shows six haircuts and six beards to choose from. The head is big, with the chosen haircut and beard, and turns with a drag or the arrow keys. A button gives it a whole turn, and another one shows it in the whole screen, on the devices that allow it. Only the images of the chosen ones are downloaded. The small pictures of the choices are all in one file. `public/cortes-360/` has the viewer, `haircut-360.js`, and 48 images of each haircut and beard in two sizes. The images of a beard are transparent, and go over the ones of the haircut. The names are in `src/features/services/components/haircuts.tsx`.

Each section of the home page is a card, with the class `tile`. The menu is the same in the home page and in the account of the customer: in the header of a computer, and at the bottom of a phone. Its links are in `src/shared/components/account-menu.tsx`.

The links of the admin panel are in `src/app/(admin)/admin/layout.tsx`, in groups. On a phone, the ones of every day are at the bottom, and "Más" opens the others. The `@bar` folder next to it is the top of the panel, with the day, its hours, and a search of customers. The numbers above the bookings are in the page of "Turnos", where admins start.

The sections of the home page rise as they enter the screen, and the theme button opens the other mode in a circle. People who asked their device for less movement see neither. The pieces that rise are listed in `src/shared/components/rise-on-scroll.tsx`.

Browsers keep the images for a year. After replacing any of them, change `VERSION` in that file.

## Photos of the home page

The photo at the top changes every 6 seconds. It shows the ones that the admins add, order, and delete in "Fotos". Without any, or if none of them loads, it shows the shop, `src/app/(public)/shop.jpg`. Visitors can go back and forward with the buttons or with a finger, and pause them. They do not change by themselves for the people who asked their device for less movement.

There can be 12. The limit is in `MAX_HOME_PHOTOS` and in `add_home_photo`, in `20261229000500_home_photos.sql`, so change both places together.

The browser of the admin makes each photo smaller, up to 1400 pixels and 400 KB, and removes the data that phones add, such as the place. The page loads one photo at a time, and only while they are in view. The files are in the public `home` bucket of Supabase. The bucket has the same limit of size as `HOME_PHOTO`, set in `20261229000600_larger_home_photos.sql`.

Deleting a photo also deletes its file. Whoever saw it can still have a copy in the browser for an hour, and the [backups](#backups) keep it for up to 30 days.

## Barbers

The home page presents the barbers that the admins add in "Barberos", in the order that they choose. It is only a presentation: customers book a day, not a barber. Without any, that part is not there. Only the name is required.

The data and the photos are public, so ask each barber first. The database does not give the hidden ones to anyone but the admins, but whoever has the address of a photo can still open it. To remove the photo too, delete the barber or the photo. As with the [photos of the home page](#photos-of-the-home-page), a browser can keep a copy for an hour, and the [backups](#backups) for up to 30 days.

The days and hours of each barber are a short text that the admin writes. Nothing checks them against the opening hours of the shop, so change them by hand when those change.

The panel asks for the year when the barber started, and the page counts the years of experience. There can be 12 barbers. The limit is in `MAX_BARBERS` and in `save_barber`, in `20270103000300_barber_hours.sql`, so change both places together. The photos are in the public `barbers` bucket of Supabase, which has the same limit of size as `BARBER_PHOTO`.

## Folder structure

```text
src/
  app/                   Routes and pages only, no business rules
    (public)/            Landing page and privacy
    (auth)/              Login, second step of the admins, and registration
    (customer)/          Customer bookings, points, and profile
    (admin)/admin/       Admin panel
  features/              One folder per business capability
    auth/                Sign-up, sign-in, and roles
    users/               Profiles, phone number, account deactivation, and data deletion
    barbers/             Who works at the shop
    services/            Haircuts, prices, and points per haircut
    schedule/            Opening hours and availability
    bookings/            Bookings and their statuses
    payments/            Payment receipts
    points/              Points history and redemption codes
    missions/            Missions that give extra points
    birthday-discount/   Birthday discount
    news/                News and birthday emails, and the consent to receive them
    statistics/          Sales ranking and charts
    admin-changes/       History of what the admins change
    settings/            Transfer details, WhatsApp number, and other business settings
  shared/                Code used by several features
    components/          Generic UI components
    lib/                 Supabase client and utilities
    types/               Shared types
supabase/migrations/     Database schema changes
scripts/backup/          Daily backup, and how it is restored
public/                  Icons, service worker, and offline page of the installed app
  cortes-360/            Viewer and images of the haircuts and beards
tests/
  integration/           Database and server tests
  e2e/                   Full user flow tests
  backup/                A backup that is restored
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
