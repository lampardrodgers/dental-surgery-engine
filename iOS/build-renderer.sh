#!/bin/sh
set -eu
cd "$SRCROOT"
# A GUI launch of Xcode doesn't inherit the user's login shell PATH.
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$PATH"
if ! command -v "${NODE_BINARY:-node}" >/dev/null || [ ! -d node_modules/vite ]; then
  echo "error: 在项目根目录运行 npm ci，并确保 Xcode 可找到 Node.js 22.12+ 或 24（也可设置 NODE_BINARY）。" >&2
  exit 1
fi
exec "${NODE_BINARY:-node}" iOS/build-renderer.mjs "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"
