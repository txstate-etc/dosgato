# In-Admin Agent Chat — Design

A chat panel in dosgato-admin backed by an agent harness in the dosgato API. Configure an OpenAI-compatible model endpoint on the API and the chat UI appears with no other setup. Every request carries what the editor is looking at (site, page, selected component), and the harness scopes the agent's write tools to that, regardless of the user's broader authorizations, so the agent never makes changes the editor can't see.

## Principles

- **Scope by construction, not by checking.** Write tools take no target id. The harness binds the page id (and `dataVersion`/`schemaversion`) from the view context; the model can only choose a component path within that page. There is no parameter to point at another page.
- **The user's authorizations still apply.** The harness executes tools with the user's own `Context`, so effective permission = user authz ∩ view scope. The scope narrows; it never grants.
- **Reads are broader than writes.** The agent may read anything the user can read (other pages to copy from, assets, data, template docs). Reading can't surprise anyone.
- **Every edit is visible, attributable, and undoable.** Edits show up live in the editor, are marked as agent edits in version history, and a turn can be undone in one action.
- **Zero-config UI.** The admin asks the API whether the agent is available; if so, the panel appears.
- **Template knowledge comes from [templatedocs_plan.md](templatedocs_plan.md).** The harness uses the same metadata the REST docs render.

## Configuration (API)

Env vars, all optional; agent disabled unless `AGENT_BASE_URL` and `AGENT_MODEL` are set:

| Var | Purpose |
|-----|---------|
| `AGENT_BASE_URL` | Base URL of any OpenAI-compatible endpoint (`/chat/completions` with tool calling + streaming). |
| `AGENT_API_KEY` | Bearer token for that endpoint. |
| `AGENT_MODEL` | Main model: tool use, editing. |
| `AGENT_MODEL_LIGHT` | Optional cheaper model for summaries/titles; falls back to `AGENT_MODEL`. |
| `AGENT_MAX_STEPS` | Max tool-call iterations per turn (default ~20). |

Possibly also a `DGStartOpts.agent` hook for instance-specific system-prompt additions (style guide, institutional voice) and a role/permission gate on who sees the chat.

GraphQL: `access { useAgent }` (or similar) on the global permissions so the admin can show/hide the panel.

## Request flow

1. Editor types in the chat panel. Admin sends `POST /agent/chat` (streamed response, SSE) with:
   - `messages` — conversation so far (client-held in v1, see open questions)
   - `context` — `{ view, siteId?, pagetreeId?, pageId?, selectedPath?, dataId? }`
2. API resolves the context to a **scope** (below), loads the page at the latest schemaversion, and builds the system prompt: instructions, instance guidance, current page data, docs for the templates on and placeable in this page, the selected component.
3. Harness loop: call model → run tool calls under scope → feed results back → until the model answers or hits `AGENT_MAX_STEPS`.
4. Stream to the admin: assistant text, tool-call progress ("Updating callout at areas.main.2"), and an `edited` event after each successful write so the editor refreshes.
5. Final event includes the version range the turn produced (for undo).

## Scopes

Derived server-side from `context`. The client says what it's looking at; the server verifies the user can at least view it.

| View | Read tools | Write tools |
|------|-----------|-------------|
| Page editor (`pageId`) | all, under user authz | that page only: page properties and components |
| Data entry editor (`dataId`) | all | that data entry only |
| Site / pagetree / page list | all | none (v1) |
| Anything else | all | none |

v1 ships the page editor scope only for writes. Later candidates: page list with a selected page (properties-level edits, rename?), bulk edits across a site with a preview/confirm step. Each new write scope needs a matching way for the editor to observe the result.

Out of scope for every view in v1: publish/unpublish, delete/move/rename pages, change page template, site settings, roles. These are outward-facing or structural; the editor does them by hand.

## Tools

Shared with the MCP server via an internal agent-tools module (see [agentplan.md](agentplan.md)); the harness wraps each with the scope binding.

Read:

- `get_page` — current page data (latest schemaversion) with paths annotated; in page scope defaults to the open page.
- `get_page_by_path` / `search_pages` — other pages, for reference or copying.
- `list_templates` / `get_template_doc` — from the template docs metadata, pre-filtered to what's placeable on the page.
- `search_assets` — includes semantic search when `assetVectorSearch` is configured.
- `get_data` / `search_data`.

Write (page scope; no page id parameter):

- `update_page_properties(data)`
- `update_component(path, data)`
- `create_component(areaPath, templateKey, data, position?)`
- `move_component(fromPath, toPath)`
- `delete_component(path)`

Each write tool:

- fetches the latest `dataVersion` itself, so the model never handles versions and the editor's own saves don't strand it;
- runs `validateOnly` first and returns `ValidatedResponse` messages to the model on failure so it can correct;
- returns the updated component data/paths so later calls in the same turn use correct positions.

## Admin UI (dosgato-admin)

- Chat panel, collapsible, available on every screen when `useAgent` is true. Sends the current view context with every message; context changes mid-conversation are shown inline ("Now looking at /about/staff").
- Page editor:
  - While a turn is running, show "Assistant is editing…" and disable edit bars/dialogs to avoid conflicting saves.
  - On each `edited` event, refresh the iframe and highlight the touched component(s) briefly.
  - Selected component (edit bar focus) is sent as `selectedPath`, so "make this shorter" works.
- "Undo" button on each assistant turn that made edits.
- Clear indication when the agent can't write in the current view ("I can answer questions here; open a page to edit it").

## Attribution and undo

- Versions created by the agent: the user is still the editor of record; add a version marker/comment (`"via assistant: <short summary>"`) and record agent use in the mutation log (e.g., an `agent: true` flag or a distinct client id alongside the username, as with impersonation).
- One turn may produce several versions. Undo = restore the page to the version recorded before the turn (`restorePage`), only if no non-agent version landed in between; otherwise warn and offer per-version review.
- Version history UI: show an assistant badge on agent-made versions.

## Safety and limits

- **Prompt injection:** content from other pages, assets, and data entries is untrusted. Scoping caps damage to the open page, which the editor is watching, and undo covers the rest. Mark tool results as data in the system prompt.
- **Rich text:** model-produced HTML goes through the same sanitization/validation as editor input. Confirm that `validate` (not just the CKEditor UI) enforces allowed markup.
- **Limits:** per-user rate limit, `AGENT_MAX_STEPS`, max tokens per turn, request timeout. Log usage per user for cost visibility.
- **Data handling:** page content and prompts go to the configured model endpoint. Document that admins choosing `AGENT_BASE_URL` decide where content goes.

## Open questions

- **Conversation storage:** client-held (stateless API, simplest; forged history can't escalate because scope is enforced at execution) vs. server-stored (audit trail, resume across tabs). Leaning client-held for v1, plus mutation-log attribution.
- **Creation defaults:** depends on the templatedocs_plan.md decision on moving `randomId`/`defaultContent` into the API. The harness needs API-created components to match admin-created ones.
- **Model choice:** needs reliable tool calling and long context (whole page + template docs). Pick one or two after a small eval on real editing tasks (shorten text, restructure into accordion, fix headings, add a link to page X).
- **Sandboxes vs. primary pagetrees:** same rules for both? Probably yes, since the editor is watching either way.
- **Who gets it:** everyone with page edit rights, or an opt-in role/group during rollout?
- **Selected-component scope:** offer an even narrower "only this component" mode for cautious editors?
