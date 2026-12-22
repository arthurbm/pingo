# Sign in with Google only

Use Google as the only personal sign-in provider, through [Better Auth with D1](0004-better-auth-d1.md).

Later decisions replaced the rest of this one. [ADR 0009](0009-google-alone-and-qr-requests.md) removed activating the first browser, approving each new personal one, the email PIN at work and the recovery code. [ADR 0010](0010-open-sign-up.md) removed the invitations.

## Trade-offs

A second provider or a password would be another way into the same notes, to build and to protect. Anyone without a Google account stays out. That includes people whose workplace or school blocks other apps from their Google account.
