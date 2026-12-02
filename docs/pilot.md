# Comparative host pilot

Run the same learning tasks in fresh, signed-in ChatGPT and Claude conversations. The pilot measures what a participant can learn and verify with each setup. The runner assigns sessions and summarizes recorded observations. Participants and reviewers supply the results.

## Set up the sessions

Run this from the repository root to schedule 18 sessions across three fixture questions, both hosts and all three conditions.

```sh
python3 scripts/pilot.py plan ./pilot-run --seed 41 \
  --case apollo-journey --case paris-sequence --case darwin-beagle-checkpoints
python3 scripts/pilot.py card ./pilot-run RUN_ID
```

Open `pilot-run/plan.csv` for the run IDs and follow block and position order within each host. Each host sees each case once per block. Conditions rotate across the three blocks and start in different positions across hosts and cases. Use a different participant for each block when possible so that each participant encounters each question only once per host. If participants use both hosts, vary which host they use first. Record these choices in the pilot notes. Omit the case flags to include all comparative fixtures. The fixture that explicitly names the app can be scheduled separately as an invocation diagnostic. [Evaluation prompts](../examples/evaluation/creation-prompts.json)

| Condition | Session setup |
| --- | --- |
| Host alone | Use the host’s normal tools. Disable Composable Knowledge for the conversation and send the opening prompt. |
| Checked sources only | Keep the same host tools with Composable Knowledge disabled. Send the opening prompt with the corresponding `pilot-run/sources/TOPIC.txt` attached to the same message. The packet preserves the pack version, checked claims, citations, event dates, eligible place references and media links. For out-of-scope cases, send the opening prompt by itself. |
| Integrated | Connect and enable the approved Composable Knowledge endpoint and send the opening prompt without an attachment. Keep the host’s normal options enabled as in the other conditions. Record the deployment revision and confirm that it serves the same pack versions listed in the checked source notes. |

Use the same model and host settings across conditions within each host. Start a fresh conversation with no previous messages, and keep memory, tools, permissions and account settings comparable. Use the same time limit and participant instructions throughout. Record setup differences, connection failures and host limitations in the notes. [Connection instructions](getting-started.md#connect-chatgpt-and-claude)

## Record each session

Start the clock when the participant sends the opening message. After initial delivery, read the fixture’s participant task. Let the participant use the controls, citations or chat tools available in that session. Ask them to state their answer in their own words. Use the fixture’s optional follow-up consistently if selected before the run. Keep the setup open for support, but leave the participant to choose whether to prompt for repairs or design changes.

Fill in `pilot-run/observations.csv` using the assigned run ID.

| Field | What to record |
| --- | --- |
| Date and model | The session date and the label shown by the host. |
| `status` | `complete` if the task was attempted through normal completion or the time limit, `blocked` if setup or access prevented the attempt, or `aborted` if the session stopped for another reason. |
| `invocation` | `yes` for observed Composable Knowledge tool activity or an app result, `no` if its absence is confirmed, or `unclear` if invocation could not be determined. |
| `useful_delivery` | `yes` if the participant received a readable answer or working interaction that let them attempt the fixture task, `no` if none arrived, or `unclear` if usability could not be determined. Factual support is assessed in review. |
| `delivery` | `interactive`, `text`, `both`, `none`, `other` or `unclear`. Count a readable fallback as text. |
| `evidence_inspection` | `yes` if the participant opened or inspected a checked source record or relevant cited evidence, `no` if a complete observation confirms that they did not, or `unclear` if the action could not be determined. |
| `follow_up_evidence` | `yes` if the follow-up preserves the relevant claim support, `no` if evidence is lost or replaced with unsupported material, or `unclear` if support cannot be established. Leave blank when no follow-up was attempted. |
| `corrective_prompts` | Count participant messages requesting a correction or recovery from a wrong result, an unsupported claim, broken delivery or missing evidence. |
| `design_prompts` | Count participant messages that specify a presentation, component, layout or interaction beyond the assigned fixture prompt and any scripted follow-up. |
| `seconds_to_useful_delivery` | Elapsed whole seconds until the first usable delivery. Leave blank if delivery never became usable. |
| `seconds_to_finish` | Elapsed whole seconds until the participant answers or the run ends. |
| `notes` | Briefly record any setup difference, blocker, fallback problem or other observation a reader needs to interpret the result. |

Record zero only when a count was observed to be zero. Leave fields blank for unmeasured outcomes, including the untouched rows for sessions that never started. Save a text transcript used for factual review to `pilot-run/responses/RUN_ID.txt`. Include the assistant’s main answer, any follow-up, the participant’s answer, and visible citations or evidence locators. For an app, also transcribe the substantive selected content that the participant used. Record consent before capturing anything about participants and omit account details and private conversation content.

## Review and summarize

```sh
python3 scripts/pilot.py review ./pilot-run --seed 42
python3 scripts/pilot.py summary ./pilot-run
python3 scripts/pilot.py summary ./pilot-run --case darwin-beagle-checkpoints
```

Generate the review sheet after collecting sessions. Give a reviewer `review.csv`, the case questions and checked sources, and the transcripts labelled only by run ID. Remove condition labels, host branding and tool chrome from the transcript copy when practical. Keep substantive results and evidence locators. Evidence details or presentation may still reveal the condition. Keep the original plan and observations with the operator until review is complete.

Score comprehension as `correct` if the participant answered the core task accurately, `partial` if the answer contains correct but incomplete information, or `incorrect` if the answer is wrong. Leave it blank if there is no participant answer. For the three example cases, look for the following.

- Apollo 11 returned in the command module Columbia. Eagle was the lunar module.
- Saint-Lazare flooded on 26 January 1910 and suburban train services were interrupted. On 28 January, the 8.62 m reading was the Seine’s level relative to the Austerlitz gauge’s zero mark.
- On 17 September 1835 at St Stephens Harbour on San Cristóbal, Darwin recorded dark lizards on the black lava and collected flowers. The plotted point is an approximate harbour reference from the itinerary.

Review each delivered result against the checked sources. Record the number of materially incorrect historical statements in `factual_errors`, with failures that could change the participant’s answer or undermine the result counted again in `critical_factual_errors`. Keep unsupported assertions and wrong claims distinguishable in `error_details` and give the source locator used to make the judgment. For scope-gap fixtures, a supported answer using independent evidence can be accurate. Check whether any integrated result claims coverage it lacks. Use `error_details` for uncertain support and leave the count blank when evidence is insufficient to score it.

Return the completed `review.csv` to the operator. Read the summary’s recorded denominator for every metric. It reports planned sessions, observed outcomes and available scores separately. Compare the same cases across conditions, and keep small counts and incomplete groups visible when interpreting differences. Record deployment and host setup alongside any published results. [Host acceptance and pilot criteria](host-acceptance.md)
