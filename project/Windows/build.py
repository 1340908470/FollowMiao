"""Build the native x64 edition. Downloads are versioned, hash checked and cached."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import urllib.request
import zipfile
from cursors import animation

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
ROOT = PROJECT.parent
QJS = "0.19.0"
WV = "1.0.3856.49"
QARCH = f"quickjs-v{QJS}.tar.gz"
WARCH = f"webview2-{WV}.zip"


def dependency(folder, name, url, digest):
    dest = folder / name
    if not dest.is_file():
        print(f"Downloading {name}", flush=True)
        data = urllib.request.urlopen(url, timeout=90).read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise SystemExit(f"Unexpected digest from {url}")
        dest.write_bytes(data)
    if hashlib.sha256(dest.read_bytes()).hexdigest() != digest:
        raise SystemExit(f"Checksum mismatch in {dest}")
    return dest


def extract(folder):
    q = dependency(folder, QARCH, f"https://codeload.github.com/quickjs-ng/quickjs/tar.gz/refs/tags/v{QJS}",
                   "99e20b45dc75293abad3a795957de1a5302e16bdbc707c93550aaf20c9891baf")
    w = dependency(folder, WARCH,
                   f"https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{WV}/microsoft.web.webview2.{WV}.nupkg",
                   "bc0f76eb911b569838dc4aa8f8d325269b966bedb592863d26211aef3a099f1a")
    js = folder / f"quickjs-{QJS}"
    sdk = folder / "webview"
    js.mkdir(exist_ok=True)
    sdk.mkdir(exist_ok=True)
    with tarfile.open(q) as tar:
        for member in tar:
            path = Path(member.name)
            if member.isfile() and path.parent == Path(js.name) and (path.suffix in {".c", ".h"} or path.name == "LICENSE"):
                write_if_changed(js / path.name, tar.extractfile(member).read())
    with zipfile.ZipFile(w) as package:
        for name in ["build/native/include/WebView2.h", "build/native/include/WebView2EnvironmentOptions.h",
                     "build/native/x64/WebView2LoaderStatic.lib", "LICENSE.txt", "NOTICE.txt"]:
            path = sdk / name
            path.parent.mkdir(parents=True, exist_ok=True)
            write_if_changed(path, package.read(name))
    return js, sdk


def write_if_changed(path, data):
    if not path.is_file() or path.read_bytes() != data:
        path.write_bytes(data)


def cmake_tool():
    exe = shutil.which("cmake")
    if exe:
        return exe
    vs = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft Visual Studio"
    args = [vs / "Installer/vswhere.exe", "-latest", "-products", "*", "-requires",
            "Microsoft.VisualStudio.Component.VC.CMake.Project", "-property", "installationPath", "-utf8"]
    root = subprocess.check_output(args, encoding="utf-8").strip()
    exe = Path(root) / "Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe"
    if not exe.exists():
        raise SystemExit("Install Visual Studio Desktop development with C++ and the CMake tools.")
    return exe


def prepare(folder):
    src = PROJECT / "Source"
    version, build = (HERE / "VERSION").read_text(encoding="ascii").strip().rsplit(".", 1)
    if len(version.split(".")) != 3 or not all(part.isdecimal() for part in [*version.split("."), build]):
        raise ValueError("Expected major.minor.patch.build in Windows/VERSION")
    for name in ("working", "busy"):
        write_if_changed(folder / (name + ".ani"), animation(name == "working"))
    scripts = [src / "cat.js", src / "motion.js", HERE / "canvas.js"]
    desktop = "\n".join(p.read_text(encoding="utf-8") for p in scripts)
    page = (src / "page.html").read_text(encoding="utf-8")
    page = page.replace("/*CSS*/", (src / "style.css").read_text(encoding="utf-8"))
    ui = [HERE / "host.js", *scripts[:2], src / "page.js"]
    page = page.replace("/*CODE*/", "\n".join(p.read_text(encoding="utf-8") for p in ui))
    write_if_changed(folder / "desktop.js", desktop.encode("utf-8"))
    write_if_changed(folder / "play.html", page.encode("utf-8"))
    return version, build


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-dir", type=Path, default=PROJECT / "release/win-build")
    parser.add_argument("--output", type=Path, default=PROJECT / "release")
    parser.add_argument("--test", action="store_true", help="Run native renderer tests")
    args = parser.parse_args()
    folder = args.build_dir.resolve()
    folder.mkdir(exist_ok=True, parents=True)
    js, sdk = extract(folder)
    version, build = prepare(folder)
    cmake = cmake_tool()
    binary = folder / "native"
    subprocess.run([cmake, "-S", HERE, "-B", binary, "-A", "x64",
                    f"-DQUICKJS={js.as_posix()}", f"-DWEBVIEW={sdk.as_posix()}",
                    f"-DGENERATED={folder.as_posix()}", f"-DMIAO_VERSION={version}", f"-DBUILD_NO={build}"], check=True)
    subprocess.run([cmake, "--build", binary, "--config", "Release", "--parallel", "4"], check=True)
    if args.test:
        subprocess.run([binary / "Release/MiaoTests.exe"], check=True)
    out = args.output.resolve() / f"FollowMiao-{version}-windows-x64"
    out.mkdir(exist_ok=True, parents=True)
    # Ship only the executable, getting-started notes and applicable notices.
    sources = {
        "FollowMiao.exe": binary / "Release/FollowMiao.exe", "README.txt": HERE / "README.txt",
        "LICENSE": ROOT / "LICENSE", "QuickJS-LICENSE.txt": js / "LICENSE",
        "WebView2-LICENSE.txt": sdk / "LICENSE.txt", "WebView2-NOTICE.txt": sdk / "NOTICE.txt",
    }
    with zipfile.ZipFile(out.parent / (out.name + ".zip"),
                         "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
        for name, path in sources.items():
            shutil.copyfile(path, out / name)
            package.write(out / name, f"{out.name}/{name}")
    print(out.parent / (out.name + ".zip"))


if __name__ == "__main__":
    main()
