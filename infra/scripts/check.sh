#!/usr/bin/env bash
# Static checks for infra/terraform and .github/workflows, run from pinned Docker
# images so local runs and CI use identical tool versions (ADR 0400). Applies nothing.
#   infra/scripts/check.sh            # fmt, validate, test, tflint, checkov, actionlint
#   infra/scripts/check.sh fmt|validate|test|tflint|checkov|actionlint
set -euo pipefail

# shellcheck source=infra/scripts/images.sh
source "$(dirname "$0")/images.sh"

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

# Module tests (modules/*/tests/*.tftest.hcl): plans against a mock provider, no GCP.
check_test() {
  local d
  for d in $(cd "$REPO/$TF_DIR" && find . -name '*.tftest.hcl' -not -path '*/.terraform/*' -exec dirname {} \; | xargs -r -n1 dirname | sort -u); do
    echo "== terraform test: $d"
    run "$TERRAFORM_IMAGE" -chdir="$d" init -backend=false -input=false -no-color >/dev/null
    run "$TERRAFORM_IMAGE" -chdir="$d" test -no-color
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

check_actionlint() {
  echo "== actionlint (with shellcheck)"
  docker run --rm --user "$(id -u):$(id -g)" -v "$REPO:/repo" -w /repo "$ACTIONLINT_IMAGE" -no-color
  echo "actionlint: clean"
}

case "${1:-all}" in
  fmt) check_fmt ;;
  validate) check_validate ;;
  test) check_test ;;
  tflint) check_tflint ;;
  checkov) check_checkov ;;
  actionlint) check_actionlint ;;
  all) check_fmt; check_validate; check_test; check_tflint; check_checkov; check_actionlint ;;
  *) echo "usage: $0 [fmt|validate|test|tflint|checkov|actionlint|all]" >&2; exit 2 ;;
esac
