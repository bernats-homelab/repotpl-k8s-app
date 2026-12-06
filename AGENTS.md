# AGENTS.md

Guidance for agents and contributors working in this repository (an app generated from the homelab template).

- The contract is in [docs/adr/033](https://github.com/Bemesko/homelab/blob/main/docs/adr/033-app-platform-contract.md)
  of Bemesko/homelab. `deploy/base` is the only deployment: never add an Ingress, a Secret, a Postgres, an overlay or
  an `images:` block there. The platform owns them.
- Everything runs in containers (`make`). Do not install Node or Postgres on the machine, and do not use a
  `docker.io` image without a digest. The Node image digest is the same in the Dockerfile and the Makefile.
- The schema changes only by a new migration in `server/db/migrations.ts`. Run `make migrations-lock` to lock it; never
  edit a migration that was published.
- Postgres is used only in `server/utils/db.ts`; the environment is read only where the architecture tests allow it.
  Run `make test` and `make integration` before a change is done.
- Telemetry follows the contract: `OTEL_SERVICE_NAME` names the app, logs are JSON lines with `trace_id`, and the
  spans are named by their operation (`GET /api/notes`, `SELECT note`). Do not add a second exporter.
- Secrets are never committed. The platform gives the database URL; anything else goes through the homelab's
  `scripts/app-secrets.sh`, on the control node.
- Versions: the Renovate of the homelab updates `package.json`, the Dockerfile, the Makefile and the workflows. Do not
  bump images by hand, and keep the Playwright image equal to the version of `@playwright/test`.
- Releases are version tags `vX.Y.Z` on `main`, created by the owner. Do not move a published tag.
- The code, the comments, the names and the docs are in English.
