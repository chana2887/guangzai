"""Compatibility entry point for the V16 esbuild bundle."""
from pathlib import Path
import os
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
node = shutil.which("node") or shutil.which("node.exe")
if not node:
    runtime = Path.home() / ".cache" / "codex-runtimes" / "codex-primary-runtime" / "dependencies" / "node" / "bin" / "node.exe"
    if runtime.exists():
        node = str(runtime)
if not node:
    raise SystemExit("需要 Node.js 18+，请先安装 Node.js 并运行 npm ci。")
raise SystemExit(subprocess.call([node, str(ROOT / "build.mjs"), "--offline"], cwd=ROOT))
