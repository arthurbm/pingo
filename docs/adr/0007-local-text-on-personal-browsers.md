# Keep unsent text on personal browsers, bound to its owner

A phone closes apps without warning and loses its connection. A personal browser therefore keeps unsent text, the open **Note** and the caret in IndexedDB, and opens offline through a service worker. A [restricted browser](0003-restricted-sessions.md) gets neither. The server's answer to "whose browser is this, and is it personal?" is the single condition for both.

It also keeps a copy of the active **Notes**, for the reasons in [ADR 0012](0012-active-notes-on-personal-browsers.md).

Local text belongs to the owner who wrote it. The browser stores it under that owner's ID.

**A page speaks for its own owner only.** Another person can sign in from a second window while the first still shows somebody else's notes. So a page names its owner with every request and live connection. In the app, `Server` in `apps/web/src/server.ts` is the only client of a page that has an owner, and it always does so. The Worker decides in one place, `isOfOwner` in `apps/worker/src/worker.ts`. It refuses a request for another owner than the one signed in, and also one that names nobody, so a new route is protected before anyone thinks about it.

An installed app from before this rule already named the owner on every route but the ones below. They are the whole list of what may come without a name:

| Request | Without a name | Why |
| --- | --- | --- |
| Delete the account, end a browser or all the others, answer a work request, see who arrived, create a **Collection**, write a **Note**, open the live connection | Refused | It erases, changes or shows what belongs to somebody else. |
| `GET /api/browser` | Allowed | It is how a page learns whose browser it is. It changes nothing but when the browser was last used. |
| `POST /api/browser/entry` | Allowed | It comes right after Google, before any page has an owner, and only lets in who just signed in. |
| `POST /api/auth/sign-out` | Allowed, for the older app | At worst another person has to sign in again. Nothing is erased on the server, and unsent text stays. The app names the owner now, and a wrong name is refused. |
| Start a sign-in, ask for work access | No owner is involved | They act on the browser, and give nothing by themselves. |

## Consequences

- Letters go to the device every 300 ms, and at once when the page is hidden. Whatever a person decides, such as an archive or an undo, goes at once. WebKit, unlike the other two engines, drops what a page still had to keep when it is reloaded or left for another address, so there the last 300 ms of typing can be lost. Tried in WebKit 27.2 on Linux on 2026-12-22, not on an iPhone.
- An expired login does not stop capture. The text waits until the same owner signs in again.
- Each write is stored with its operation ID before it is sent. If the app dies before the answer, the next opening repeats that write and creates no duplicate.
- Several windows can be open. Each holds a Web Lock and answers only for its own unsent text. When one closes, another takes over what it left. Each window has its own row for each note on the device, so two windows with the same note open never write over or remove each other's text. The rows of a closed window go only in the change that keeps their text in the new one's. If both had text of their own for one note, the window left last keeps its text in it, and the other text becomes a private note. Text that the note already has makes no copy, and a move made in one window goes with the text of the other.
- When a browser stops being personal, it removes its offline copy, saved notes and last place. Unsent text stays unread, because deleting it would destroy the only copy. The same owner gets it back after signing in there again.
- Signing out does the same, in every window of that browser. It removes everything the server already has and keeps unsent text for its owner. The app first tries to send that text, then says how much is still waiting.
- Signing out ends the login and the browser's access. The same owner gets back in with Google alone and finds the unsent text there.
- Ending a browser's access from another one deletes everything of that owner there, unsent text included. The person who ended it may no longer hold the device. [Revoking a restricted browser](0003-restricted-sessions.md) clears its text too. The confirmation says so before the access ends. Text of other owners stays.
- A browser cannot be erased while it has no connection. The server refuses it at once, and it erases itself when it next hears from the server. Until then it holds what it already had: unsent text and the open **Note**.
- Ending a personal browser's access [ends its login too](0009-google-alone-and-qr-requests.md). The browser's own credential still leads it to the owner's object, for one answer only: that its access ended. That is how it tells an ended access, which erases, from an expired login, which must keep unsent text.
- An end is told once more than it has to be, never less. A browser may have been used at work before, or by another person. The latest news about it answers: an ended access wins over an older work access, and a later approval wins over an older end. A work access that was still good has to be asked for again. An account that ended is told to each browser its owner used last, even if somebody else's login there is not over yet.
- News about somebody who used the browser before its present owner erases only what that person left there.
- The offline copy is one whole version or none. For a while after a deployment, a minute or so, Cloudflare answers from the old and the new version. The service worker therefore checks each file before it keeps any: the page must name only files of its own build, and a file must not be a page. If one is wrong, the installed version stays and the next opening tries again. With a version installed, it waits four seconds first, because the notes of who just opened the app go before. A built file that a version does not have is a 404, never the page.
- An installed app that is brought back is often the same page as days ago, not a new opening. So a personal browser asks for a new version each time it comes to the front. Once the new one is on the device, the page loads again by itself, but only where nothing can be lost: the grid with nothing open over it, no **Focus Mode**, no undo on offer, at the top or out of sight, untouched for three seconds, and with all text on the device. Whoever is writing or reading keeps the old version until they are back on the grid.
- The service worker replaces the old version at once. The app itself is one script, which an open window already has. Only what makes Pingo's face move [loads on demand](../../packages/mascot/README.md), and a window that no longer finds that file keeps the still face. This was decided for a single script and looked at again for that file. Do it again before anything a person needs is loaded on demand.
