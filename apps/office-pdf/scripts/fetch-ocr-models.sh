#!/usr/bin/env sh
# Download the PP-OCRv6 small OCR models (Apache-2.0, from zibo-chen/ocr-rs) into a directory,
# verifying each file. The Dockerfile runs this too; keep the commit and checksums in step.
#
# Usage: scripts/fetch-ocr-models.sh [target dir, default: apps/office-pdf/models]
set -eu

COMMIT=664a945953e46186b37203fa4902a20d60a32809
BASE="https://raw.githubusercontent.com/zibo-chen/ocr-rs/${COMMIT}/models"
DIR="${1:-$(cd "$(dirname "$0")/.." && pwd)/models}"

mkdir -p "$DIR"
cd "$DIR"

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

fetch() {
  name="$1"
  sum="$2"
  if [ -f "$name" ] && [ "$(sha256 "$name")" = "$sum" ]; then
    return
  fi
  curl -fsSL --retry 3 -o "$name.part" "$BASE/$name"
  actual="$(sha256 "$name.part")"
  if [ "$actual" != "$sum" ]; then
    rm -f "$name.part"
    echo "checksum mismatch for $name: $actual" >&2
    exit 1
  fi
  mv "$name.part" "$name"
}

fetch PP-OCRv6_small_det.mnn 2c6277abbbddb4c77a790f4650cdd7f8ab33512db38fac372ed5471538070619
fetch PP-OCRv6_small_rec.mnn ed59cc294fe2d564bd64f929b5356b70abd0977f99e7e60e3b08cfeef4ef72be
fetch ppocr_keys_v6_small.txt b5f2bfe2bdd9448429e3e82b51c789775d9b42f2403d082b00662eb77e401c5d

echo "OCR models in $DIR"
