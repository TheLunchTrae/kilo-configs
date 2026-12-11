---
name: go
description: Use when implementing, planning, or reviewing Go code, especially goroutine lifetime, cancellation, channels, error values, slices, and resource ownership.
---

# Go standards

Idiomatic defaults and common pitfalls. Project conventions and the `go` version in `go.mod` take precedence;
several behaviors below depend on that version.

## Errors and context

- Check returned errors. Use wrapping context when it adds information for the caller.
  Use `%w` when callers need to inspect the underlying error with `errors.Is` or `errors.As`.
- Return a literal `nil` error, not a typed nil pointer. An interface that holds a nil pointer is not nil.
- Reserve panic for exceptional programmer errors, not normal recoverable failures.
- Pass `context.Context` explicitly, normally as the first argument, for operations that support cancellation.
  Propagate it to downstream work. Do not store it in a struct or add an unused context parameter.
- Prefer early returns to nested error ladders.
- Defer cleanup after successful resource acquisition. Check cleanup errors when they affect the operation's result.
- Deferred calls run when the function returns, not at the end of a loop iteration. Move per-iteration cleanup
  into a helper function.

## Concurrency and resources

- Give every goroutine a bounded lifetime and a shutdown path.
- Bound concurrent work with the project's existing mechanism.
  Use `errgroup` only if the dependency is available, or suitable standard-library primitives.
- Define channel ownership and closure rules. Handle closed receives where needed.
- Protect shared mutable state. Check lock release on every path and avoid channel or lock deadlocks.
- From Go 1.22, each loop iteration declares a new variable. Do not add `v := v` copies or report capture bugs
  in modules at that version or later.
- From Go 1.23, unreferenced timers, including `time.After` channels, are garbage-collected without `Stop`.
  Do not report them as leaks in modules at that version or later.
- Do not introduce package-level mutable state without a clear lifetime and synchronization model.

## Slices and HTTP

- Appending to a slice that shares a backing array can overwrite the other slice's elements. Copy, or use a full
  slice expression, when ownership is shared.
- Close the response body after each successful HTTP request. `http.DefaultClient` has no timeout; set one for
  outbound calls.

## Interfaces and idioms

Prefer concrete results when the type is known. Keep interfaces small and define them near their consumers.
Use useful zero values where practical. Avoid unnecessary `init` side effects and speculative interfaces.

## Security-sensitive boundaries

Inspect credentials, crypto, SQL, process arguments, filesystem paths, and untrusted decoding.
Use parameterized queries and safe process argument APIs, and check option injection.
Path validation must respect directory boundaries and relevant symlink behavior; a string prefix alone is insufficient.
Check TLS configuration, unsafe operations, and data races in the affected path.
