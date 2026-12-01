# ADR 0005 · Deterministic validation and editorial review

**Status** · Proposed

## Context

The service can check references and declared data roles. Whether a historical passage supports newly written prose also requires an assessment of meaning.

## Decision

Validate structure, reference integrity, source locator presence, declared date scope, coordinate roles, reuse eligibility and target capability. Check interaction and export behavior with runtime fixtures. Return stable issue codes, severity, package paths, repairs and assessment coverage. Blocking issues stop the affected delivery path. Provide a sourced fallback when its own checks pass.

Rendering must revalidate the input or verify that the validated digest covers the exact package and target constraints. Record deterministic checks and separately attribute any human or automated source-support assessment. Require source-support review on the release evaluation set.

## Consequences

An unknown ID, an out-of-scope media date or an unresolved redistribution right can be handled mechanically when the relevant metadata is present. A valid locator alone leaves the claim's support unassessed. Test digest mismatch, stale revision, the November photo, gauge semantics and rights constraints.
