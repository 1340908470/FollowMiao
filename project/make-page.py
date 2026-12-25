from pathlib import Path
import sys

base = Path(__file__).resolve().parent / "Source"


def source(name):
    return (base / name).read_text(encoding="utf-8")


scripts = "\n".join(source(name) for name in ("cat.js", "motion.js", "page.js"))
html = source("page.html").replace("/*CSS*/", source("style.css")).replace("/*CODE*/", scripts)
# Keep the packaged page identical across Windows and macOS, including LF.
Path(sys.argv[1]).write_bytes(html.encode("utf-8"))
