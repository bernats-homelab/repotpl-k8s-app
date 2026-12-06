#!/usr/bin/env bash
# Turns the template into an app: every tracked file that says `app-template` says the app's name now, the topic
# `homelab-managed` goes on the repository, and this script removes itself. Run it once, in the new repository.
#   scripts/init.sh <name>
# The name is a DNS-1123 label: it becomes the Deployment, the Service, the service.name of the telemetry and the
# catalog file of the homelab (kubernetes/apps/catalog/<name>.yaml). Nothing is committed here: review, then commit.
set -euo pipefail

readonly TEMPLATE_REPO="bernats-homelab/repotpl-k8s-app"
readonly TOPIC="homelab-managed"
readonly PLACEHOLDER="app-""template"

name="${1:-}"
if ! [[ "${name}" =~ ^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$ ]]; then
  echo "usage: $0 <name>   (lowercase letters, digits and '-', at most 63 characters)" >&2
  exit 2
fi

cd "$(dirname "${BASH_SOURCE[0]}")/.."
repo="$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##' | tr '[:upper:]' '[:lower:]')"
if [[ "${repo}" == "${TEMPLATE_REPO}" ]]; then
  echo "Run this in the repository generated from the template, not in the template itself." >&2
  exit 1
fi

mapfile -t files < <(git grep -l -F "${PLACEHOLDER}" || true)
if [[ ${#files[@]} -gt 0 ]]; then
  sed -i "s/${PLACEHOLDER}/${name}/g" "${files[@]}"
  echo "renamed ${PLACEHOLDER} to ${name} in ${#files[@]} files"
fi

# GitHub does not copy topics from the template. The topic puts the repository under the rulesets of the homelab
# (OpenTofu in Bemesko/homelab, docs/adr/020), so the main branch is protected only once it is there.
if command -v gh >/dev/null 2>&1 && gh repo edit "${repo}" --add-topic "${TOPIC}" >/dev/null 2>&1; then
  echo "topic ${TOPIC} added to ${repo}"
else
  echo "could not add the topic: run  gh repo edit ${repo} --add-topic ${TOPIC}" >&2
fi

rm -f "$0"

cat <<NEXT

Done: the app is ${name} (image ghcr.io/${repo}).

Next steps:
  1. Review the diff, then commit and push to main:
       git add -A && git commit -m "Initialise ${name} from the template" && git push origin main
  2. On the control node (the Raspberry Pi) in Bemesko/homelab: make github-apply
     (applies the branch rules to the repository now that it has the topic, docs/adr/020).
  3. Tag the first release on main (only the owner can create v*.*.* tags):
       git tag v0.1.0 && git push origin v0.1.0
     The workflow release.yaml builds the image and makes the GitHub Release.
  4. Once, after the first release: make the package public in GitHub (Packages > ${name} > Change visibility),
     so the cluster can pull it without credentials.
  5. If the app needs secrets beyond DATABASE_URL (which the platform gives), on the control node:
       scripts/app-secrets.sh ${name}
     from Bemesko/homelab. The Postgres and its backup come from the platform, not from this repository.
  6. For the homelab to open the onboarding pull request by itself, set the repository variable
     HOMELAB_DISPATCH_CLIENT_ID and the secret HOMELAB_DISPATCH_PRIVATE_KEY (the bemesko-homelab-dispatch App).
     Without them, the release still happens and the summary shows the catalog entry to add by hand.
  7. Renovate reads renovate.json here once it runs on this repository: the homelab's Renovate job selects repositories
     by the topic (docs/adr/021). Install the Renovate GitHub App for the owner of the repository first.
NEXT
