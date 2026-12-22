# Bootstrapping lab

The [bootstrapping pack](../data/packs/bootstrapping/v1.json) teaches one statistical method at five levels. A slider moves from “New to this” to “Expert”. Each level has a sourced answer, a guess, three guided steps and a question.

| Level | The reader guesses | Then |
| --- | --- | --- |
| New to this | How many of eight counters a resample misses | Draws resamples and opens the highest average |
| Learner | How far a resample's average usually lands from the sample's | Adds thousands of resamples and reads the standard error |
| Practitioner | How many of the eight waits fall inside a 95% interval for the average | Builds intervals for real, invented or their own data |
| Advanced | Where bootstrap-t ends when the percentile interval ends near 13 minutes | Compares four interval methods |
| Expert | How many of 100 intervals miss the true mean of a heavy-tailed population | Opens a miss to see the sample behind it |

Results that would give a guess away stay covered until the reader locks it in or skips it. Steps tick themselves off, and “Show me” performs one on the bench. The last level lists every guess beside its result and offers the questions that needed another try. Numbers that a reader pastes in stay on the page.

The questions and terms belong to the [scenes](../data/packs/bootstrapping/scenes-v1.json), so an assistant can adapt or translate them. The guesses and steps belong to the pack. Terms, questions, guesses, steps and the recap are drawn by [`web/learn.js`](../web/learn.js), which other layouts can reuse.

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
