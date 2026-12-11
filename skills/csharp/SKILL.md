---
name: csharp
description: Use when implementing, planning, or reviewing C# and .NET code, especially async and cancellation, nullability, disposal, dependency injection lifetimes, EF Core contexts, or security boundaries.
---

# C# and .NET standards

These are idiomatic defaults and common pitfalls. Project conventions and the installed language, framework, and
package versions take precedence. Use newer language features only when the language version supports them and
the codebase already uses them.

## Async and cancellation

- Prefer async end to end. Examine blocking waits such as `.Result`, `.Wait()`, and `.GetAwaiter().GetResult()`
  for deadlocks, thread starvation, and broken request lifetimes.
- Do not wrap synchronous work in `Task.Run` to make server code look asynchronous.
- Reserve `async void` for required event-handler contracts.
- Propagate `CancellationToken` through cancellable or long-running work, normally as the last parameter.
- Do not add `ConfigureAwait(false)` throughout application code. ASP.NET Core request code, such as controllers,
  minimal APIs, Razor Pages, and middleware, has no synchronization context. Blazor components and UI applications
  have one, so keep continuations that touch component or UI state on it. Libraries follow their own policy.

## Nullability and contracts

- Use honest nullable annotations and validate public or untrusted inputs.
  Use guard APIs supported by the project's target framework.
- Do not hide a possible null with `!` without a verified invariant.
- Prefer pattern matching or checked conversion when runtime types are uncertain.
- Address nullable warnings in the affected code without suppressing an underlying bug.

## Dependency injection and lifetimes

- A service must not depend on a shorter-lived service. For example, a singleton must not capture a scoped
  `DbContext`.
- Hosted services are singletons. Create a scope with `IServiceScopeFactory` for each unit of work.
- Work that outlives a request, such as a fire-and-forget task, must not use request-scoped services or
  `HttpContext`. Give it its own scope and copy the values it needs.
- Do not dispose services that the container injected. The container owns their lifetime.
- Reuse `HttpClient` through `IHttpClientFactory`, or a long-lived instance with
  `SocketsHttpHandler.PooledConnectionLifetime` set so that it sees DNS changes. Creating and disposing one per
  request can exhaust sockets.

## EF Core

- A `DbContext` is not thread-safe. Do not run concurrent operations on one context, such as `Task.WhenAll` over
  queries that share it. Await each operation in turn, or give parallel work its own context from
  `IDbContextFactory` and dispose that context when the work ends.
- Choose `IEnumerable` versus `IQueryable` deliberately. Check repeated enumeration and accidental client-side work.

## Resources and idioms

- Use `using` or `await using` for owned disposable resources.
- Catch exceptions where the code can recover or add useful context. Avoid empty or overly broad catches.
- Check mutable static state for thread safety.
- Pass `ILogger` message templates with named placeholders, not interpolated strings, so logs stay structured.
- Pass `StringComparison` explicitly when comparing identifiers, keys, and protocol text. Several string APIs
  compare by the current culture by default.

## Security-sensitive boundaries

Inspect credentials, crypto, SQL, process arguments, filesystem paths, and deserialization.
Use parameterized queries and established cryptographic APIs.
Avoid unsafe deserialization, including `BinaryFormatter` and unsafe JSON.NET `TypeNameHandling`.
Check CSRF protection where the authentication mechanism requires it.
Path validation must respect directory boundaries and relevant symlink behavior; a string prefix alone is insufficient.
