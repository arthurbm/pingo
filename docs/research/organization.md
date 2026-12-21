# Organizing and editing Notes

2026-12-20 · Research proposal. No provider selected, no user data sent and no model benchmark run.

The [first release](../product.md#agreed-first-release) includes manual, reusable **Labels**. The test for any later automation is whether it helps people find an old **Note** after their vocabulary changes, without creating another maintenance routine.

## Two separate questions

1. **Where can this appear?** [ADR 0003](../adr/0003-restricted-sessions.md) governs visibility. Only explicit choices by the owner may change access.
2. **How might I find this later?** Optional [Labels](../../GLOSSARY.md) are agreed. Automatic assignment, label maintenance and related-note suggestions are separate experiments. Keep suggested metadata reversible and the original text intact.

## Experiments in order of cost

- **Baseline.** Test plain search with optional manual **Labels** below the field. Try finding an old prompt after its vocabulary changes from “AI” to “LLM”. A sparse **Label** may still mark a valuable note.
- **Maintenance on demand.** If search fails, try suggesting an existing **Label** before creating a near duplicate. Consider retiring an old name from suggestions while preserving historical matches. Require an explicit choice before merging or removing anything. Avoid building a recurring review queue.
- **External review.** An optional [MCP workflow](integrations.md) could identify overlapping names in an authorized subset. Start with names and usage counts from that subset alone. Report possible cleanup without granting write access. Revisit an in-app workflow only after repeated use.
- **Model assistance.** After the core release, test suggestions from existing **Labels** with an abstention option. Keep classification off the capture path. For related notes, retrieve a few authorized candidates before ranking. A link between notes never carries permission to follow it.

## Providers to evaluate

- [TypeSafe Jev](https://typesafe.ai/blog/dont-call-it-a-decision-model) separates a model's judgment from the application's rules. Use a small question about the content, leaving authorization in code.
- [OpenAI Decisions](https://developers.openai.com/api/docs/guides/decisions) exposes binary, choice and score questions with `gpt-6-luna`. A fixed choice works for a single suggestion. Independent binary questions let multiple topics apply.
- [Gemini Decision 2](https://aistudio.google.com/docs/models/gemini-decision-2) offers yes/no, single choice and score results. Compare the same questions and candidate set across providers. Tune thresholds against examples from the target language for each provider.

## Credentials and consent

Start with an optional API integration, disabled by default. The trial needs no ChatGPT sign-in. Pick one provider for the first implementation after comparing results.

The [ChatGPT plan integration for open-source, locally hosted clients](https://developers.openai.com/siwc/token-sharing-open-source) covers eligible Responses API requests with explicit consent. It does not document access to the Decisions endpoint. Remotely hosted deployments have a separate onboarding path. [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) could provide an alternative if the selected Responses model supports the schema.

For a hosted trial, keep any operator credential [on the server](https://help.openai.com/en/articles/8304786-keeping-your-openai-account-secure). Require explicit opt-in before sending note text to a provider. Default to off. Exclude restricted captures from the trial. A locally hosted app calling a remote model still sends data off the host.

## What would justify shipping it?

Use synthetic Portuguese notes first, including dictation errors, Markdown, code, ambiguous snippets, mixed languages and notes that fit no label. Compare retrieval with search alone against search with suggested labels. Track time to find the right note, incorrect labels, abstentions and correction effort. Test that private text never appears through suggestions or links in a restricted browser. Drop the feature if it adds more cleanup than it saves.

## Concurrent edits

2026-12-21 · [Optimistic versioning accepted](../adr/0006-concurrent-edits.md). Verify the behavior below in the Workers runtime.

The [per-owner Durable Object](../adr/0001-cloudflare-durable-object-sqlite.md) coordinates writes. [Synchronous SQLite operations](https://developers.cloudflare.com/durable-objects/api/state/) can compare and write in one step. [Cloudflare's concurrency rules](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/) still matter around asynchronous calls. Two clients can start with the same old text even when both are online.

**Local check.** Two clients read revision 7. In an in-memory SQLite experiment, sequential unconditional writes left only the laptop text at revision 9. Adding `WHERE id = ? AND rev = ?` and incrementing the revision in the same update left the phone text at revision 8 and changed zero rows for the stale laptop write. This checks SQL semantics only. Repeat in the Workers runtime with two clients.

**Acceptance checks.**

- Refresh a clean editor on a live update. Keep unsent changes intact. Send one write per note at a time from each editor. Retry a lost acknowledgement with the same operation ID. Distinguish a repeated operation from a later edit to the same note.
- If a revision check fails, recheck access and existence before returning any data. Never resurrect a deleted note or overwrite a changed destination. If the text is already identical, avoid a duplicate. On a real conflict, preserve the server version and save the unsynced personal text once as a private copy. Tell the owner where it went.
- Keep [restricted browser](../adr/0003-restricted-sessions.md) edits in memory while awaiting confirmation. Never grant private Inbox access to resolve a conflict. Simulate an authorized conflict and a lost acknowledgement. Verify exactly one copy in the personal **Inbox** and only a confirmation to the restricted browser. Test permission loss during a save and a stale retry after a note enters **Trash**.
