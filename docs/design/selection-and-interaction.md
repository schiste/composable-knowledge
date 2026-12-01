# Preparation and linked interaction

**Status** · Proposed v0.1 design

## Preparation decisions

The host supplies the user's goal and any known audience, language, explicit output preference and observed delivery capabilities. The service matches against the bounded catalogue and reports the scope assumption, selected recipe, eligible inputs and gaps. The host surfaces material assumptions, asks a question when the plan calls for clarification, and composes within the selected scope.

| Request or condition | Service plan | Host response |
| --- | --- | --- |
| “I want to know more about the Paris flood of the early twentieth century.” January 1910 is the clear match. | Ready. Use the January pack and recommend the historical-event recipe. Return the assumed scope. | State the January interpretation, give an overview and offer exploration if supported. |
| “In one sentence, what happened to the Seine in Paris in January 1910?” | Ready. Use the sourced-text recipe and return a small set of claim references. | Give the one-sentence answer with its citation. |
| “Show me the Paris flood of 1910.” The user supplied context that could refer to the January flood or a photograph dated in November. | Clarification needed when both interpretations remain plausible and change which records apply. Return candidate scopes and why they differ. | Ask one focused question about the intended event or photograph. |
| The topic is clear and the pack has useful dates and named places, with insufficient checked coordinates. | Ready. Use a timeline and linked place list. Return the missing-geometry gap. | Explain the collection and keep the documented place labels and sources accessible. |
| The topic is clear, and the host's UI capability is absent or unknown. | Ready. Return sourced text and readable event, place and media equivalents. | Present the text result. An explicit visual request can also use site export when that target is available. |
| The user asks for an experience outside the bounded collection. | Insufficient eligible evidence for this workflow. Return the unresolved scope or evidence gap. | Answer using the host's other resources if available and describe their sources accurately. |

A record's existence in discovery data does not make it an eligible recipe input. A clarification is appropriate when available context leaves materially different plausible answers. A clear match can proceed with an explicit assumption.

## Linked selection

The `historical-event-selection@0.1` profile defines a date range, an event ID and a place ID. The date range and event ID are mutually exclusive temporal selections. The place selection narrows the active temporal view and focuses explanation. A new date range or event clears place selection. Reset restores the overview and clears all three fields.

| Action | State update | User-visible result |
| --- | --- | --- |
| Set a date range | Set inclusive calendar dates, clear the event and place | Show events and media whose documented dates match, together with the places related to those records. Label the range in the overview and list. |
| Select an event | Set the event ID, clear the date range and place | Focus the selected event and show its related places and explicitly linked media. |
| Select a visible place from the map or place list | Set the place ID, retain the temporal selection | Focus the supporting account and records already in temporal scope. A place documented only by a media record focuses its caption and source. |
| Clear the place selection | Clear the place ID | Restore all records matching the active date range or event. |
| Inspect a source | Keep the current selection | Open the source details and give access to the original record. Return focus to the originating control when the inspector closes. |
| Reset | Clear date range, event ID and place ID | Restore the overview and all eligible records. |

Date matching uses the documented interval. A record with an approximate interval fully inside the chosen range can appear with an approximate-date label. A partial overlap appears as a possible match with the original interval shown. Unknown dates remain available in the overview with a date-unknown label if scope was established independently. They do not appear in a date-filtered result. An explicit event relation can support an event selection independently of the media record's exact date. Coinciding dates alone create no event relation.

Place candidates come from the matching events and depicted places in matching media. A checked point represents its recorded geographic role, such as a measurement site. Records without checked points remain in the place list. A map and its list share labels, selections, and source access. Every filter reports its state and result through readable text. Loading or unavailable media preserves the caption, attribution and catalogue link where available.

## Expected results

The IDs below are defined in the [worked exchange](paris-worked-exchange.md#2-retrieve-bounded-versioned-data). The examples specify content independently of presentation. A checked point enables a marker for that place, and approved image delivery enables an image preview.

| Scenario | Event IDs | Place IDs | Media IDs and explanation |
| --- | --- | --- | --- |
| Initial overview or reset | `navigation`, `station`, `peak` | `saint-lazare`, `austerlitz`, `grands-augustins` | `quai-photo`. Show the overview with all three dated claims. |
| Filter to 20 January | `navigation` | None | None. Show the navigation claim and explain that the collection has no point for this citywide record. |
| Filter to 28 January | `peak` | `austerlitz`, `grands-augustins` | `quai-photo`. The two places appear under the same date with their distinct record roles. |
| Select the peak event from the 28 January results | `peak` | `austerlitz` | None. The displayed reading describes a river gauge. |
| After filtering to 28 January, select `grands-augustins` | None | `grands-augustins` | `quai-photo`. Show the dated caption and BnF source as the focused account. |
| With `grands-augustins` selected, change the filter to 26 January | `station` | `saint-lazare` | None. The prior place selection clears and the station claim is available. |
| Filter to 27 January | None | None | None. Say “No records in this collection match 27 January.” |
| Photo preview unavailable in an eligible media test | Use the active selection | Use the active selection | Keep the photo record, credit and link. Show the preview failure as a media state. |

These cases also define expected data for keyboard and narrow-viewport tests. Keyboard users must be able to reach the same records, see the active selection, and reset it without a map gesture. Selection updates run locally, without another model call.
