# Sign in with Google, by invitation only

Use Google as the only personal sign-in provider during the invite-only pilot, through [Better Auth with D1](0004-better-auth-d1.md). The server enforces invitations. Each one belongs to the first Google account that signs in with its address.

[ADR 0009](0009-google-alone-and-qr-requests.md) replaced the rest of this decision: activating the first browser, approving each new personal one, the email PIN at work and the recovery code.

## Trade-offs

A second provider or a password would be another way into the same notes, to build and to protect. Anyone without a Google account stays out of the pilot. Verify the [provider configuration and failure cases](../research/hosting.md#identity-and-browser-permissions) before inviting users.
