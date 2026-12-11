# Template JSON Schema — Design

Templates declare a JSON Schema for their `data`. The API enforces it on every write, so template developers stop hand-checking types and shapes in `validate`. The same schema feeds the agent-facing template docs ([templatedocs_plan.md](templatedocs_plan.md)), which makes this a prerequisite for that work.

## Two kinds of invalid

| | Schema violation | Validation feedback |
|---|---|---|
| Meaning | Malformed data: the client (UI, agent, import) is misbehaving | Editor input that needs fixing |
| Source | JSON Schema, enforced by the API | `validate()` + schema hints (below) |
| Response | 400, reported to developers | `ValidatedResponse` messages at a field path, shown to the editor |
| Examples | wrong type, unknown enum value, malformed link JSON, object where a string belongs | required field empty, text too long, date in the past, name taken |

**Rule:** the enforced schema contains only constraints that a correctly working UI makes impossible to violate. Anything an editor can produce by typing or leaving a field blank is validation feedback.

Consequence: standard `required` can't express "the editor must fill this in." Missing/empty fields must pass the schema and be caught as feedback.

## Editor-facing hints in the schema

A custom keyword namespace for constraints that are *documented* in the schema but *reported* as validation feedback. They aren't schema violations.

```ts
schema: {
  type: 'object',
  properties: {
    title: { type: 'string', dgRequired: true, maxLength: 120 },
    style: { enum: ['info', 'warning', 'success'], default: 'info' },
    link: { $ref: 'dosgato#/$defs/link' },
    items: { type: 'array', items: { ... }, dgMinItems: 1 }
  }
}
```

- `dgRequired: true` — the editor must provide a non-empty value. Empty means missing, `null`, `''`/whitespace-only, or `[]`.
- Possibly later: `dgMinItems`, `dgMaxLength`, `dgPattern` with a message, for other editor-reachable constraints. Start with `dgRequired` only. Add more only when a real template needs them.
- Plain `maxLength`/`pattern` stay enforced (400). Use them only where the UI enforces them too (e.g. the input has a maxlength attribute). Otherwise use the `dg` variant.
- Registered with Ajv as annotation keywords (`ajv.addKeyword({ keyword: 'dgRequired', schemaType: 'boolean' })`), so Ajv strict mode accepts them and ignores them when enforcing.

**The API generates the feedback.** Before calling the template's `validate`, the API walks the schema's `dg*` hints and emits `ValidationFeedback` errors at the right path (e.g. `{ type: 'error', path: 'title', message: 'This field is required.' }`). Template developers delete their hand-written required checks. `validate` keeps only the business rules a schema can't express. Open question: allow a per-field message override (`dgRequired: 'Please enter a heading.'`)?

Agents read `dgRequired` as "required". The template docs render it as `(required)`.

## Enforcement

- **Where:** a schema check runs in `validateRecurse`/`validatePage` (src/page/page.validation.ts) and in data create/update (src/data/data.service.ts) before `tmpl.validate`. It runs against the post-migration data at the latest schemaversion.
- **What's stripped first:** `templateKey` and `areas` (structure is validated separately). The schema describes the template's own fields only. Unknown properties: allowed by default (`additionalProperties` is the author's choice), so adding a field to the UI before the schema doesn't break saves.
- **Only on the written subtree.** Legacy content elsewhere on a page may not match a newly added schema, so an unchanged component must never cause a 400.
  - Component mutations already do this. `updateComponent` validates only the target component, and `createComponent` runs `validateRecurse` on just the new subtree. The schema check rides along with the same scoping.
  - Whole-page writes (`createPage`, `updatePage` via `validatePageData`) validate every component. dosgato-admin doesn't use `updatePage`, so in practice this only matters for agents/MCP clients that send whole pages. For `updatePage`, enforce the schema only on components whose data differs from the previous version. `createPage` data is new, so validate all of it.
  - The agent harness's write tools use the component mutations, so this mostly concerns MCP.
- **Error format:** the 400 body lists Ajv errors with instance paths relative to the page (`areas.main.2.title: must be string`). It's a developer error, but agents and MCP clients can self-correct from it, so it must be precise.
- **Templates without a schema:** no enforcement, same as today.

## Rollout

1. `schema` on `APITemplate` (dosgato-templating), the shared `$defs` (link, rich text, …), and Ajv compile at registration. Startup fails on an invalid schema.
2. **Warn-only mode** (`TEMPLATE_SCHEMA_ENFORCE=false`, the default at first): violations are logged with template key and path, not rejected.
3. Drift check: validate stored content against declared schemas and report counts per template/field. Run it on a copy of production. Where real data mismatches, fix the schema or write a migration.
4. Switch to enforce. Remove the now-redundant type checks and required checks from dosgato-txstate `validate` functions.

## Open questions

- Should `default` in the schema be applied server-side on create? It would partially solve the "creation defaults live only in the admin" problem ([agentplan.md](agentplan.md)). Ajv's `useDefaults` can do it.
- Conditional requirements ("link required when style is 'button'"): express with `if/then` + `dgRequired`? The hint walker would have to evaluate conditions. Leave these in `validate` for now.
- Should the admin UI consume `dgRequired` to mark fields with an asterisk automatically? It would need dialog fields to know their schema path. Nice later, not needed.
