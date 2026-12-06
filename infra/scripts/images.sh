# Pinned tool images, shared by check.sh, tf.sh and the GitHub workflows (ADR 0400, 0401).
# Each is pinned by tag and multi-arch digest, so local runs and CI use the same bytes.
# None is pulled from Docker Hub, whose anonymous pull limit stalled local runs on 2026-12-06:
# the vendor's own registry is used, else Google's Docker Hub mirror (same digest, checked).
# To bump one: docker buildx imagetools inspect <image>:<tag> --format '{{.Manifest.Digest}}'
# shellcheck shell=bash disable=SC2034
TERRAFORM_IMAGE="public.ecr.aws/hashicorp/terraform:1.17.3@sha256:6d6999dfef9c3b8c2e2b34bd13cd8c5f856b17565933d505c62add4893891a0f"
TFLINT_IMAGE="ghcr.io/terraform-linters/tflint:v0.66.0@sha256:65b9944a9274c4989492c1d79998c2801664bf8a55fddb4bd3a9e6d73a006ddc"
CHECKOV_IMAGE="ghcr.io/bridgecrewio/checkov:3.4.14@sha256:3f1d4443b31f76a125764803a786f1370a0fe84627d531e8890b7b5d35f73511"
ACTIONLINT_IMAGE="mirror.gcr.io/rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667"
OSV_SCANNER_IMAGE="ghcr.io/google/osv-scanner:v2.7.1@sha256:a70ffffc2bfd33482953e5d6b64c6fcdb30239717a07b0f0d3ab2859ce3e4cde"
GITLEAKS_IMAGE="ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f"
SEMGREP_IMAGE="mirror.gcr.io/semgrep/semgrep:1.188.0@sha256:6b9720fe4840fd9469f9189ce61a8cfa5ff6200c786e7ef5a822c3ec58f880c8"
TRIVY_IMAGE="ghcr.io/aquasecurity/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36"
