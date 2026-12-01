# Curated sources and discovery tools

**Status** · Proposed v0.1 design

Composable Knowledge should start with a maintained catalogue that can serve more than one topic. The Paris pack is the first composed use of that catalogue. It selects a specific set of records for a learning goal and pins the versions it uses. A second pack should exercise the same catalogue and import contracts.

## What counts as a curated source

The catalogue records what each provider is useful for and which collections or endpoints the project has reviewed. Each admitted record carries checks appropriate to its intended use. A Wikidata ID can help resolve a subject, an archive chronology can support a dated claim, and a photograph can show a place. A single record may be eligible for several roles, with evidence and reuse conditions recorded for each applicable use.

Use three levels of records.

| Level | What it holds | Example |
| --- | --- | --- |
| Provider and collection | Steward, scope, supported roles, canonical access paths, acquisition method, known limitations, review owner and refresh policy | Wikidata for entity resolution. A selected BnF collection for catalogue metadata. |
| Source record | Stable upstream ID, canonical locator, publisher or creator, retrieval time, version or digest where available, review details and permitted uses | A specific Agence Rol catalogue record with a checked depicted date and place. |
| Resource or topic pack | Normalized data, source references, claims and exact record versions selected for a purpose | Dated events, gauge measurement, places and media references for the January 1910 flood. |

Keep provider review, record relevance, claim support and reuse eligibility independently inspectable. Store how each check was performed, by whom or by which process, and when. A provider can remain useful for discovery while particular records await assessment. Record whether each asset can be linked, embedded or copied. An export uses the permissions for the action it performs.

## Wikimedia project roster

Catalogue the public Wikimedia projects at the project-family level. Resolve individual wikis and language editions through Wikimedia's site matrix, then record the edition, canonical page and revision for each imported record. Track public community, technical and historical sites where they are relevant to a source. The project roster defines discovery scope. Admission into a pack still depends on the record and its intended use. [Wikimedia Foundation project list](https://wikimediafoundation.org/what-we-do/wikimedia-projects/) · [Meta-Wiki project inventory](https://meta.wikimedia.org/wiki/Complete_list_of_Wikimedia_projects) · [Wikimedia site matrix](https://meta.wikimedia.org/wiki/Special:SiteMatrix)

