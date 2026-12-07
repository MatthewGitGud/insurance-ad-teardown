"""Write the shared top bar, stage header and prev/next links into every Engine v0 page.

Each page in engine/ has marker comments:
    <!-- topbar --> ... <!-- /topbar -->        the stage nav (every page)
    <!-- stagehead --> ... <!-- /stagehead -->  back link and stage label (stage pages)
    <!-- pager --> ... <!-- /pager -->          previous / next stage (stage pages)
Everything between a pair of markers is replaced. Edit STAGES below, then run:
    python tools/engine_nav.py
"""
from pathlib import Path
import re

ENGINE = Path(__file__).resolve().parent.parent / "engine"

# (number, name, page, status) in roadmap order. status: "built" or "explained".
STAGES = [
    (0, "Measure", "measure.html", "explained"),
    (1, "Ideas", "ideas.html", "built"),
    (2, "Make", "make.html", "explained"),
    (3, "Compliance", "compliance.html", "built"),
    (4, "Launch", "launch.html", "built"),
    (5, "Judge", "judge.html", "built"),
    (6, "Scale or kill", "scale.html", "built"),
    (7, "Learn", "learn.html", "built"),
]
STATUS = {"built": "Built", "explained": "Explained"}
EXAMPLE = "example.html"  # one idea followed through every stage
I = "  "  # indent unit used in the pages


def topbar(page):
    home = ' aria-current="page"' if page == "index.html" else ""
    links = []
    for n, name, href, status in STAGES:
        cur = ' aria-current="page"' if href == page else ""
        cls = ' class="explained"' if status == "explained" else ""
        links.append(f'{I*4}<a href="{href}"{cls}{cur}><span class="sn" aria-hidden="true">{n}</span>'
                     f'<span class="visually-hidden">Stage {n}: </span>{name}</a>')
    # the walkthrough isn't a stage, so it sits after them, set apart by a rule
    cur = ' aria-current="page"' if page == EXAMPLE else ""
    links.append(f'{I*4}<a href="{EXAMPLE}" class="ex-link"{cur}>One example</a>')
    return "\n".join([
        f'{I}<header class="topbar">',
        f'{I*2}<div class="wrap topbar-inner">',
        f'{I*3}<a class="brandmark" href="./"{home}>Engine v0</a>',
        f'{I*3}<nav class="stage-nav" aria-label="Engine pages">',
        *links,
        f'{I*3}</nav>',
        f'{I*3}<a class="out-link" href="../">Ad Teardown &rarr;</a>',
        f'{I*2}</div>',
        f'{I}</header>',
    ])


def stagehead(i):
    n, name, _, status = STAGES[i]
    cls = " explained" if status == "explained" else ""
    return "\n".join([
        f'{I*3}<p class="crumbs"><a href="./">&larr; All stages</a></p>',
        f'{I*3}<p class="stage-tag{cls}"><span class="sn" aria-hidden="true">{n}</span>'
        f'Stage {n} &middot; {name} <span class="st">{STATUS[status]}</span></p>',
    ])


def pager(i):
    def card(cls, label, j):
        n, name, href, status = STAGES[j]
        sn_cls = "sn explained" if status == "explained" else "sn"
        return (f'{I*3}<a class="{cls}" href="{href}"><small>{label}</small>'
                f'<span class="p-name"><span class="{sn_cls}" aria-hidden="true">{n}</span>{name}</span></a>')
    prev = card("prev", "Previous stage", i - 1) if i > 0 else f'{I*3}<span></span>'
    # after the last stage the loop starts again at stage 1
    nxt = card("next", "Next stage", i + 1) if i + 1 < len(STAGES) else card("next", "Next round starts at", 1)
    return "\n".join([
        f'{I*2}<nav class="pager wrap" aria-label="Stages">',
        prev,
        f'{I*3}<a class="up" href="./">All stages</a>',
        nxt,
        f'{I*2}</nav>',
    ])


def fill(html, marker, block):
    pat = re.compile(rf"([ \t]*)<!-- {marker} -->.*?<!-- /{marker} -->", re.S)
    if not pat.search(html):
        return html, False
    return pat.sub(lambda m: f"{m.group(1)}<!-- {marker} -->\n{block}\n{m.group(1)}<!-- /{marker} -->", html, count=1), True


def main():
    pages = {href: i for i, (_, _, href, _) in enumerate(STAGES)}
    for path in sorted(ENGINE.glob("*.html")):
        html = path.read_text(encoding="utf-8")
        html, ok = fill(html, "topbar", topbar(path.name))
        done = ["topbar"] if ok else []
        if path.name in pages:
            for marker, block in (("stagehead", stagehead(pages[path.name])), ("pager", pager(pages[path.name]))):
                html, ok = fill(html, marker, block)
                if ok:
                    done.append(marker)
        path.write_text(html, encoding="utf-8", newline="\n")
        print(f"{path.name}: {', '.join(done) or 'no markers'}")


if __name__ == "__main__":
    main()
