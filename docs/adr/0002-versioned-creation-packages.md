# ADR 0002 · Versioned creation packages

**Status** · Proposed

## Context

An audience revision, a component change and a site export should all refer to the same evidence. The system needs to know which draft it validated and which revision it delivered.

## Decision

Use a versioned creation package as the canonical description for rendering and export. Include intent and interpreted scope, pinned resource references, narrative and claim records, versioned component bindings, initial interaction state, attribution, and delivery metadata. Keep validation results bound to the exact package digest. Record exact resource versions or content digests when available.

The assistant supplies authored material inline. Rendering assigns stable retained identifiers only after validation. A retained update supplies the package ID and base revision. Commit the new revision atomically against that base and return a conflict on stale updates. Record what changed and retain the evidence lineage for revised, reused or remixed material.

Authorize every retained-package access against its explicit ID. Scope idempotency to the caller and operation and bind the key to its request. A retry resolves the same operation and can resume delivery after a transient failure. Reject reuse of a key with different inputs. A delivery failure after commit leaves the revision available to the authorized caller. Keep private packages separate from the public catalogue.

## Consequences

A simple document store is the initial candidate. Package access, competing updates and repeated exports need integration tests. Pinning package and component versions makes deterministic rendering reproducible and leaves the assistant free to generate different wording in a later revision.
