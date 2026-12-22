# Separate personal sign-in, work access and recovery

Use [Better Auth with D1](0004-better-auth-d1.md) for all three flows. The [browser approval rules](0003-restricted-sessions.md) determine which data a signed-in browser can access.

- **Personal access.** Use Google as the only personal sign-in provider during the invite-only pilot. Enforce invitations on the server. Activate the first personal browser explicitly. A subsequent Google sign-in on a new browser requires approval from a trusted browser. Both show the same two digits, and the request expires after 10 minutes.
- **Work access.** Send a one-time PIN to the email address of an existing account. Require approval from a trusted personal browser for the requested browser, **Collections** and expiry. A PIN alone grants no access to notes or account administration. The managed browser needs neither passkeys nor a personal Google session. Defer QR sign-in.
- **Loss of all trusted browsers.** Issue a single-use recovery code during initial activation and ask the owner to store it separately. Require both the linked Google identity and that code to replace the last trusted browser. Revoke prior sessions and grants, close live connections and issue a replacement code. Prevent concurrent reuse. Losing every trusted browser and the code prevents self-service recovery.

## Trade-offs

A personal Google login on a managed computer would expose more of the owner's account there. The PIN adds email delivery to the deployment. A second message to the same Gmail account would allow mailbox access alone to restore full trust. The recovery code adds a one-time storage task for each owner. Verify the [provider configuration and failure cases](../research/hosting.md#identity-and-browser-permissions) before inviting users.
