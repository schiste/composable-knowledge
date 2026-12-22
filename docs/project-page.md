# Project page

The [project page](https://schiste.github.io/composable-knowledge/) hosts the [Apollo 11 example](https://schiste.github.io/composable-knowledge/apollo-11/) and the [bootstrapping lab](https://schiste.github.io/composable-knowledge/bootstrapping/). GitHub Pages serves it from the root of the `gh-pages` branch, which holds built files only.

## Build and preview

```sh
cargo build --release --locked
python3 scripts/build_site.py ./target/site
python3 -m http.server --directory ./target/site 8000
```

The output directory must be new or empty. The build exports both pages from their reviewed packs, adds the sharing metadata for each public address and checks that each link on the landing page reaches a file, checkpoint or lab level. To add a page, extend `PAGES` in `scripts/build_site.py`. Edit the landing page in `site/index.html`.

## Link to a checkpoint

Add an event ID to the Apollo 11 address, for example [`#landing`](https://schiste.github.io/composable-knowledge/apollo-11/#landing). The page opens paused at that stop. Choosing a stop updates the address, so a reader can copy it. Exported files opened from disk behave the same way. Views embedded in an assistant leave the address alone.

## Publish

Replace the contents of the `gh-pages` branch with the build output, including `.nojekyll`, and push it. Publishing is a separate step from merging, so it needs its own approval from a maintainer.
