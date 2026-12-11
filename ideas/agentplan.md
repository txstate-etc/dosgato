# Agent Support — Overview

Goal: let editors use LLM agents to update page content. Numbered in build order; each depends on the ones above it.

| # | Feature | Where | Doc |
|---|---------|-------|-----|
| 1 | **Template schemas** — API-enforced JSON Schema for template data, with editor-facing hints like `dgRequired` | dosgato API + dosgato-templating | [templateschema_plan.md](templateschema_plan.md) |
| 2 | **Template docs** — concise, instance-specific docs of every installed template | dosgato API + dosgato-templating | [templatedocs_plan.md](templatedocs_plan.md) |
| 3 | **Agent tools** — shared internal module of agent operations, parameterized by scope | dosgato API | (this doc) |
| 4a | **MCP server** — connect DosGato to any major chat provider | new service (planned in a separate session) | — |
| 4b | **In-admin chat** — chat UI in dosgato-admin, agent harness in the API, edits scoped to what the editor is looking at | dosgato API + dosgato-admin | [agentchat_plan.md](agentchat_plan.md) |

4a and 4b are independent of each other and can proceed in parallel.

## How they relate

- **Template schemas** are worth doing on their own: the API enforces types and shapes, so template developers drop those checks from `validate`. For agents, they're the raw material for the template docs.
- **Template docs are the agent foundation.** GraphQL documents how to get and set data, but page/component/data template data is `JsonData`. Its shape lives in svelte dialogs (admin) and `validate` functions (API), invisible to an agent. Without template docs, both the MCP server and the in-admin chat can only imitate existing content and guess at the rest.
- **The MCP server and the in-admin chat differ in scope, not capability.**
  - MCP: an external client acting with the user's full authorizations. The user sees edits only by going to look.
  - In-admin chat: the harness narrows write access to whatever the editor currently has open, regardless of the user's broader authorizations, so every edit happens where the editor can see it.
- **Agent tools are shared.** Both need the same operations (read page, read template docs, create/update/move/delete component, search pages/assets). Implement them once in the API as an internal module that takes a `Context` plus a scope. MCP passes a user-wide scope; the chat harness passes a view-derived scope.

## Cross-cutting concerns

- **Server-side-only creation behavior.** Some creation behavior lives only in dosgato-admin: `randomId`, `<FieldIdentifier>` ids, dialog `defaultValue`s, `defaultContent`. Anything that creates components through the API (agents, MCP, imports) skips it. Either move it into the API (preferred: `APITemplate` gains `randomId`/`defaultContent`, `createPageComponent` applies them, possibly schema `default`s too) or document it in the template docs so agents supply it.
- **Prompt injection.** Page text, asset text, and data entries are untrusted input to the model. The in-admin chat's view scoping limits the blast radius to what the editor is looking at. MCP has no such limit and must lean on the user's own judgment and client-side confirmations.
- **Attribution.** Agent edits must be distinguishable in version history and the mutation log (see agentchat_plan.md, "Attribution and undo"). MCP edits should use the same mechanism.
