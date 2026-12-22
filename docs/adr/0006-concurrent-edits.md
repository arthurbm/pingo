# Preserve concurrent edits with optimistic versioning

The [owner's Durable Object](0001-cloudflare-durable-object-sqlite.md) coordinates autosaves and broadcasts committed updates over WebSockets. Even two online editors can start from the same revision. Accepting each full text unconditionally would let the later write discard the earlier edit.

Compare the expected revision and advance it in one SQLite update. Use an operation ID to recognize retries of the same write. On reconnect, refresh persisted state without discarding unsent edits. A clean editor can adopt the remote revision immediately.

For a genuine text conflict, keep the committed version and preserve the other text once as a private copy. Skip identical retries. A [Restricted Session](0003-restricted-sessions.md) must never gain access to the private **Inbox**. Revalidate access before processing a stale write. If access was lost, reject the write and disclose no current content. The restricted editor keeps unconfirmed input in memory. For an authorized conflict from a restricted browser, the server saves the conflicting text to the private **Inbox** on behalf of the owner. Confirm preservation only after commit. Return no private copy ID, link or content. This grants no general right to write to the **Inbox**.

A change of destination alone is not a conflict. The browser sends it again on the newer revision with the committed text. When the text was refused, a move to a place that no work browser sees still goes through at once, under the committed text, and the refused text stays in the browser. A move that would show the note at work waits until the person settles the conflict.

This favors preserving both texts over automatic collaborative merging. Defer user-visible revision history beyond v0. A revision counter alone is enough for conflict detection. Repeat the [SQLite experiment and reconnect checks](../research/organization.md#concurrent-edits) in the Workers runtime.
