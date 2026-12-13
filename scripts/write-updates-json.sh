#!/usr/bin/env bash
# Writes updates.json (Thunderbird/Betterbird add-on update manifest) for the given version.
# Usage: scripts/write-updates-json.sh <version> [repository]
set -euo pipefail
version="$1"
repo="${2:-hndrk-fegko/ThreadVis}"
id='{A23E4120-431F-4753-AE53-5D028C42CFDC}'
min=$(sed -n 's/.*"strict_min_version": *"\([^"]*\)".*/\1/p' src/manifest.json | head -1)
cat > updates.json <<JSON
{
  "addons": {
    "${id}": {
      "updates": [
        {
          "version": "${version}",
          "update_link": "https://github.com/${repo}/releases/download/v${version}/threadvis-${version}.xpi",
          "applications": {
            "gecko": {
              "strict_min_version": "${min}"
            }
          }
        }
      ]
    }
  }
}
JSON
