# ADR 0007 · Evaluate invocation, completion and learning value

**Status** · Proposed

## Context

The first release must show that an ordinary question leads to a useful experience with less user design work. Testing a prompted tool call or inspecting a screenshot covers only part of that outcome.

## Decision

Compare the same prompts in the same host with the framework enabled and disabled. Keep other conditions comparable and record differences in configuration. Measure eligible and inappropriate invocation, completion after invocation, and value of the delivered result separately. Use blinded review where feasible and compare against a condition that supplies the same curated sources without framework guidance or components.

Include direct, indirect and negative prompts, two topics, sparse evidence, and natural-language revisions for audience, language and focus. Hold out cases when tuning recipes and tool metadata. Measure design instructions and corrective turns, factual quality, traceability, learning value, performance and usage cost. Keep telemetry limited to relevant operational facts such as capability decisions, recipe, source versions, issues, stage and timings.

## Consequences

The core demo must work without component instructions, have no critical factual errors, link substantive claims to supporting evidence, and pass blocking deterministic fixtures. Evaluate whether interactions improve a defined learning task. Set numerical invocation and performance thresholds from the measured baseline and publish support claims only for tested host configurations.