| Project | Proposed use | Admission considerations |
| --- | --- | --- |
| Wikipedia | Topic orientation, multilingual context and reference discovery | Check the language edition and revision. Follow cited works for claims that need stronger evidence. |
| Wikidata | Entity IDs, multilingual labels and discovery of references | Import a bounded list of entity IDs with revisions where available. Follow the underlying reference when a substantive claim needs support. [Wikidata data access](https://www.wikidata.org/wiki/Wikidata:Data_access) |
| Wikimedia Commons | Discover candidate images and capture file metadata | Fetch metadata for selected files. Check original record, depicted subject, date, place, creator and reuse terms before using an asset in a pack. [Commons machine-readable data](https://commons.wikimedia.org/wiki/Commons:Machine-readable_data) |
| Wikisource | Primary texts and editions | Record the original work, edition and passage. Check transcription status and reuse terms for the text and any scan. |
| Wiktionary | Definitions, etymologies, pronunciations and usage examples | Resolve the language and sense precisely. Track linked recordings separately for attribution and reuse. |
| Wikiquote | Quotation discovery | Verify wording and attribution against the cited work before reuse. |
| Wikibooks, including Wikijunior | Textbooks, worked examples and age-appropriate material | Review the chapter, its sources and its suitability for the target audience. |
| Wikiversity | Lessons, exercises and learning activities | Check the material's evidence and teaching suitability before adaptation. |
| Wikivoyage | Place context, itineraries and travel-related discovery | Check freshness and follow authoritative sources for time-sensitive practical details. |
| Wikispecies | Taxonomic names and references | Verify the classification and its date against a relevant taxonomic authority. |
| Wikinews | Archived reporting and contemporaneous accounts | All editions are read-only. Treat them as historical records and cite the publication date and edition. [Wikimedia Foundation Board announcement](https://meta.wikimedia.org/wiki/Wikimedia_Foundation_Board_noticeboard/Archives/2026) |
| Wikifunctions | Discover reusable transformations and calculations | Review function semantics, pin its version and check known inputs and outputs before using it. Execution belongs in an explicitly supported tool path. |
| Abstract Wikipedia | Discover multilingual descriptions and their underlying references | Track language, provenance and project status. Review the rendered content for the intended use. [Abstract Wikipedia project](https://meta.wikimedia.org/wiki/Abstract_Wikipedia) |
| Wikimedia Incubator | Discover material in emerging language editions | Record incubating status and the test wiki. Review the material before using it in a learning experience. |
| Meta-Wiki, Wikimedia Outreach, Wikimania and other public community wikis | Project history, community practices and movement documentation | Distinguish published decisions and records from proposals and discussions. |
| MediaWiki and Wikitech | Platform documentation, APIs and technical reference | Match the documentation to the deployment or software version relevant to the task. |

Prioritize Wikimedia imports by the needs of the first two packs. Track additional public sites and renamed, closed or archived editions through the inventory and site matrix. Reconcile catalogue entries as Wikimedia's projects evolve.

## Institutional and public data sources

| Source | First role | How to start |
| --- | --- | --- |
| Institutional collections | Primary or authoritative evidence within a defined scope | Begin with selected records from Archives de Paris, DRIEAT and BnF/Gallica. Use manual imports and stable identifiers. Gallica is a candidate for a repeatable archive adapter. [Paris source examples](paris-worked-exchange.md#2-retrieve-bounded-versioned-data) · [BnF Gallica API wrappers](https://api.bnf.fr/fr/wrapper-python-pour-les-api-gallica) |
| Official dataset publishers | Measurements, series and spatial layers | Use a selected publisher and dataset with documented variables, units, geographic and time coverage, version and terms. Treat a catalogue such as data.gouv.fr as discovery and record the actual dataset publisher. [Data.gouv.fr catalogue API](https://www.data.gouv.fr/dataservices/api-catalogue-des-donnees-ouvertes-data-gouv-fr) |

Add reviewed reference texts or open educational resources when a recipe needs explanatory context and the material has suitable provenance and reuse terms.

## Discovery and other tools

Let the assistant use tools it already has, such as web search or another connected MCP server, when the catalogue has a gap. These tools can bring back candidate URLs, identifiers and records. An optional service-side discovery adapter can do the same when repeatable access matters. Both routes use the same checks before a candidate becomes a curated resource or feeds a component.

A search hit can point to evidence. Carry the original publisher and canonical record into the import, along with the tool and time of discovery where useful. A candidate can be cited separately by the host if the host inspected it and can substantiate its use. Within the framework's validated path, selected claims, data and assets resolve through admitted records. If a candidate cannot be assessed in time, `prepare_creation` reports the gap and proposes an experience supported by the available catalogue.

Begin with manual imports and bounded direct API access for recurring work. Expose sources and tools for task and capability lookup through [catalogue discovery](catalogue-discovery.md). An upstream MCP adapter can become useful if it offers access we otherwise lack. In that case, approve the connector for a specific data role, define which request fields it receives, and apply the same record checks to its output. Composable Knowledge continues to expose its own creation interface.

## Maintenance and first build

1. **Onboard providers.** Record scope, a named maintainer, access method, terms and rate limits where applicable, fields to validate, and when to revisit the entry. Put the initial registry and reviewed records under version control.
2. **Import and review.** Preserve canonical IDs, source versions or digests and evidence locators. Normalize fields without inventing precision. Track unresolved dates, rights and conflicting records. Review the intended use before admitting a record into a pack.
3. **Publish versioned packs.** Pin the exact admitted records. Provider refresh creates proposed changes. Review changes to claims, date, location and rights before a new pack version is published. An upstream change leaves earlier evidence references inspectable where retained and permitted.
4. **Handle failure or withdrawal.** Keep eligible checked material available during routine outages. Flag unavailable or superseded records and show when they were last checked. Suspend new use or delivery when a correction or rights withdrawal requires it. Record the reason and affected pack versions.
5. **Test transfer and maintenance.** Build Paris and one other pack against the same registry. Reuse an adapter or import path in both, preferably Wikidata entity lookup. Also exercise one independently published dataset or collection. Measure review time, refresh failures and changes that need manual attention before adding more providers.

The first implementation should ship the registry and an import/review path alongside Paris. Automate lookups where the same work recurs. Keep record admission and pack publication explicit so the catalogue can grow without making every assistant request depend on upstream service availability.
