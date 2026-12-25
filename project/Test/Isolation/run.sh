#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch="$(mktemp -d "${TMPDIR:-/tmp}/MiaoIsolation.XXXXXXXX")"
export CLANG_MODULE_CACHE_PATH="${CLANG_MODULE_CACHE_PATH:-$scratch/Modules}"
swiftc -O Source/{Canvas,Companion,FrameTrace,DesktopProtocol,DesktopSession,DesktopClient}.swift Test/Isolation/main.swift -o "$scratch/Isolation"
"$scratch/Isolation" "${1:-release/跟屁喵.app/Contents/Helpers/FollowDesktop}" "${2:---deadline}"
