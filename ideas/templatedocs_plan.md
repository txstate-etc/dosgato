# Template Documentation Endpoints — Design

Give an agent concise, accurate, instance-specific documentation of every template installed in a DosGato instance: what each template is for, the shape of its data, which children its areas accept, and the shared conventions (links, rich text, paths) that every template uses.

## Problem

- GraphQL exposes `Template { key, name, type, areas, dynamicAreas, templateProperties, displayCategory, ... }`. The `Template` type description admits it: "Most of that configuration lives in source code instead of the database and is not available in this API."
- Page/component/data `data` is `JsonData`. Its shape is defined implicitly by:
  - the svelte dialog in dosgato-admin (`UITemplate.dialog`), which is UI code an agent can't read, and
  - `APITemplate.validate`, which is imperative and only reports problems after the fact.
- Nothing says what a template is *for* (when to pick a two-column layout over a callout, what "featured" means in this design, etc.).
- Templates differ per installation (dosgato-txstate vs. others), so docs must be generated from the running registry, not written in dosgato-docs.

## Principles

- **Template authors write the docs, next to the template.** New optional members on `APITemplate`; the endpoints just render the registry.
- **`validate` stays authoritative.** The declared schema is advisory documentation. Agents still get `validate` feedback via `validateOnly` and must handle it.
- **Concise by default, detail on demand.** A small index of every template; full detail fetched one template at a time. Token budget matters more than completeness of the index.
- **Scoped listing.** Filter to what's usable where the agent is working (site, page template, area). An agent editing a page shouldn't wade through 200 templates it can't place.
- **Shared conventions documented once.** Link JSON, rich-text HTML, asset references, component paths: define them once in dosgato-templating as reusable schema definitions; templates reference them.

## Template metadata (dosgato-templating)

New optional members on `APITemplate` (all types unless noted):

```ts
interface APITemplateDocs {
  /** One sentence: what this template is for. Shown in the index. */
  summary?: string
  /** Longer guidance: when to use it vs. alternatives, design intent, gotchas. Markdown. */
  description?: string
  // `schema` itself comes from templateschema_plan.md (prerequisite), where it is enforced by the API.
  /** Per-area purpose, keyed like `areas` / `dynamicAreas`. Page and component templates only. */
  areaDescriptions?: Record<string, string>
  /** Small, realistic example(s) of `data`. Validated against `schema` in tests. */
  examples?: any[]
}
```

Shared definitions exported from dosgato-templating, `$ref`-able as `dosgato#/$defs/...`:

- `link` — the stringified `LinkDefinition` JSON (`AssetLink | AssetFolderLink | PageLink | WebLink | DataLink | DataFolderLink`), with how to obtain ids/paths for each.
- `richtext` — HTML string; allowed tags/attributes; how links embed (escaped link JSON in `href`).
- `assetRef`, `dataRef` as needed.
- `randomId` — identifier the server/admin generates; agent should omit on create (see open questions).

Schema authoring, enforcement, the shared `$defs`, and editor-facing hints like `dgRequired` are covered in [templateschema_plan.md](templateschema_plan.md). For docs, the schema's `description` keywords on properties carry per-field guidance, and `dgRequired` renders as `(required)`.

Schema authoring options (pick one as recommended, allow others):

1. **Hand-written JSON Schema object** (recommended to start). No build tooling; works in plain JS template packages.
2. TypeBox or similar, producing both a TS type and a JSON Schema from one declaration. Nice for new templates; a bigger change for existing ones.
3. Generate from the template's TS `DataType` at build time (ts-json-schema-generator). Zero duplication but loses descriptions unless JSDoc'd, and ties template packages to a build step.

## GraphQL additions

On `Template`:

- `summary: String`, `description: String`, `schema: JsonData`, `examples: [JsonData!]`
- `TemplateArea.description: String`

These let admin and the agent harness reuse the same metadata without going through REST.

## REST endpoints

Authenticated like GraphQL (same JWT). Markdown by default since agents read it directly; `?format=json` for programmatic use.

| Endpoint | Returns |
|----------|---------|
| `GET /docs/agent` | Entry point: what DosGato is, the data model in one screen (sites → pagetrees → pages → areas → components; data roots; assets), how editing works (fetch at latest schemaversion, pass `dataVersion` + `schemaversion`, component paths like `areas.main.1`, `validateOnly`), and links to the endpoints below. |
| `GET /docs/conventions` | Shared defs: link formats, rich text rules, paths, ids. |
| `GET /docs/templates` | Index: one line per template — key, name, type, category, `summary`. |
| `GET /docs/templates/:key` | Full doc: summary, description, schema (rendered as a compact field list in markdown, raw in JSON), areas with descriptions and allowed child template keys, examples. |

Filters on `/docs/templates`:

- `type=page|component|data`
- `siteId=` / `pagetreeId=` — only templates authorized for that site/pagetree (or universal).
- `pageId=` — only component templates placeable somewhere on that page (honors page template's `disallowComponents` and area rules).
- `parentTemplate=&area=` — only templates allowed in one area.
- `deleted` templates are always excluded.

Markdown rendering of a schema should be compact, e.g.:

```
- title (string, required) — Heading shown above the callout.   ← from dgRequired, not JSON Schema `required`
- style ("info" | "warning" | "success", default "info")
- link (dosgato link, optional) — See /docs/conventions#link.
- body (rich text)
```

## Versioning

Docs always describe the latest schemaversion. Agents must read data with `data(schemaversion: <latest>)` and write back with the same `schemaversion`; `/docs/agent` says so. Expose the current latest schemaversion in `/docs/agent`.

## Backfill

- dosgato-txstate: write `summary` for every template first (cheap, biggest win for template choice), then `schema` + `areaDescriptions` for the most-used components (rank by `templates { pages }` counts), then the long tail.
- Templates with no docs still appear in the index with name only, plus a note that the agent should inspect existing instances (`Template.pages`) to infer shape.

## Open questions

- **Creation behavior that lives only in the admin** (`randomId`, `<FieldIdentifier>`, dialog `defaultValue`s, `defaultContent`): move to the API so API-created components match admin-created ones, or document it per template? Leaning toward moving `randomId` and `defaultContent` to `APITemplate` and having `createPageComponent` apply them.
- Should the index be public (unauthenticated)? Template metadata isn't sensitive, but site filtering needs auth. Default: authenticated.
- Should `description`/`summary` be translatable or per-instance overridable (e.g., an admin edits guidance in the UI)? Probably not for v1.
- Do UI-only concepts matter to agents (`pageBarButtons`, `devicePreview`, data list columns)? Assume no.
