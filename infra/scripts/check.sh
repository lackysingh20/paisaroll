#!/usr/bin/env bash
# Static checks for infra/terraform, run from pinned Docker images so local
# runs and CI use identical tool versions (ADR 0400). Applies nothing.
#   infra/scripts/check.sh            # fmt, validate, tflint, checkov
#   infra/scripts/check.sh fmt|validate|tflint|checkov
set -euo pipefail

TERRAFORM_IMAGE="hashicorp/terraform:1.17.3"
TFLINT_IMAGE="ghcr.io/terraform-linters/tflint:v0.66.0"
CHECKOV_IMAGE="bridgecrew/checkov:3.4.14"

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
TF_DIR="infra/terraform"
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/paisaroll-tf"
mkdir -p "$CACHE/plugins" "$CACHE/tflint"

run() {
  local image="$1"; shift
  docker run --rm --user "$(id -u):$(id -g)" \
    -e HOME=/tmp -e TF_PLUGIN_CACHE_DIR=/cache/plugins -e TFLINT_PLUGIN_DIR=/cache/tflint \
    -e GITHUB_TOKEN="${GITHUB_TOKEN:-}" -e TF_IN_AUTOMATION=1 \
    -v "$REPO:/w" -v "$CACHE:/cache" -w "/w/$TF_DIR" "$image" "$@"
}

roots() { find "$REPO/$TF_DIR" -name versions.tf -not -path '*/.terraform/*' -exec dirname {} \; | sed "s#$REPO/$TF_DIR/##" | sort; }

check_fmt() {
  echo "== terraform fmt -check -recursive"
  run "$TERRAFORM_IMAGE" fmt -check -recursive -diff
  echo "fmt: clean"
}

check_validate() {
  for d in $(roots); do
    echo "== terraform init -backend=false && terraform validate: $d"
    run "$TERRAFORM_IMAGE" -chdir="$d" init -backend=false -input=false -no-color >/dev/null
    run "$TERRAFORM_IMAGE" -chdir="$d" validate -no-color
  done
}

check_tflint() {
  echo "== tflint --recursive"
  run "$TFLINT_IMAGE" --init --config "/w/$TF_DIR/.tflint.hcl" >/dev/null
  run "$TFLINT_IMAGE" --recursive --config "/w/$TF_DIR/.tflint.hcl" --format compact
  echo "tflint: clean"
}

check_checkov() {
  echo "== checkov -d $TF_DIR"
  docker run --rm -v "$REPO/$TF_DIR:/tf" "$CHECKOV_IMAGE" \
    -d /tf --framework terraform --quiet --compact --skip-path '\.terraform'
}

case "${1:-all}" in
  fmt) check_fmt ;;
  validate) check_validate ;;
  tflint) check_tflint ;;
  checkov) check_checkov ;;
  all) check_fmt; check_validate; check_tflint; check_checkov ;;
  *) echo "usage: $0 [fmt|validate|tflint|checkov|all]" >&2; exit 2 ;;
esac
