# MCP integrations

Reviewed 2026-12-20

**Decision.** Use Effect's MCP server for the [post-release integration](../product.md#where-to-resume). The transport, tools and authorization flows below are proposals to test.

**First experiment.** Start with one authenticated, revocable connection and a deliberately limited set of data and operations. Evaluate [Executor](https://executor.sh/docs/where-to-run) as a possible place to manage downstream tool access. Verify what it can enforce before depending on it. Pingo still checks the owner and the maximum allowed scope on every request. The [browser Session rules](../adr/0003-restricted-sessions.md) apply independently.

**Later extension.** Add separate grants and a permissions screen in Pingo only if the external workflow cannot meet a concrete need, such as revoking a single client's access without disconnecting the rest.

## Server options

Start with a Streamable HTTP endpoint at `/mcp` in the [Effect Worker](../adr/0002-effect-end-to-end-with-effect-ui.md). Keep the transport stateless. The [owner's Durable Object](../adr/0001-cloudflare-durable-object-sqlite.md) already holds the data and can enforce permissions on each operation.

- **Selected implementation.** [`McpServer.layerHttpRequestScoped`](https://effect.website/docs/v4/api/effect/ai/McpServer) from `effect/ai` runs each POST within the Worker request. Register a typed `Toolkit` once and supply the verified caller through router middleware on each request. The published API accepts sessionless protocols such as `2026-07-28`. The [guide on main](https://github.com/Effect-TS/effect/blob/main/packages/effect/MCP.md) also describes stateless support for older clients. Check the installed version against a real 2025 client before relying on that unstable API.
- **Use the official SDK if client compatibility blocks Effect.** [TypeScript SDK v2](https://github.com/modelcontextprotocol/typescript-sdk) is stable. Its [`createMcpHandler`](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/support-2026-07-28.md) from `@modelcontextprotocol/server` serves both 2026 and stateless 2025 requests. The [Fetch adapter](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/web-standard.md) needs explicit Host and Origin checks. Keep tool handlers thin and call the same Effect services.
- **For a Workers-specific adapter**, [`agents/mcp/server`](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/) wraps SDK v2 with Origin validation and authentication context. Match the SDK peer version exactly. Cloudflare has deprecated `McpAgent`. [MCP Lite](https://github.com/fiberplane/mcp-lite#protocol) has Workers and Effect Schema examples, but its documented revisions stop at `2025-06-18`.

## Deferred design for separate grants

[MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) requires validating the token's intended audience. Give each approved integration a separate, revocable grant tied to the owner, verified client, allowed operations, selected **Collections** and expiry. Derive the owner and grant from verified credentials. Recheck the current grant inside the owner's Durable Object on every call, including retries. Apply the [Restricted Session rules](../adr/0003-restricted-sessions.md) even when the owner has full access in a browser.

**Cloudflare options for future MCP deployments.** The [pilot login](../adr/0004-better-auth-d1.md) does not use Access. [Access managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/) handles login and discovery but forwards a browser-like identity assertion. Verify that two grants for the same person can be distinguished securely before relying on it. For explicit grant binding, [Workers OAuth Provider](https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/) lets the consent handler store a grant ID in `props` and exposes the verified client and scopes through `ctx.auth`. This adds [KV and a Service Binding](https://github.com/cloudflare/workers-oauth-provider). Keep managed OAuth disabled on endpoints serving their own OAuth challenges.

**Docker.** The [workerd image](https://github.com/cloudflare/workerd/blob/main/docker/README.md) can serve `cf build` output and persist Durable Objects on a volume. Test an external OAuth issuer with the [official SDK's Fetch helpers](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/authorization.md) for metadata and bearer challenges. Supply a token verifier and require the deployment's MCP audience. Keep the endpoint disabled until the issuer can bind credentials to individual grants.

## Tests if separate grants become necessary

1. Use synthetic data on Workers and single-host Docker. Connect one `2026-07-28` client and one `2025-11-25` client. Discover tools and repeat calls after a Worker restart without losing permissions.
2. Grant one client read access to a single **Collection**. Run `search_notes` and `read_note`. Filter before ranking and pagination. Verify that snippets, **Labels**, counts, cursors and direct ID lookups reveal nothing from the **Inbox**, another **Collection** or another owner. Move a **Note** out of scope and repeat.
3. Give a second client for the same owner separate capture permission. Require `capture_note` to specify an approved **Collection** and a capture ID. Retry with the same ID and verify one literal **Note**. Reject writes from the first client and requests with the wrong audience.
4. Revoke one grant while its token remains valid. Its next call must fail and the other client's permissions must remain unchanged.
