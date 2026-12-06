# App template (homelab, platform contract v1)

Template for an app that runs on the homelab's k3s cluster. It is a Nuxt 4 app with one Postgres, a notes list as an
example, `/healthz` and `/readyz`, OpenTelemetry, and a PWA shell. The platform gives it the rest: the namespace, the
Postgres and its backup, the Ingress, the sign-in, the probes and the SLO. The decision is
[docs/adr/033](https://github.com/Bemesko/homelab/blob/main/docs/adr/033-app-platform-contract.md) of Bemesko/homelab.

## What the platform expects from this repository

| Path | Use |
| --- | --- |
| `deploy/base/` | A Deployment and a Service named `app-template` (renamed by `scripts/init.sh`). Nothing else: no Ingress, no Secret, no Postgres. |
| `deploy/base/kustomization.yaml` | No `images:` block. The placeholder image `app-image` is replaced by the platform with the tag and digest of the release. |
| `DATABASE_URL` | Required. Read from the Secret `<name>-postgres-app`, key `uri`, which the platform creates. |
| `ConfigMap <name>-otel` | Optional: the OpenTelemetry settings. The app reads them as environment variables. |
| `GET /healthz` | Liveness: 200 while the process is up. It never touches the database. |
| `GET /readyz` | Readiness: 200 when the database answers, 503 otherwise, with no body. |

The contract is checked in CI by `lib-app-ci` of the homelab (`pipelines/scripts/check-app-contract.py`).

## Start a new app

1. Create a repository from this template (GitHub: *Use this template*), under `Bemesko` or `bernats-homelab`.
2. Clone it and run `scripts/init.sh <name>` once. The name is a DNS label (`notes`, `my-app`). The script renames the
   placeholder everywhere, adds the topic `homelab-managed` and removes itself. It prints the steps that follow.
3. Commit and push to `main`, tag `v0.1.0` on `main`, and follow the printed steps: the branch rules of the homelab,
   the first release, the public package, and the secrets if the app needs any.

The homelab opens the pull request that puts the app on the cluster (the catalog file
`kubernetes/apps/catalog/<name>.yaml`); a new app is onboarded once, then every release is a pull request of its own.

## Develop

Everything runs in containers: the laptop needs Docker, `make`, and the tools of `scripts/setup-tools.sh`
(`make deps`).

| Command | What it does |
| --- | --- |
| `make dev` | The app with hot reload on http://localhost:3000, against the dev Postgres and the collector of `compose.yaml`. |
| `make test` | Lint (pre-commit), unit, architecture, contract and the manifests. No database needed. |
| `make integration` | The built server against a fresh database per test file. |
| `make e2e` | Playwright on the production build, in a phone-sized browser (Pixel 7). |
| `make run` | The production image as the cluster runs it: read-only root, port 8080. |
| `make migrations-lock` | Locks the SQL of a new migration. A published migration is never edited. |

Migrations live in `server/db/migrations.ts` and run once at start-up, under an advisory lock, so several replicas
can start together.

## Release

Push a tag `vX.Y.Z` on `main`. The workflow `release.yaml` calls the shared release of the homelab
(`lib-app-release`): it builds `ghcr.io/<repository>:<tag>`, makes the GitHub Release and, if the dispatch variables
are set, tells the homelab. Only the owner can create version tags (a ruleset).

## Layout

```
app/            the client: one page (Nuxt, SPA)
server/         the API, the probes, the database and the telemetry (Nitro)
shared/         the contracts of the API, used by the tests
deploy/base/    the manifests the platform renders (see above)
otel/           the OpenTelemetry bootstrap, loaded before the server
tests/          unit, architecture, contract, integration and e2e
scripts/        init.sh, setup-tools.sh, validate-manifests.sh, migrations-lock.mjs
```
