# Let anyone with a Google account in

Anyone whose email address Google verified opens a Pingo by signing in. There is no invitation, list or approval. This replaces the invitations of [ADR 0005](0005-pilot-sign-in.md) and [ADR 0009](0009-google-alone-and-qr-requests.md). In their place, the server limits what one address and one person can use, and a person can delete their own account.

## Considered options

- **Keep invitations, or a waiting list.** Somebody must then answer every request, and nobody can try Pingo at the moment they hear of it.
- **A limit on accounts by default.** It closes the door on a good day too. It exists as a setting, `maxAccounts`, that the operator can turn on when the free quota gets tight.
- **A CAPTCHA.** Every person would pay for it with a step. A new account already costs a Google account, and one address can open only so many in a day.
- **Count every request in a database.** Each count is a row written, and the daily quota of rows written is the first thing that runs out. Cloudflare's rate limiting counts requests for free, approximately and per location. That is enough to stop a script.
- **A deletion that waits some days.** It protects from a mistake, but keeps what a person asked to erase. The confirmation asks twice instead.

## Consequences

- **The Google subject is the person.** Pingo finds an account by it, never by its email address. If a new person arrives with an address that another account holds, both keep their own notes, and the new one is stored without the address. Account linking stays off.
- **Limits are far above writing.** They all live in [`apps/web/limits.ts`](../../apps/web/limits.ts). Counts of what must be exact, such as accounts opened by an address, are in D1. What a person saves is counted in their own object, inside rows that the save writes anyway, so counting costs nothing.
- **A limit never costs text.** The server refuses the write, and the browser keeps the text, says what happened and tries again later. Repeating a save that already arrived never counts twice. When the space is full, a person can still shorten and move notes. Taking a note away from work is never refused by the count of the day.
- **A limit is never called a lost connection.** Every refusal says how long it lasts, and the app shows that.
- **A browser without access does not count against its person.** Only the owner's object knows whether a work browser still has access, and asking it is what the limit is there to spare. So each work browser, and each browser whose access ended, counts on its own. A person with many work computers has a little more room than the limit says.
- **Somebody can stand in the way of everyone on the same address.** An office or a mobile network can share one address, and a script inside it can use up the sign-ins and QR codes of an hour, or the requests of a minute. Until it stops, nobody else there signs in or lets a computer in, and with the requests nobody there syncs. No text is lost, and another network works. The limits are high enough that only a script reaches them, and low enough that one address alone does not spend the daily quota of everybody. Pingo does not try to tell the script from the people: whoever comes back after a login expired looks like a new browser to the Worker, and a cookie or a CAPTCHA would either be easy to fake or cost everyone a step.
- **One person can still use the shared quota.** The object, the notes and the live connections are separate, but the free plan has one daily quota for the whole installation. The limits stop a broken browser, which can spend at most a tenth of the daily rows by saving. They do not stop somebody who means harm and mixes accounts, networks and kinds of requests. The [operator guide](../setup.md#7-watch-the-free-plan) says what happens then.
- **Deleting ends access before it erases.** The owner's object first closes every browser and refuses new work. Then the identity goes from D1, and last the notes. The object remembers that it is leaving, and an alarm repeats the rest until it is done. So an identity never points to erased notes, and a crash halfway never leaves notes that nobody deletes.
- **Coming back starts empty.** The same Google account then gets another owner and another object. A browser that was offline learns that its account ended, by the random ID in its cookie, and erases its copy before it can send anything. D1 keeps those IDs for 400 days, the longest life of the cookie, without anything about whose they were.
- **Backups outlive the deletion.** The platform can bring back what was erased for up to 30 days. The privacy page says so. An operator who restores the identity database to an earlier moment must delete again the accounts that ended since. The [guide](../backup.md#restore-the-accounts) says how.
- **The `invitation` table stays, unused.** The previous Worker reads it while a migration runs. A later migration can drop it.
