# Bootstrapping lab

The [bootstrapping pack](../data/packs/bootstrapping/v1.json) teaches one statistical method at five levels. A slider moves from “New to this” to “Expert”, and each level has a sourced answer, something to try and a question to check understanding.

| Level | What the reader does |
| --- | --- |
| New to this | Draws single resamples from eight counters and sees which ones repeat |
| Learner | Adds thousands of resamples and reads the standard error |
| Practitioner | Builds a percentile interval for real or invented data |
| Advanced | Compares percentile, basic, bootstrap-t and BCa intervals |
| Expert | Tests how often an interval contains a known true mean, including for a heavy tail |

## Build the page

```sh
cargo build --locked
python3 scripts/create_page.py --stdio target/debug/composable-knowledge \
  "Teach me bootstrapping in statistics, from newcomer to expert" bootstrapping.html
```

The script calls `prepare_creation`, `get_resource`, `validate_creation` and `render_creation` in that order. The result is one HTML file that works offline. In a standalone file, `#compare` or another scene ID opens that level.

## Data and calculations

The eight waiting times are invented and labelled that way on the page. The 66 light timings are Simon Newcomb’s, from the R package MASS. All resampling happens in the reader’s browser, so the figures change slightly on each run. [Tests](../web/lab.test.cjs) check the calculations against an exact standard error, published normal quantiles and the published 26 to 28.5 interval for Newcomb’s median.

The expert experiments use 400 resamples for each interval to stay responsive, and 100 intervals for each run. Coverage from one run can differ from the long-run rate by several percentage points.

A draft that leaves out one of the five scenes opens as linked records instead of the lab.
