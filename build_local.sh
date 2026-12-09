#!/usr/bin/env bash
# Fast host pre-compile + 1-second nginx:alpine container build (bypasses VPN npm ci timeouts).
set -euo pipefail
cd "$(dirname "$0")"

TAG="${1:-xiz001/quant_ui:local}"
npm run build
docker build -f Dockerfile.local -t "$TAG" .
echo "Built $TAG cleanly."
