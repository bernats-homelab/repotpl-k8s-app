#!/usr/bin/env bash
# Validates what the app delivers, deploy/base (docs/adr/033): the rendered manifests against the Kubernetes schemas
# (kubeconform) and against good practice (kube-linter). The platform owns everything else (namespace, database,
# ingress, sign-in), so nothing else is validated here.
# The base uses the placeholder image `app-image`, which the platform replaces with a tag and a digest. The check sets a
# fixed tag in a throwaway overlay, so kube-linter judges the image the way it will run.
# The schemas are downloaded on the first run and cached in .cache/kubeconform.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
readonly REPO_ROOT
# The minor of the k3s the cluster runs (ansible/group_vars/all/main.yaml in bernats-homelab/homelab).
readonly KUBERNETES_VERSION="1.37.0"
readonly CACHE_DIR="${REPO_ROOT}/.cache/kubeconform"

mkdir -p "${CACHE_DIR}"

tmp="$(mktemp -d "${REPO_ROOT}/deploy/.validate-XXXXXX")"
trap 'rm -rf "${tmp}"' EXIT
cat >"${tmp}/kustomization.yaml" <<'YAML'
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - ../base
images:
  - name: app-image
    newName: ghcr.io/example/app-template
    newTag: validate
YAML

rendered="$(kustomize build "${tmp}")"
kubeconform -strict -summary \
  -kubernetes-version "${KUBERNETES_VERSION}" \
  -cache "${CACHE_DIR}" \
  -schema-location default - <<<"${rendered}"
kube-linter lint --config "${REPO_ROOT}/.kube-linter.yaml" - <<<"${rendered}"
