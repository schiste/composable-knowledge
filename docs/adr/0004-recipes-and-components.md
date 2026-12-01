# ADR 0004 · Evidence-led recipes and registered components

**Status** · Proposed

## Context

The user should be able to describe what they want to understand without prescribing a layout or interactions. The same collection may support different outputs for different questions.

## Decision

Select a recipe from intent, eligible evidence and observed host capabilities. Honor explicit output preferences within the available evidence and capabilities. Require an interaction to show a relationship or support exploration. Load detailed guidance on demand. If the evidence supports dates and places but lacks adequate coordinates, use a timeline and a place list. Provide sourced text when that is the useful or feasible result.

Use a registry of versioned maps, timelines, media viewers, explanations and source inspectors. Each definition declares input schema, required fields, events, supported interactions, an accessible equivalent, rendering constraints and a known-good fixture. The package binds records and behavior through IDs.

For the Paris recipe, timeline selection filters map and media records, and place selection focuses the explanation. Components derive their results from shared state locally. Reset restores the overview. Each interaction has a visible result and a text path. Empty states describe which records match within the collection.

## Consequences

The assistant can adapt the explanation and omit components while keeping evidence links and supported behavior. Test first render, selection, reset, empty and unavailable states, keyboard navigation, focus and narrow viewports. Use a second topic to test whether the pattern transfers.
