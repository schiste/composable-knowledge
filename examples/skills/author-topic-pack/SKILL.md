---
name: author-topic-pack
description: Add a checked topic to the Composable Knowledge repository. Use it when someone wants the service to answer questions about a subject it does not cover yet, or wants to correct or extend an existing pack.
---

# Author a topic pack

A pack holds the records that every page on a topic can cite. Work in the repository. The MCP tools cannot add topics.

1. **Set the scope.** Write down the question the pack should answer, its date range and what it leaves out. Five to twelve events are enough for a first version.
2. **Read the sources.** Prefer the original publication or the institution that holds the record. Note the exact version: a revision ID, a DOI or an edition. If you read only an abstract, record that as the review method.
3. **Write claims.** Give each claim one fact in your own words, with a locator that a reader can find. Set `review.status` to `reviewed` only after comparing the sentence with the source.
4. **Add events and places.** Every event needs a date and at least one claim. Use an interval when the source gives only a month or a year. Leave out coordinates that no source supports.
5. **Add scenes.** Write one question and answer for each event in `scenes-v1.json`. The first answer should work for someone new to the subject. Add a `check` whose wrong options come from real misunderstandings, and define unfamiliar words in `terms`. Add a `guess` where a claim records a surprising measurement.
6. **Make it findable.** Fill `discovery.json` with the words people use, and add exclusions for other meanings of the same word. Add a `topic_pack` entry to `data/catalogue.json`.
7. **Test it.** Add an evaluation prompt to `examples/evaluation/creation-prompts.json`, phrased as a person would ask it. Then run the checks in [CONTRIBUTING.md](../../../CONTRIBUTING.md).
8. **Look at the page.** Run `python3 scripts/create_page.py --stdio target/debug/composable-knowledge "QUESTION" page.html` and read the result as a newcomer would.

Copy the file layout from [`data/packs/darwin-beagle`](../../../data/packs/darwin-beagle) for a journey, or from [`data/packs/bootstrapping`](../../../data/packs/bootstrapping) for a method with a lab. Lab datasets need a source, or a note that begins with “Invented”. Each lab lesson has a guess the bench can settle and a few steps with goals it can detect. Simulate every guess before you write its explanation, and choose one where the result will surprise people. Published packs are pinned by readers, so put a changed claim in a new version.
