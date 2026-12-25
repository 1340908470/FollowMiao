"""Build the offline pages and optionally run the Node.js regressions."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT / "project"


def run(*args):
    result = subprocess.run(args, cwd=PROJECT)
    if result.returncode:
        raise SystemExit(result.returncode)


def build():
    (ROOT / "site").mkdir(exist_ok=True)
    run(sys.executable, "make-page.py", "../site/reach.html")
    run(sys.executable, "build-preview.py", "../checks/baseline")
    print("Built site/reach.html and site/lift.html", flush=True)


def test():
    node = shutil.which("node")
    if not node:
        raise SystemExit("Node.js is required for tests. Use 'python dev.py build' for HTML only.")
    tests = sorted((PROJECT / "Test").glob("*.cjs"))
    if not tests:
        raise SystemExit("Missing project/Test/*.cjs")
    for path in tests:
        print("\n---", path.name, "---", flush=True)
        run(node, "Test/" + path.name)
    print("\n--- test-replay.cjs ---", flush=True)
    run(node, "../checks/test-replay.cjs")
    # sweep.cjs prints measurements without assertions.
    print("\n--- sweep.cjs (diagnostics) ---", flush=True)
    run(node, "../checks/sweep.cjs")
    print(f"Passed {len(tests)} tests and replay. Drag sweep completed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", nargs="?", choices=("build", "test"), default="test")
    command = parser.parse_args().command
    build()
    if command == "test":
        test()
