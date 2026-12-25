from pathlib import Path
import sys

project = Path(__file__).resolve().parent
source = project / "Source"


def renderer(folder):
    return "\n".join((folder / name).read_text(encoding="utf-8") for name in ("cat.js", "motion.js"))


props = (source / "page.js").read_text(encoding="utf-8")
ball = props[props.index("function drawYarnBall("):props.index("function stage(")]
page = (project / "replay.html").read_text(encoding="utf-8")
page = page.replace("/*SOURCE*/", renderer(source) + "\n" + ball)
# The frozen comparison is included only in the frame viewer. The actual
# cursor always uses the current renderer and controller.
base = "null"
if len(sys.argv) > 1:
    base = "(()=>{\n" + renderer(Path(sys.argv[1])) + "\nreturn {cat,Follower};})()"
page = page.replace("/*BASELINE*/null", base)
site = project.parent / "site"
site.mkdir(exist_ok=True)
(site / "lift.html").write_bytes(page.encode("utf-8"))
