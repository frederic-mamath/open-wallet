# Open Wallet

Self-hosted tracking of your bank accounts: what comes in, what goes out. Your data stays on your
machine.

**Status: early development.** You can add accounts and see their balances, and track
subscriptions by category with their monthly and yearly cost. Importing transactions and monthly
reports are not built yet.

## Run it with Docker

```bash
git clone https://github.com/frederic-mamath/open-wallet.git && cd open-wallet
cp .env.example .env    # then fill in the two secrets
docker compose up --build --detach
```

Open http://localhost:3000 and create the owner account straight away: the first person to sign up
owns the installation, and sign-up closes after that.

By default the app only answers on the machine it runs on. To reach it from other devices, use a VPN
such as Tailscale or a reverse proxy with HTTPS, and set `APP_URL` to the address you type in the
browser. Don't expose it directly to the internet.

### Back up and restore

```bash
docker compose exec -T db pg_dump -U openwallet -Fc -N pgboss openwallet > open-wallet.dump
```

```bash
docker compose stop app
docker compose exec -T db pg_restore -U openwallet -d openwallet --clean --if-exists < open-wallet.dump
docker compose start app
```

The job queue (`pgboss`) is left out because the app rebuilds it at startup. The dump is not encrypted. Encrypt it before storing it elsewhere, and keep a copy of `.env`.

## Develop

Requires Node 22.12 or later, pnpm and Docker.

```bash
pnpm install
pnpm db:up    # Postgres on port 5433
pnpm dev      # http://localhost:5173
```

| Command                                      | Purpose                                          |
| -------------------------------------------- | ------------------------------------------------ |
| `pnpm test`                                  | Unit and API tests (needs `pnpm db:up`)          |
| `pnpm test:e2e`                              | Browser test against a fresh Docker installation |
| `pnpm typecheck`, `pnpm lint`, `pnpm format` | Code checks                                      |
| `pnpm db:generate`                           | Create a migration after editing the schema      |

Migrations run when the API starts.

### Layout

- `apps/web`: React, Vite, TanStack Router and Query, Tailwind, shadcn/ui
- `apps/api`: Fastify, Drizzle, Better Auth, pg-boss. Also serves the built frontend.
- `packages/shared`: validation schemas and money helpers used by both

### Rules worth knowing

- Amounts are integers in the currency's minor unit (cents). Never use floats.
- Imported rows carry an `import_key`, unique per account, so re-importing a file adds nothing.
- Both sides of a transfer between your own accounts share a `transfer_id`, so reports can skip them.
- Never commit real bank exports. Test fixtures must be made up and named `*.example.csv`.

## Licence

[AGPL-3.0](LICENSE)
