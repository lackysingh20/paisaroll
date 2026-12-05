#!/usr/bin/env bash
# Runs Terraform for one environment in the pinned image (ADR 0400). Used by
# .github/workflows/infra.yml and security.yml. Applies run only in GitHub Actions.
#   infra/scripts/tf.sh <staging|prod> <terraform args...>
#   infra/scripts/tf.sh staging plan -lock=false -out=tfplan
# Forwards every non-empty TF_VAR_* variable, plus the credentials file that
# google-github-actions/auth writes into the checkout (mounted at /w).
set -euo pipefail

# shellcheck source=infra/scripts/images.sh
source "$(dirname "$0")/images.sh"

usage() { echo "usage: $0 <staging|prod> <terraform args...>" >&2; exit 2; }
[[ $# -ge 2 ]] || usage
env_name="$1"; shift
case "$env_name" in staging|prod) ;; *) usage ;; esac
if [[ "$1" == apply && "${GITHUB_ACTIONS:-}" != true ]]; then
  echo "terraform apply runs only from GitHub Actions (infra/CLAUDE.md)" >&2
  exit 1
fi

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/paisaroll-tf"
mkdir -p "$CACHE/plugins"

opts=(-e HOME=/tmp -e TF_PLUGIN_CACHE_DIR=/cache/plugins -e TF_IN_AUTOMATION=1 -e TF_INPUT=0)
while IFS= read -r name; do
  # Empty means "not set", so optional variables keep their null default.
  if [[ -n "${!name}" ]]; then opts+=(-e "$name"); fi
done < <(compgen -e | grep -E '^TF_VAR_[A-Za-z0-9_]+$' || true)

if [[ -n "${GOOGLE_APPLICATION_CREDENTIALS:-}" ]]; then
  case "$GOOGLE_APPLICATION_CREDENTIALS" in
    "$REPO"/*) opts+=(-e "GOOGLE_APPLICATION_CREDENTIALS=/w/${GOOGLE_APPLICATION_CREDENTIALS#"$REPO"/}") ;;
    *) echo "GOOGLE_APPLICATION_CREDENTIALS must be a file inside $REPO" >&2; exit 2 ;;
  esac
fi

exec docker run --rm --user "$(id -u):$(id -g)" "${opts[@]}" \
  -v "$REPO:/w" -v "$CACHE:/cache" -w "/w/infra/terraform/envs/$env_name" \
  "$TERRAFORM_IMAGE" "$@"
