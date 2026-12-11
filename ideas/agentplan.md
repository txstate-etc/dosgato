# Agent Support — Overview

Goal: let editors use LLM agents to update page content. Three features, sharing one foundation.

| # | Feature | Where | Doc |
|---|---------|-------|-----|
| 0 | Template JSON Schema — API-enforced data schemas, with editor-facing hints like `dgRequired` (prerequisite) | dosgato API + dosgato-templating | [templateschema_plan.md](templateschema_plan.md) |
| 1 | MCP server — connect DosGato to any major chat provider | new service (planned in a separate session) | — |
| 2 | Template documentation endpoints — concise, instance-specific docs of every installed template | dosgato API + dosgato-templating | [templatedocs_plan.md](templatedocs_plan.md) |
| 3 | In-admin chat — chat UI in dosgato-admin, agent harness in the API, edits scoped to what the editor is looking at | dosgato API + dosgato-admin | [agentchat_plan.md](agentchat_plan.md) |

## How they relate

- **#2 is the foundation.** GraphQL documents how to get and set data, but page/component/data template data is `JsonData` — its shape lives in svelte dialogs (admin) and `validate` functions (API), invisible to an agent. Without #2, both #1 and #3 can only imitate existing content and guess at the rest.
- **#1 and #3 differ in scope, not capability.**
  - #1 (MCP): an external client acting with the user's full authorizations. The user sees edits only by going to look.
  - #3 (in-admin): the harness narrows write access to whatever the editor currently has open, regardless of the user's broader authorizations, so every edit happens where the editor can see it.
- **Share tool implementations.** Both need the same operations (read page, read template docs, create/update/move/delete component, search pages/assets). Implement them once in the API as an internal "agent tools" module that takes a `Context` plus a scope; MCP passes a user-wide scope, the harness passes a view-derived scope.

## Suggested order

0. #0 template schemas: `schema` on `APITemplate`, warn-only first, then enforce. Valuable on its own, because it moves type checks out of `validate`.
1. #2 template docs: metadata on `APITemplate`, GraphQL fields, REST endpoints. Backfill docs for dosgato-txstate templates.
2. Shared agent tools module in the API.
3. #3 in-admin chat (page editor only for writes), and #1 MCP in parallel, both on top of the tools module.

## Cross-cutting concerns

- **Server-side-only creation behavior.** Some creation behavior lives only in dosgato-admin: `randomId`, `<FieldIdentifier>` ids, dialog `defaultValue`s, `defaultContent`. Anything that creates components through the API (agents, MCP, imports) skips it. Either move it into the API (preferred: `APITemplate` gains `randomId`/`defaultContent`, `createPageComponent` applies them) or document it in the template docs so agents supply it.
- **Prompt injection.** Page text, asset text, and data entries are untrusted input to the model. #3's view scoping limits the blast radius to what the editor is looking at; #1 has no such limit and must lean on the user's own judgment and client-side confirmations.
- **Attribution.** Agent edits must be distinguishable in version history and the mutation log (see agentchat_plan.md, "Attribution and undo"). MCP edits should use the same mechanism.
