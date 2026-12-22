# Composable Knowledge

Composable Knowledge is an open framework for helping assistants turn ordinary questions into useful, sourced experiences. The Rust MCP service supplies curated data, recipes and reusable components. The host assistant composes the experience. The service validates it and delivers sourced text, an interactive view or an exportable site.

**[Explore the Apollo 11 example](https://schiste.github.io/composable-knowledge/apollo-11/)** in your browser, or start at the [project page](https://schiste.github.io/composable-knowledge/).

The demo covers the January 1910 Paris flood, Apollo 11, Darwin’s Beagle voyage and a five-level lesson on bootstrapping in statistics. Agents can select a portable checkpoint journey or a linked record view, inspect claim-level evidence and add separately credited modern city references. New topic packs and prepared scenes load from data files. The catalogue includes Wikimedia projects, institutional providers and capability-indexed tool entries. Signed-in ChatGPT and Claude acceptance is pending.

```sh
cargo run --locked -- serve
cargo run --locked -- export paris1910 paris-flood.html
```

The MCP endpoint defaults to `http://127.0.0.1:8787/mcp`. Open the exported HTML in a browser to explore the fixed Paris fixture.

- [Demonstrate the Beagle voyage](docs/demo.md)
- [Run a comparative host pilot](docs/pilot.md)
- [Setup, MCP connection and export](docs/getting-started.md)
- [Teach bootstrapping, from newcomer to expert](docs/bootstrapping-lab.md)
- [Add a topic pack](examples/skills/author-topic-pack/SKILL.md)
- [Project page and Apollo 11 example](docs/project-page.md)
- [Toolforge deployment](docs/toolforge.md)
- [ChatGPT directory release preparation](docs/chatgpt-release.md)
- [Host acceptance](docs/host-acceptance.md)
- [Architecture decisions](docs/adr/README.md)
- [First-build design](docs/design/README.md)
- [Curated sources](docs/design/source-catalogue.md)
- [Catalogue discovery](docs/design/catalogue-discovery.md)
- [Contributing](CONTRIBUTING.md)
- [Agent guidance](AGENTS.md)

## Licence

Project software, schemas and executable examples are licensed under [MIT](LICENSE). Original project documentation, recipes, and authored example content are licensed under [Creative Commons Attribution 4.0 International](LICENSES/CC-BY-4.0.txt). See [licensing and attribution](LICENSING.md) for the scope of each licence and how third-party material is handled.

<!-- AETHYME:BEGIN skill-learning -->

## Skill learning and maintenance

Skills are editable procedures. After meaningful work, review confirmed fixes,
user corrections, pitfalls, and repeatable techniques for a reusable lesson.

- Read the relevant existing skill before changing it; prefer the skill used
  for the work. Correct inaccurate guidance and add missing durable steps.
- Keep skills focused on reusable procedures. Exclude session transcripts,
  secrets, one-off details, and unconfirmed guesses.
- Create a new skill only for a reusable class of work with no suitable home.
- Follow this repository's skill conventions in `.codex/skills/` and
  `.claude/skills/`; keep matching mirrors aligned where the repository
  requires it. Respect ownership and do not edit system or plugin caches.

<!-- AETHYME:END skill-learning -->
