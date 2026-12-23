---
name: compose-sourced-experience
description: Build a sourced page, interactive lesson or cited text answer with the Composable Knowledge MCP tools. Use it when a reader wants to understand a documented event, a voyage or a method, follow how records connect, or get a page they can keep and share.
---

# Compose a sourced experience

You choose the angle and write the text. The service supplies checked records, tells you what to repair and renders the result. A finished experience answers the reader’s question in plain words and lets them open the record behind every answer.

## Workflow

1. **Prepare.** Call `prepare_creation` with the reader’s question in their own words. Add `audience`, `language` and `output_preference` when you know them. Set `mcp_apps` only from capabilities the host has shown.
2. **Check the status.** Continue when it is `ready`. For any other status, tell the reader what the checked topics cover. Then answer from sources you verify yourself, or ask one question if the scope is ambiguous.
3. **Read the evidence.** Fetch `topic.uri` with `get_resource`. For an interactive result, also fetch `design_guide_uri`, and `creation_example_uri` when present. The pack is the limit of what the draft can claim.
4. **Write.** Start from the returned draft. Keep its IDs and pinned versions, and change the words and the selection to suit this reader.
5. **Validate.** Call `validate_creation` with the draft and target. Repair every blocking issue, then read each claim beside the sentence that cites it. The service checks that a citation exists. Only you can check that it supports the sentence.
6. **Deliver.** For text, use the returned `fallback`. For an app or an export, call `render_creation` with the same draft and target.

## Choose the form

| The reader wants | Use |
| --- | --- |
| A fact or a short explanation | Text |
| To follow an event or a voyage | Scenes on dated checkpoints |
| To see where things happened | A map, with the [interactive map guide](references/maps.md) |
| To learn a method by trying it | A pack with a lab, keeping all of its scenes in order |
| A page to keep or share | `site_export` |

Search the catalogue with `access_status: available` before relying on any other tool, and read its accepted input and reuse conditions. Entries marked `example` cannot be called.

## Write scenes that teach

- Give each scene one question the reader would ask, and answer it in the first sentence.
- Bind the scene to one event, and cite at least one claim attached to that event.
- Order scenes so that each one uses what the last one explained. For mixed audiences, begin with the idea and let later scenes add detail.
- Attach an image only when it helps answer the question. Use `event_evidence` when the pack links the image to that event, and `archival_context` for any other record.
- Keep recorded dates, uncertainty and credits as they are. Say “about” when the record does.

## Ask the reader something

Add a `check` to a scene when the reader wants to learn, not only to look something up. One good question for each main idea is enough.

- Use a `guess` when a cited claim records a measurement that most people would misjudge. One or two in a page is enough, because each one stops playback.
- Ask what the idea implies. Avoid asking the reader to repeat a sentence.
- Build each wrong option from a real misunderstanding, and use its `feedback` to say why it is tempting and what is true instead.
- Put unfamiliar words in `terms`, with a meaning a newcomer can follow.
- Cite only claims that the scene's answer cites.

## Use motion to explain

Animate a change the reader should notice, such as movement between stops or a distribution filling up. Mark positions between documented points as interpolated. Every animation needs a way to pause, a way to jump straight to a point, and a still version for readers who prefer reduced motion.

## Repair blocking issues

Each issue carries a `path` and a `repair`. These come up most often:

| Code | What to do |
| --- | --- |
| `SCOPE_OUTSIDE_PACK` | Use a date range inside the pack’s scope. |
| `DATE_SCOPE_MISMATCH` | Remove the record, or widen the draft’s scope within the pack. |
| `UNPINNED_RESOURCE` | Restore the exact resource URI and version from the plan. |
| `UNRESOLVED_SCENE_EVENT` | Add the event to the selection, or bind the scene to a selected one. |
| `DUPLICATE_SCENE_EVENT` | Merge the scenes, or move one to another event. |
| `SCENE_ANSWER_EVENT_MISMATCH` | Cite a claim that belongs to the scene’s event. |
| `UNRESOLVED_SCENE_CLAIM` | Use a claim ID from the pack. Never invent one. |
| `MISSING_CHECK_FEEDBACK` | Explain every option, including the wrong ones. |
| `CHECK_NOT_SUPPORTED_BY_ANSWER` | Cite claims from the scene's answer, or extend the answer first. |
| `GUESS_WITHOUT_MEASUREMENT` | Choose a claim with a `measurement`, or ask a `check` question. |
| `GUESS_GIVES_AWAY_RESULT` | Reword the prompt, title or question without the number. |
| `TERM_NOT_IN_ANSWER` | Copy the term exactly as the answer writes it. |
| `SCENE_MEDIA_EVENT_MISMATCH` | Change the role to `archival_context`, or choose a linked image. |
| `STALE_REVISION` | Rebuild the revision from the latest draft and digest. |

If a repair would mean dropping the main point, say what the evidence lacks instead of citing something close to it.

## Revise

For a follow-up within the same scope, send the previous draft, target and digest as `base`. Change the wording, audience or first scene, and leave the evidence in place. Keep the new draft and digest for the next turn. A question outside the scope needs a new `prepare_creation` call.

## Before you deliver

- The first scene answers the question that was asked.
- Each sentence is supported by the claims it cites.
- The text still makes sense without the interactive parts.
- You have told the reader what the sources leave out, when it affects the answer.
