#!/usr/bin/env bash
# Installs the tools of this repository into ~/.local/bin, with pinned versions and sha256
# (a subset of scripts/setup-control-node.sh of Bemesko/homelab; the same versions).
#   setup-tools.sh               -> everything (the laptop and the CI)
#   setup-tools.sh kustomize ... -> only the tools named (the other CI jobs)
set -euo pipefail

readonly BIN_DIR="${HOME}/.local/bin"

# --- pinned versions (change a version and its sha256 together) ------------
readonly PRE_COMMIT_VERSION="4.7.0"
readonly KUBECONFORM_VERSION="v0.8.0"
readonly KUBECONFORM_SHA256="9bc2bffbf71f261128533edaf912153948b7ff238f9a531ae6d34466ec287883"
readonly KUBE_LINTER_VERSION="v0.8.3"
readonly KUBE_LINTER_SHA256="1a6d8419b11971372971fdbc22682b684ebfb7cf1c39591662d1b6ca736c41df"
readonly KUSTOMIZE_VERSION="v5.8.3"
readonly KUSTOMIZE_SHA256="cb9e31198d3f63b44848bd0afc4c8efc56e6cfef9c93a4a39a211940e6decd61"
# -----------------------------------------------------------------------------

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }

# download <url> <sha256> <dest>
download() {
  local url="$1" sha="$2" dest="$3"
  curl -fsSL --retry 3 -o "${dest}" "${url}"
  echo "${sha}  ${dest}" | sha256sum --check --quiet -
}

# install_bin <name> <version> <url> <sha256> [path-inside-tar]
install_bin() {
  local name="$1" version="$2" url="$3" sha="$4" member="${5:-}"
  local stamp="${BIN_DIR}/.${name}-${version}"
  if [[ -f "${stamp}" && -x "${BIN_DIR}/${name}" ]]; then
    return 0
  fi
  log "installing ${name} ${version}"
  local tmp
  tmp="$(mktemp -d)"
  download "${url}" "${sha}" "${tmp}/artifact"
  if [[ -n "${member}" ]]; then
    tar -xzf "${tmp}/artifact" -C "${tmp}" "${member}"
    install -m 0755 "${tmp}/${member}" "${BIN_DIR}/${name}"
  else
    install -m 0755 "${tmp}/artifact" "${BIN_DIR}/${name}"
  fi
  rm -rf "${tmp}" "${BIN_DIR}/.${name}-"*
  touch "${stamp}"
}

install_tool() {
  case "$1" in
    pre-commit)
      # Its own pipx home: ignores existing installs (for example /opt/pipx on the GitHub runners)
      PIPX_HOME="${HOME}/.local/share/pipx" PIPX_BIN_DIR="${BIN_DIR}" \
        pipx install --force "pre-commit==${PRE_COMMIT_VERSION}" >/dev/null
      ;;
    kubeconform)
      install_bin kubeconform "${KUBECONFORM_VERSION}" \
        "https://github.com/yannh/kubeconform/releases/download/${KUBECONFORM_VERSION}/kubeconform-linux-amd64.tar.gz" \
        "${KUBECONFORM_SHA256}" kubeconform
      ;;
    kube-linter)
      install_bin kube-linter "${KUBE_LINTER_VERSION}" \
        "https://github.com/stackrox/kube-linter/releases/download/${KUBE_LINTER_VERSION}/kube-linter-linux.tar.gz" \
        "${KUBE_LINTER_SHA256}" kube-linter
      ;;
    kustomize)
      install_bin kustomize "${KUSTOMIZE_VERSION}" \
        "https://github.com/kubernetes-sigs/kustomize/releases/download/kustomize%2F${KUSTOMIZE_VERSION}/kustomize_${KUSTOMIZE_VERSION}_linux_amd64.tar.gz" \
        "${KUSTOMIZE_SHA256}" kustomize
      ;;
    *)
      echo "unknown tool: $1" >&2
      exit 2
      ;;
  esac
}

main() {
  if [[ "$(uname -s)-$(uname -m)" != "Linux-x86_64" ]]; then
    echo "Run on Linux x86_64 (Ubuntu) or on a Linux runner." >&2
    exit 1
  fi
  mkdir -p "${BIN_DIR}"
  case ":${PATH}:" in
    *":${BIN_DIR}:"*) ;;
    *) echo "Add ${BIN_DIR} to PATH (for example in ~/.bashrc)." >&2 ;;
  esac
  export PATH="${BIN_DIR}:${PATH}"

  local tools=("$@")
  if [[ ${#tools[@]} -eq 0 ]]; then
    tools=(pre-commit kubeconform kube-linter kustomize)
    log "apt packages"
    sudo apt-get update -qq
    sudo apt-get install -y -qq curl git jq make pipx python3 python3-yaml >/dev/null
  fi

  local tool
  for tool in "${tools[@]}"; do
    install_tool "${tool}"
  done
  log "done"
}

main "$@"
