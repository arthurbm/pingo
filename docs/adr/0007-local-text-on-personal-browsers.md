# Keep unsent text on personal browsers, bound to its owner

A phone closes apps without warning and loses its connection. A personal browser therefore keeps unsent text, the open **Note** and the caret in IndexedDB, and opens offline through a service worker. A [restricted browser](0003-restricted-sessions.md) gets neither. The server's answer to "whose browser is this, and is it personal?" is the single condition for both.

Local text belongs to the owner who wrote it. The browser stores it under that owner's ID and sends the ID with every request and live connection. The Worker refuses a request whose sender expects another owner than the one signed in. A browser alone cannot guarantee this, because another person can sign in from a second window while the first still holds text.

## Consequences

- An expired login does not stop capture. The text waits until the same owner signs in again.
- Each write is stored with its operation ID before it is sent. If the app dies before the answer, the next opening repeats that write and creates no duplicate.
- Several windows can be open. Each holds a Web Lock and answers only for its own unsent text. When one closes, another takes over what it left.
- When a browser stops being personal, it removes its offline copy, saved notes and last place. Unsent text stays unread, because deleting it would destroy the only copy. The same owner gets it back after signing in there again.
- Signing out does the same. It removes everything the server already has and keeps unsent text for its owner. A sign-out button inside the app must first try to send that text and say what is still waiting. Revoking a browser is undecided.
- The service worker replaces the old version at once. This is safe while the app is a single script. Revisit it before loading code on demand.
