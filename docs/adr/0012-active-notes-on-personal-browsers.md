# Keep active Notes on personal browsers

The phone is to open on the grid, because people often come to look at a **Note** and copy it. Until now every opening waited for the server's snapshot before it could show any **Note**, and offline it showed only unsent text and the open one. A personal browser therefore keeps a copy of the owner's active **Notes** and shows it at once. The snapshot then replaces it.

The price is that a lost phone holds more. [A browser without a connection cannot be erased](0007-local-text-on-personal-browsers.md), so ending its access from another device only works once it hears from the server. The owner accepted that on 2026-12-25 for the active **Notes**, and for nothing else.

## Considered Options

- **Wait for the server, as before.** Nothing more stays on the phone. On an emulated phone with the processor slowed four times and 200 invented **Notes**, the list took 1.4 s on a good 4G connection and 2.2 s on a slow one, and offline it never came. A prototype with a local copy took about 1.1 s on each.
- **A native app.** It would need the same copy to show **Notes** without a connection.
- **Keep the archive and Trash too.** They are rarely what somebody opens the phone for, and they would add to what a lost phone holds.

## Consequences

- A [restricted browser](0003-restricted-sessions.md) still keeps nothing.
- The copy belongs to its owner's ID and goes wherever [saved notes go today](0007-local-text-on-personal-browsers.md): at sign-out, when the browser stops being personal and when its access ends.
- An expired login hides the copy until the same owner signs in again. Capture goes on.
- The copy is never the authority. A **Note** missing from the snapshot leaves the copy, unless it has unsent text.
- Until the snapshot comes, search covers the active **Notes** only, and says that the archive is still on its way.
- It lives in a database of its own. A new version of the present one would wait for every open window of the app from before.
