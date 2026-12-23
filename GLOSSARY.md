# Pingo

Personal cross-device quick-capture inbox for ideas, prompts, snippets, and links, synced in real time across mobile and desktop.

## Language

**Draft**:
A capture that exists only in one editor because its first automatic save has not happened. It may have an intended destination but is absent from the **Inbox**, **Collections** and search results.
_Avoid_: Pending Capture, Saved Note

**Pending Capture**:
A capture submitted for synchronization that is awaiting confirmation. A **Draft** has yet to enter this stage.
_Avoid_: Draft, Unsaved Note

**Note**:
A single text capture—such as an idea, prompt, snippet, or link—with an optional title, optional pin flag, and lifecycle state (`active`, `archived` or `trashed`).
_Avoid_: Item, Card, Clip, Post, Message

**Trash**:
Deleted **Notes** stay here for 30 days unless the owner restores or permanently deletes them sooner. A restored **Note** returns to the **Inbox**. Archiving keeps a note searchable without starting a deletion timer.
_Avoid_: Archive

**Archive**:
**Notes** that left the grid and the list and are still found by searching. They keep their **Collection**, their **Labels** and who sees them, and lose their pin. Editing one leaves it here.
_Avoid_: Trash, Done

**Inbox**:
The default landing queue holding every active **Note** that has not been assigned to a **Collection**.
_Avoid_: Feed, Stream, Home

**Collection**:
An owner-selected destination that can be made available to a **Restricted Session**. **Collections** are flat and a **Note** belongs to at most one at a time. Owners can choose a name, icon and color and mark a **Collection** as a favorite.
_Avoid_: Folder, List, Tag, Category, Board

**Label**:
An optional classification for finding **Notes**, told apart by its name whatever its case. A **Note** can have up to 20 **Labels** across topics or uses. Assigning a **Label** leaves access unchanged.
_Avoid_: Tag, Collection

**Session**:
An authenticated period of access from a browser or app. Each **Session** can be inspected and revoked independently.
_Avoid_: Login, Token, Connection

**Restricted Session**:
A **Session** limited to selected **Collections**. It lets the owner find, read, copy, create, edit, archive, label and move authorized **Notes** to **Trash** while keeping the **Inbox** and other **Collections** private.
_Avoid_: Focus Mode, Temporary Session

**Export**:
A file with every **Note** of an owner, archived ones included, that needs no Pingo to be read. Only a personal **Session** can ask for it, and it has what is in **Trash** only on request.
_Avoid_: Backup, Download

**Focus Mode**:
A view that shows only the **Notes** of one **Collection**, of the **Inbox** or with one **Label**. Changing the view leaves the permissions of the **Session** unchanged, and a new **Note** still starts where it would without it: in the **Inbox**, or at work in an approved **Collection**.
_Avoid_: Restricted access
