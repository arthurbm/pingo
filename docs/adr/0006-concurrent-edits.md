# Preserve concurrent edits with optimistic versioning

The [owner's Durable Object](0001-cloudflare-durable-object-sqlite.md) coordinates autosaves and broadcasts committed updates over WebSockets. Even two online editors can start from the same revision. Accepting each full text unconditionally would let the later write discard the earlier edit.

Compare the expected revision and advance it in one SQLite update. Use an operation ID to recognize retries of the same write. On reconnect, refresh persisted state without discarding unsent edits. A clean editor can adopt the remote revision immediately.

For a genuine text conflict, keep the committed version and preserve the other text once as a private copy. Skip identical retries. A [Restricted Session](0003-restricted-sessions.md) must never gain access to the private **Inbox**. Revalidate access before processing a stale write. If access was lost, reject the write and disclose no current content. The restricted editor keeps unconfirmed input in memory. For an authorized conflict from a restricted browser, the server saves the conflicting text to the private **Inbox** on behalf of the owner. Confirm preservation only after commit. Return no private copy ID, link or content: the answer says that nothing is lost, and no more. This grants no general right to write to the **Inbox**.

A copy takes room, so the limits of [open sign-up](0010-open-sign-up.md) apply to it. At a limit the server refuses with that reason and the browser keeps the text and asks again. What is in **Trash** still counts until it is erased.

A change of destination alone is not a conflict. The browser sends it again on the newer revision with the committed text. When the text became a copy, a move to a place that no work browser sees still goes through at once, under the committed text. A move that would show the note at work is dropped, because the person did not see the text it would show.

The ID of a copy derives from the ID of the operation, so a retry finds the same copy without another table. The browser asks for the copy in each write that carries text (`keepBoth`). An app from before copies does not ask, gets the plain refusal it knows, and keeps the text on the device until its next version sends it again. On a personal browser the open editor goes on in the copy, and the copy says so until the person answers.

**Trash** follows the same rules. Moving a **Note** there or back is an operation with an ID and a new revision, so an edit from before it is late like any other: its text becomes a private copy and never restores the note. Erasing names the revision the person saw, and a note that changed or left **Trash** since stays. It leaves a marker with nothing but the note's ID and the time. The marker stays for good, because a device can come back after any time with a write that would create the note again. The owner's object erases what spent 30 days in **Trash** with its alarm, whether or not anyone opens Pingo.

This favors preserving both texts over automatic collaborative merging. Defer user-visible revision history beyond v0. A revision counter alone is enough for conflict detection. Repeat the [SQLite experiment and reconnect checks](../research/organization.md#concurrent-edits) in the Workers runtime.
