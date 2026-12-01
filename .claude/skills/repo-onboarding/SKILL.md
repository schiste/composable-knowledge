---
name: repo-onboarding
description: Use when starting work in an unfamiliar repository, when the task asks for repo overview, setup, architecture, entrypoints, test commands, or where to begin. Skip for narrow file-scoped edits once the relevant paths are already known.
---

# Repo Onboarding: composable-knowledge

## When to Use

- Load this skill first when the repository is unfamiliar or the request is broad.
- Recommended when: first task in repo, repo overview, setup or run instructions, architecture or entrypoints, where should I start, broad debugging or feature-localization request.
- Skip when: known file-scoped edit, follow-up inside already identified area, task already localized to concrete files.
- Use `.codex/skills/aethyme/SKILL.md` or `.claude/skills/aethyme/SKILL.md` for Aethyme's short operating contract after orientation; load its `references/` files only when needed.

## Repo Identity

- Kind: `repository`
- Languages: `rust`
- Package manager: `cargo`
- Key manifests: `Cargo.toml, Procfile`

## Workspaces

- `.` (primary; cargo; manifest `Cargo.toml`; high confidence)

## Start Here

- `dev`: `cargo run`
- `fast_test`: `cargo test`
- `build`: `cargo build`

## Supporting Commands

- `cargo run` (dev; medium confidence from `Cargo.toml`)
- `exec env CK_BIND=0.0.0.0:${PORT:-8000} ./target/release/composable-knowledge serve` (dev; medium confidence from `Procfile:web`)
- `cargo test` (fast_test; high confidence from `Cargo.toml`)
  Workspace: `.`
- `cargo build` (build; high confidence from `Cargo.toml`)
  Workspace: `.`

## Entrypoints

- `app`: `src/main.rs` (conventional Rust binary entrypoint; high confidence)
- `cli`: `src/lib.rs` (library root for Rust crate; medium confidence)
- `test`: `tests` (conventional test root; medium confidence)

## Additional Entrypoints

- `Procfile:web` (process; role=app; Procfile process entrypoint; high confidence)
- `src/main.rs` (file; role=app; conventional Rust binary entrypoint; high confidence)
- `src/lib.rs` (file; role=cli; library root for Rust crate; medium confidence)
- `tests` (directory; role=test; conventional test root; medium confidence)

## Repo Map

- `.github` (automation; automation and CI configuration; high confidence)
- `docs` (docs; documentation area; high confidence)
- `scripts` (tooling; developer tooling or scripts; high confidence)
- `src` (source; conventional source directory; high confidence)
- `tests` (tests; conventional test directory; high confidence)

## Aethyme Recipes

- `aethyme explore --repo "$PWD" --request "<task>" --format answer-json`
  Purpose: Broad repository orientation for a user request
- `aethyme repo inspect "$PWD" --mode brief --json-output`
  Purpose: Quick deterministic repo summary
- `aethyme graph callers "$PWD" "<symbol-or-file>" --json-output`
  Purpose: Trace likely impact before editing

## Generated and Dangerous Paths

- Generated/vendor `.aethyme/generated`: tracked generated or vendored surface; verify ownership before editing
- Sensitive `.aethyme/gates.toml`: repository validation policy; changes affect every broker submission
- Sensitive `.github/workflows`: repository automation; changes can affect publication or shared CI

## Freshness

- Source digest: `02e607e916d043bef841c8aece08882468999ec1bf77924b2ac175a3109c623e`
- Tracked source files: `62`
- Overrides applied: `False`
- Sections generated: `repo, workspaces, primary_workspace, commands, areas, entrypoints, caution_zones, generated_paths, dangerous_paths, navigation_recipes, summon, freshness`
