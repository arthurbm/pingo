# Backup, restore and going back

For the operator of a deployment. Everything here was run on development with synthetic people on **2026-12-22**, with `cf` 1.2.0. Only the order of ending the work accesses, before a restore and not after it, was changed later and not run again. Try it there before you need it in production.

Notes are in one Durable Object per person. D1 only knows who the people are and which browser belongs to whom. So notes and accounts are restored apart, and most problems need neither.

| What happened | What to do |
| --- | --- |
| A broken screen, errors, nobody can sign in | [Go back to the version before](#go-back-to-the-version-before). It changes no data |
| One note was lost or damaged | [Look at an earlier moment](#look-at-an-earlier-moment) and copy the text from there |
| Many notes of one person were damaged | [Restore the notes of one person](#restore-the-notes-of-one-person) |
| Accounts disappeared from D1 | [Restore the accounts](#restore-the-accounts) |

## What is kept without doing anything

| What | How far back | Source |
| --- | --- | --- |
| The notes of each person | 30 days | [Durable Objects point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) |
| Accounts, in D1 | 7 days on Free, 30 on Paid | [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) |

This is not a copy somewhere else: it goes away with the Cloudflare account. Each person can keep one with **Exportar notas**, in the settings of Pingo's menu. The operator can also download the object of a person, as below, but **it has their notes in plain text**. Do it only when they ask, and delete it afterwards.

## Prepare the terminal

```sh
cd apps/web
export PATH=$PWD/node_modules/.bin:$PATH
umask 077
KEEP=~/pingo-operator   # outside every repository
mkdir -p "$KEEP"
WORKER=pingo-dev DATABASE=pingo-identity-dev   # production: pingo and pingo-identity
DB=$(cf d1 list 2>/dev/null | jq -er --arg name $DATABASE '.[] | select(.name == $name).uuid')
```

The answers of `cf` hold IDs and addresses, so keep them out of logs and issues. Every file of this guide goes to `$KEEP`, because one of them has somebody's notes in plain text. Git also ignores their names here.

**Before each deployment of production**, keep where to go back to. A push to `main` is one, so do it before you merge:

```sh
cf workers deployments list --worker $WORKER 2>/dev/null | jq -er '.deployments[0].versions[0].version_id' > "$KEEP/before.version"
cf d1 time-travel get-bookmark $DB 2>/dev/null | jq -er .bookmark > "$KEEP/before.bookmark"
date -u +%Y-%m-%dT%H:%M:%SZ > "$KEEP/before.time"
sleep 90   # going back to a time is only exact to about a minute
```

## Look at an earlier moment

Find the person by their address, then download what their object held. It does not wake the object or change anything.

```sh
OWNER=$(cf d1 raw $DB --sql "SELECT id FROM user WHERE email = 'ana@example.com'" 2>/dev/null | jq -er '.[0].results.rows[0][0]')
cf durable-objects export --worker $WORKER --class OwnerObject --name $OWNER --timestamp 2027-01-31T12:00:00Z -o "$KEEP/notes.sqlite" > /dev/null
sqlite3 "$KEEP/notes.sqlite" "SELECT datetime(edited_at / 1000, 'unixepoch'), state, title, body FROM notes ORDER BY edited_at DESC"
rm "$KEEP/notes.sqlite"
```

Without `--timestamp` it is the present, up to 45 seconds late.

## Restore the notes of one person

**Everything they wrote or changed after that moment is replaced**, on all their devices. Do it with their consent. Never do it for somebody who deleted the account: the privacy page promises that it is gone.

Only an object can take itself back, so this needs a deployment with one more route, for some minutes. That route only answers to whoever has the secrets file. No other build can contain it.

1. Look at the moment first, as above.
2. Ask the person to close Pingo everywhere. Text that a device did not send yet comes in later as an edit, or as a private copy if it does not fit.
3. In [`apps/web/deployments.ts`](../apps/web/deployments.ts), give the deployment the present time as `workAccessSince`, as in [End every work access](#end-every-work-access). **Before the restore, not after it**: it brings back every work access that was ended since that moment, and that computer would see the notes until the next deployment.
4. Deploy with the route, from the commit that is live plus that line, and restore:

   ```sh
   cd ../..
   pnpm deploy:development .local/pingo/secrets/development.env --with-restore
   sleep 60
   pnpm restore:notes development .local/pingo/secrets/development.env $OWNER --at 2027-01-31T12:00:00Z
   ```

   **Keep the bookmark that it prints.** `--bookmark <it>` instead of `--at` undoes the restore, and is the only exact way back.
5. Deploy once more without `--with-restore`, which takes the route away. Commit the time, and leave it there.
6. Ask the person to open Pingo again. **A device that had a restored note open still shows the damaged version**, and ignores what other devices write in it for a while. On that device, open another note and reload.
7. Ask them to open **Aparelhos com acesso** and end whatever they do not know. A personal device that they had ended is listed again. It cannot get in, because its login is gone.

If it says that the time is before the database existed, the object is only minutes old and has no past yet.

## Restore the accounts

Only if D1 itself is damaged. It takes a few seconds and changes no note.

```sh
cf d1 time-travel restore $DB --bookmark "$(cat "$KEEP/before.bookmark")" --force > "$KEEP/d1-restore.json"
```

`$KEEP/d1-restore.json` has `previous_bookmark`, which undoes it. With `--timestamp` instead of `--bookmark`, it goes to a time. Then, for what happened after that moment:

- **New accounts are gone, and their notes with them**: when such a person signs in again, they get another ID and an empty Pingo. Before you restore, save the answer to `SELECT user.id, accountId FROM user JOIN account ON userId = user.id` in `$KEEP`, so that you can still find each object.
- **Deleted accounts are back, without notes.** Delete them again, because the privacy page promises it. The person can do it in the app.
- Everyone who signed in since has to do it again.

Deploy once more afterwards, so that no migration is missing, and [end every work access](#end-every-work-access).

## End every work access

A backup knows nothing of an access that was ended after it. In the rehearsal, a work computer that its owner had ended saw the notes again right after the restore. So end them all, of everyone. To restore somebody's notes, do step 1 before it, as [said there](#restore-the-notes-of-one-person):

1. In [`apps/web/deployments.ts`](../apps/web/deployments.ts), give the deployment the present time, from `date -u +%Y-%m-%dT%H:%M:%SZ`:

   ```ts
   workAccessSince: "2027-01-31T12:40:00Z",
   ```

2. Deploy, and wait two minutes. `pnpm deploy:production` on a computer also works while GitHub has the app on hold.
3. **Commit it, and leave it there.** Without it, the older accesses would be good again until each one expires, up to 90 days later.

Every work computer let in before that time says that its access is over, even if it was open. Text that was not sent stays there to copy. People let their computers in again with a new QR code. Personal devices notice nothing.

## Go back to the version before

The first answer to a problem that came with a deployment. It takes seconds and builds nothing.

**Ask everyone you can reach to close Pingo first, on every device, and to open it only 5 minutes after the command.** An app that updates while two versions answer can end up blank. This happened to 1 of 6 when going back to `923114d`, the first version in production: its service worker does not check what it keeps. If it happens, **never clear the site's data**, because that erases text that was not sent yet. Going forward again repairs the app and loses nothing. With many people using Pingo, prefer to go forward with a fix.

If you kept nothing before the deployment, the version that was online before is `.deployments[1]` in the first command of [Prepare the terminal](#prepare-the-terminal), or [find it by its commit](publish.md#go-back-to-an-earlier-version).

```sh
cf workers deployments create --worker $WORKER --strategy percentage \
  --versions "[{\"version_id\":\"$(cat "$KEEP/before.version")\",\"percentage\":100}]" > /dev/null
```

For up to 5 minutes the old and the new version answer side by side, and some requests get a 503. The app keeps the text and tries again. Never leave the traffic split between two versions. The next push that changes the app publishes over it, so [put production on hold](publish.md#turn-the-app-on-in-production) until the fix is ready.

**Do not touch D1 or the objects.** Migrations only add, so the version before works with the newer tables. What it does not know waits: labels and pins do not show, and notes in the archive or in Trash show as active. None of them appears at work because of that. Text that waited on a device when it went back is sent as always. If the version before is from when windows shared their rows on the device (before `rowOf` in [`note-store.ts`](../apps/web/src/notes/note-store.ts)), it can send that text again at later openings, as one more private copy. Nothing is lost.

### Before you go forward again

This only matters if the version you went back to is from before Trash and the archive, which is any commit without migration `0010_trash` in [`migrations.ts`](../apps/worker/src/migrations.ts). There, somebody can edit a note that is in Trash or in the archive without knowing. Once you go forward again:

- the note from Trash is in Trash again **with the new text**, and is erased on the old date;
- a late edit of an archived or labelled note, from another device, can replace the new text without keeping a copy.

To avoid both, put this in the version that goes forward, as the next migration, before anyone opens it:

```ts
"00XX_forward_again": Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  // At worst, one more copy of a text.
  yield* sql`UPDATE notes SET settled = NULL`;
  // Edited after it was thrown away. Thirty days, in milliseconds.
  yield* sql`UPDATE notes SET state = 'active', erase_at = NULL
    WHERE state = 'trashed' AND edited_at > erase_at - 2592000000`;
}),
```

Going forward at once with a fix is better than going back, if you can: then none of this happens.
