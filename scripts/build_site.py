"""Build the GitHub Pages site from the landing page and a fresh Apollo 11 export."""

import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
SITE_URL = "https://schiste.github.io/composable-knowledge/"
PREVIEW = "data/assets/as11-44-6550.jpg"
PREVIEW_ALT = "Earth rising above the lunar horizon, photographed by the Apollo 11 crew"


class References(HTMLParser):
    """Collect the addresses a page links to or loads."""

    def __init__(self, text):
        super().__init__()
        self.values = []
        self.feed(text)

    def handle_starttag(self, tag, attributes):
        self.values += [value for name, value in attributes if name in ("href", "src") and value]


def share_tags(path):
    return "\n  ".join([
        f'<link rel="canonical" href="{SITE_URL}{path}">',
        f'<meta property="og:url" content="{SITE_URL}{path}">',
        f'<meta property="og:image" content="{SITE_URL}earthrise.jpg">',
        f'<meta property="og:image:alt" content="{PREVIEW_ALT}">',
        '<meta name="twitter:card" content="summary_large_image">',
    ])


def insert(text, marker, addition):
    if text.count(marker) != 1:
        raise SystemExit(f"Expected one {marker!r}, found {text.count(marker)}")
    return text.replace(marker, addition)


def build(binary, output):
    if output.exists() and any(output.iterdir()):
        raise SystemExit(f"{output} is not empty")
    apollo = output / "apollo-11" / "index.html"
    apollo.parent.mkdir(parents=True)
    subprocess.run([binary, "export", "apollo11", apollo], check=True)
    # The page head ends at the first style element. Later text may repeat any marker.
    head, body = apollo.read_text(encoding="utf-8").split("  <style>", 1)
    apollo.write_text(f"{head}  {share_tags('apollo-11/')}\n  <style>{body}", encoding="utf-8")

    landing = (ROOT / "site/index.html").read_text(encoding="utf-8")
    social = '<meta property="og:title" content="Composable Knowledge">\n  ' + share_tags("")
    (output / "index.html").write_text(insert(landing, "<!--__SITE_META__-->", social), encoding="utf-8")
    shutil.copyfile(ROOT / PREVIEW, output / "earthrise.jpg")
    # Serve the files as they are, without the Jekyll build.
    (output / ".nojekyll").touch()
    return apollo


def check(output, apollo):
    """Every local link on the landing page must reach a file, and every fragment a checkpoint."""
    data = apollo.read_text(encoding="utf-8").split('id="view-data">', 1)[1].split("</script>", 1)[0]
    checkpoints = {event["id"] for event in json.loads(data)["events"]}
    for value in References((output / "index.html").read_text(encoding="utf-8")).values:
        link = urlsplit(value)
        if link.scheme:
            continue
        target = output / link.path
        if target.is_dir():
            target /= "index.html"
        if not target.is_file():
            raise SystemExit(f"The landing page links to missing {value}")
        if link.fragment and link.fragment not in checkpoints:
            raise SystemExit(f"The landing page links to unknown checkpoint {value}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new or empty directory for the site")
    parser.add_argument("--binary", type=Path, default=ROOT / "target/release/composable-knowledge")
    arguments = parser.parse_args()
    check(arguments.output, build(arguments.binary.resolve(), arguments.output))
    print(f"Site built in {arguments.output}")


if __name__ == "__main__":
    main()
