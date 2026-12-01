# Delivery and release checks

**Status** · Proposed v0.1 design

## Narrative and assessment

An authored block declares whether it presents factual content or guidance. Factual blocks list the claims they draw on. Deterministic validation checks the declared structure, the pinned references, typed facts used by components and target constraints. Prose review checks that each substantive assertion is supported by its references and that guidance does not quietly introduce new claims.

A structurally valid working draft may render with generated prose marked unreviewed. A block with a recorded source-support failure blocks delivery until it is repaired or removed. For the release evaluation set, review the actual delivered wording and treat missing review as an incomplete evaluation. Assessments record the method, assessed revision or block content, and evidence versions. Simplification or translation invalidates the assessment on changed blocks while preserving their lineage. A review of a catalogue claim alone does not assess an assistant's wording.

## Retained revisions

`get_resource` accepts either a catalogue reference or a retained package ID with an explicit revision. The latter is authorized for the principal accessing the package. Bind package ownership to a service-authenticated principal supplied through the integration's identity mechanism. Host-provided conversation labels and package IDs carry no authority. The integration spike can use fixed fixtures while the account binding is being verified. Retention and deletion periods remain pilot decisions.

The proposed render contract uses two input forms. Sending a draft creates a revision, with package ID and base revision required for an update. Sending a retained package ID and revision delivers that immutable revision.

| Situation | Outcome |
| --- | --- |
| Draft has blocking validation errors for the requested target | Return issues and any independently valid fallback. Keep the existing revision history. |
| Valid new draft or current-base update | Commit the immutable revision and record the requested delivery against it. Return package ID and revision. |
| Another update has advanced the base revision | Return `STALE_REVISION`. An authorized caller can read the current revision, reconcile the change and submit a new request. |
| Delivery fails after commit | Keep the valid revision and return its ID with a delivery status, repair or retry information, and any usable fallback. |
| Same authenticated principal retries the same request and key | Resolve the existing operation and revision. If delivery failed transiently, resume delivery against that revision under the same operation. Publish at most one successful result for that operation. |
| Same principal uses a key with different inputs | Return `IDEMPOTENCY_CONFLICT`. A changed request uses its own key. |
| An authorized caller requests a new delivery of an existing revision | Render or export that revision without creating another revision. Evaluate the target constraints for this delivery. |

Reserve the operation and commit the draft revision under one atomic condition. Resolve a retry against that operation before checking the base again, so a response lost after commit cannot create a second revision or falsely return a stale-base conflict. Include the requested target and pinned renderer and validation inputs in the validation result's identity. The durable revision records the exact package used. Delivery status records whether the output was produced.

## Site export

The first site export is a downloadable bundle with an entry page, the runtime and data needed to open it, asset attribution, and a dependency inventory. Build it from a validated revision. Include only the user-facing project content required to render the site. Keep private request context, operator metadata and service credentials out of the bundle. Deployment requires a separate action.

The initial bundle should render the overview, component interactions and readable references without network requests. External catalogue and source links are allowed as user-initiated navigation. Package cleared image files locally with their recorded credits. Reference-only and unresolved assets can appear as captioned links when the canonical record is available. If a basemap or preview cannot be bundled for this target, use an eligible local layer or the equivalent place list or media links and record the degradation.

An export test should load the bundle with the network disabled, exercise a date selection and reset, and inspect its source links and asset notices. The export should also report which visuals were replaced with equivalents.

## Pilot checks

Keep three events measurable for every trial. Record whether the host invoked the framework, whether the attempted workflow delivered the planned result or a documented fallback, and what the user understood. Store operational metadata needed to distinguish those stages without recording unnecessary conversation text.

Use the same ordinary Paris prompt with the framework enabled and disabled. Include a third condition with the same curated sources and no recipe or components. Record the date, host configuration, capability and any material differences. Use the same questions in each condition and blind reviewers to the condition where practical.

| Task | Expected evidence |
| --- | --- |
| Find what happened at Saint-Lazare and when. | The participant identifies the station flooding and its date and can open the chronology entry. |
| Explain what 8.62 m measures and where it was recorded. | The participant identifies a river-gauge reading at Pont d’Austerlitz and can find the supporting record. |
| Find a photograph from 28 January and explain how it relates to the gauge entry. | The participant identifies the depicted place and distinguishes sharing a date from documenting the reading. |
| Request a version suitable for a nine-year-old. | The new wording is appropriate and the gauge claim and source remain inspectable. |

Record correct answers, evidence found, corrective turns, user design instructions and time to the first useful answer. Review the actual text for source support. A demo-ready result requires no component instructions, no critical factual errors, claim traceability and passing blocking fixtures. For the pilot, look for a learning task that benefits from linked exploration under the same source conditions. Set numerical thresholds after the baseline.

For FR05, exercise all three paths across the first release evaluation. The initial Paris slice demonstrates new composition and a revision. A separate reuse case adapts an eligible explanation with its origin and permissions. A remix case combines multiple eligible resources with traceable lineage for each. The second topic independently tests whether the recipe transfers.
