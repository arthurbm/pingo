# Keep unsent text on personal browsers, bound to its owner

A phone closes apps without warning and loses its connection. A personal browser therefore keeps unsent text, the open **Note** and the caret in IndexedDB, and opens offline through a service worker. A [restricted browser](0003-restricted-sessions.md) gets neither. The server's answer to "whose browser is this, and is it personal?" is the single condition for both.

Local text belongs to the owner who wrote it. The browser stores it under that owner's ID and sends the ID with every request and live connection. The Worker refuses a request whose sender expects another owner than the one signed in. A browser alone cannot guarantee this, because another person can sign in from a second window while the first still holds text.

## Consequences

- An expired login does not stop capture. The text waits until the same owner signs in again.
- Each write is stored with its operation ID before it is sent. If the app dies before the answer, the next opening repeats that write and creates no duplicate.
- Several windows can be open. Each holds a Web Lock and answers only for its own unsent text. When one closes, another takes over what it left.
- When a browser stops being personal, it removes its offline copy, saved notes and last place. Unsent text stays unread, because deleting it would destroy the only copy. The same owner gets it back after signing in there again.
- Signing out does the same, in every window of that browser. It removes everything the server already has and keeps unsent text for its owner. The app first tries to send that text, then says how much is still waiting.
- Signing out ends the login and the browser's access. The same owner gets back in with Google alone and finds the unsent text there.
- Ending a browser's access from another one deletes everything of that owner there, unsent text included. The person who ended it may no longer hold the device. [Revoking a restricted browser](0003-restricted-sessions.md) clears its text too. The confirmation says so before the access ends. Text of other owners stays.
- A browser cannot be erased while it has no connection. The server refuses it at once, and it erases itself when it next hears from the server. Until then it holds what it already had: unsent text and the open **Note**.
- Ending a personal browser's access [ends its login too](0009-google-alone-and-qr-requests.md). The browser's own credential still leads it to the owner's object, for one answer only: that its access ended. That is how it tells an ended access, which erases, from an expired login, which must keep unsent text.
- The service worker replaces the old version at once. This is safe while the app is a single script. Revisit it before loading code on demand.
