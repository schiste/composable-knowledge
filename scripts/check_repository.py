"""Check project documentation links, JSON examples and licence annotations."""

import fnmatch
import json
from pathlib import Path
import re
import subprocess
import tomllib
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
LINK = re.compile(r"\]\(([^ )]+)\)")
HEADING = re.compile(r"^#{1,6} (.+)$", re.MULTILINE)


def project_files():
    inventory = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    return [ROOT / name for name in inventory.decode().split("\0") if name]


def heading_slug(heading):
    return re.sub(r"[^\w -]", "", heading.lower()).replace(" ", "-")


def check_links(path):
    for match in LINK.finditer(path.read_text()):
        href = urlsplit(match[1])
        if href.scheme or href.netloc:
            continue
        target = path.parent / unquote(href.path) if href.path else path
        if not target.exists():
            yield f"{path.relative_to(ROOT)} links to missing {match[1]}"
        elif href.fragment and target.suffix == ".md":
            anchors = {heading_slug(heading) for heading in HEADING.findall(target.read_text())}
            if unquote(href.fragment) not in anchors:
                yield f"{path.relative_to(ROOT)} links to missing section {match[1]}"


def main():
    annotations = tomllib.loads((ROOT / "REUSE.toml").read_text())["annotations"]
    problems = []
    for path in project_files():
        name = path.relative_to(ROOT).as_posix()
        if not name.startswith("LICENSES/") and not any(
            fnmatch.fnmatchcase(name, pattern)
            for annotation in annotations
            for pattern in annotation["path"]
        ):
            problems.append(f"{name} has no SPDX annotation")
        if name.startswith("examples/") and path.suffix == ".json":
            try:
                json.loads(path.read_text())
            except ValueError as error:
                problems.append(f"{name}: {error}")
        if path.suffix == ".md" and not name.startswith("."):
            problems.extend(check_links(path))
    if problems:
        raise SystemExit("\n".join(problems))
    print("Repository links, JSON examples and SPDX annotations verified.")


if __name__ == "__main__":
    main()
