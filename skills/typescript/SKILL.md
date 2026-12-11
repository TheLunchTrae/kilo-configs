---
name: typescript
description: Use when implementing, planning, or reviewing TypeScript, JavaScript, React, or Node.js code, especially runtime validation, async ownership, error handling, or component boundaries.
---

# TypeScript and JavaScript standards

Idiomatic defaults and common pitfalls. Project conventions and the installed language, runtime, and framework
versions take precedence.

## Types and contracts

- Prefer `unknown` with narrowing to an `any` escape hatch. Treat caught errors as `unknown` and narrow them before
  reading properties.
- Validate data at trust boundaries. Use the project's schema library when available.
  A cast such as `JSON.parse(raw) as Config` does not validate the data.
- Use discriminated unions where they make states or results explicit.
- Avoid non-null assertions that hide an unverified assumption.
- Use `const`, strict equality, type-only imports, and `satisfies` where supported and consistent with the project.
- Use `??` for defaults when `0`, `''`, or `false` is a valid value; `||` replaces those values too.
- Use the project's logger in production paths.

## Async behavior

- Give each promise an explicit owner: await it, return it, or handle its completion and rejection.
  `void` marks an intentional discard but does not handle a rejected promise.
- Run independent work concurrently when resource limits and ordering allow it.
  Use sequential awaits when operations depend on one another.
- Avoid `forEach(async ...)` when the caller needs completion or failure results.
- Preserve error context at a useful boundary. Do not swallow failures with an empty catch or log-only fallback.
- Check parsing and other fallible operations against their callers' failure contracts.
- `fetch` resolves for HTTP error statuses. Check `response.ok` or the status before using the body.
- Pass an `AbortSignal` to cancellable work, and abort it when the caller stops waiting or a timeout expires.
- In Node.js server code, avoid synchronous filesystem, crypto, and child-process APIs on request paths.
  They block the event loop.

## React boundaries

When React is present, check hooks ordering, dependency arrays, stale closures, and stable keys for reorderable lists.
For frameworks with Server and Client Components, keep hooks and browser APIs within the correct boundary.
Do not move an entire tree to the client to hide a boundary error.
Use effects for external synchronization; compute derived values during render.
Memoize only for measured cost or required identity stability. Inspect parent components and installed state,
data, and framework libraries before choosing patterns. Use existing accessible queries and journey tests.

## Security-sensitive boundaries

Inspect credentials, cookies, cryptographic material, user-controlled HTML, SQL, shell arguments, and filesystem paths.
Check especially `eval`, `new Function`, dynamic loading, unsafe object merges, and prototype pollution.
Use context-appropriate validation and output encoding. Use text rendering when HTML is not required.
A typed value alone does not establish that untrusted input is safe.
