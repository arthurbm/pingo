# Open personal devices with Google alone, and work computers by request

Signing in with Google opens every **Note** on any device of the owner's, at once. A work computer never signs in. It shows a QR code with a request, and a personal device answers with the **Collections** it may see and for how long. This replaces the activation, the approval between personal browsers, the recovery code and the email PIN of [ADR 0005](0005-pilot-sign-in.md), because each was a step that the owner had to learn and only one person uses each account. [ADR 0010](0010-open-sign-up.md) opened the sign-in to anyone and says how an account ends.

## Considered options

- **Keep approving each personal browser.** It protects the notes when somebody else gets into the Google account, at the price of a second device at hand and a recovery code to store. The owner chose the shorter way in. A notice on the other personal devices takes the place of the approval.
- **Email PIN at work.** It needs an email sender and a verified address per person, and types the owner's address into a managed computer.
- **[Better Auth Device Authorization](https://better-auth.com/docs/plugins/device-authorization).** It gives the computer a session of the owner's account, without the limit to **Collections**.
- **Handing over a personal login by QR code.** Anybody who photographs the code would get everything.

## Consequences

- **Google protects everything.** Whoever gets into the Google account can read every **Note**. Ending a device's access also ends its login, and coming back takes Google again. For a lost device the owner must remove it from the Google account too, and each confirmation says so.
- **The other devices hear of a new one.** The notice waits for each personal browser until its person answers it, also when the app was closed. It offers to end that access.
- **A request gives nothing.** The QR code holds only the address of a request with a random ID. The request lasts 10 minutes and takes one answer. Access goes to the browser that asked, by a credential that never leaves its cookie, so a photograph of the code is worth nothing. The computer learns nothing about the owner before the approval.
- **The person can still be deceived.** Somebody could send a photograph of their own request. The phone shows the browser's name and the number on its screen, and says to allow only a computer in front of the person. No **Collection** is chosen in advance.
- **The short code finds the same request.** It exists for a phone whose camera opens a browser other than the one with Pingo. It has 8 digits. One person can try 10 codes in 10 minutes. [Limits](0010-open-sign-up.md) say how many requests one address can make.
- **The way in is part of the Session ID.** A work browser's ID carries a mark. Google on the same browser makes another **Session**, so a restricted one never turns into a personal one.
- **Requests are in D1.** A request has no owner until somebody answers it, so it cannot be in an owner's object. The object still decides every permission. D1 only says which object a browser without a login belongs to.
- **Nobody was locked out by the change.** Every browser with full access kept it, and so did each work browser until its own expiry. A login by email PIN stays restricted. The old columns and tables remain unused, because a migration runs while the previous Worker is live. A later one can drop them.
