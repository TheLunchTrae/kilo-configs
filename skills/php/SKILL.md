---
name: php
description: Use when implementing, planning, or reviewing PHP, Laminas, or Mezzio code, especially types and comparisons, error handling, long-running workers, SQL, escaping, or middleware boundaries.
---

# PHP standards

These are idiomatic defaults and common pitfalls. Project conventions and the installed PHP, framework, and package
versions take precedence.

## Types and comparisons

- Use `declare(strict_types=1)`, typed properties, parameters, and returns in new code where project conventions allow.
- Represent nullability honestly. Use strict comparison for type-sensitive conditions.
- Pass `true` as the strict argument of `in_array` and `array_search` after validating and converting the needle
  to the haystack's type. For integers, use `filter_var($value, FILTER_VALIDATE_INT)`. A plain `(int)` cast turns
  `'abc'` into `0`.
- Avoid `empty()` where `'0'`, `0`, or an empty array is a valid value.
- Use constructor promotion, `readonly`, enums, and `match` only when supported by the target PHP version.
- Prefer explicit state and properties to unnecessary magic methods or dynamic fields.
- Prefer `DateTimeImmutable` to `DateTime`, so a shared date cannot change under its other holders.

## Errors and dependencies

- Do not hide failures with `@` suppression, empty catches, or broad fallbacks.
  Use the project's exception conventions and preserve useful failure context.
- Pass `JSON_THROW_ON_ERROR` in the flags argument, which is the fourth argument of `json_decode`, or check
  `json_last_error()`. Otherwise `json_decode` returns `null` and `json_encode` returns `false` without an error.
- Avoid `die` or `exit` in reusable library code.
- Inject service dependencies instead of constructing them inside business logic.
  Avoid global mutable state.
- Do not introduce dynamic includes for service discovery.
- Keep debug output such as `var_dump`, `print_r`, and `dd` out of production paths.

## Long-running processes

Queue workers and persistent runtimes, such as RoadRunner, Swoole, or FrankenPHP worker mode, keep static and
service state between requests and jobs. Reset per-request state, and do not cache request data in shared services.

## Boundary handling

- Use prepared statements or parameterized ORM queries for untrusted SQL values.
- Use framework-native HTML escaping with the encoding each output context needs.
- Prefer process APIs that separate executable and arguments.
  If a shell is required, validate arguments and quote them correctly; escaping alone does not prevent option injection.
- Do not expand untrusted keys into local variables with `extract` or related convenience patterns.
- Check upload validation, filesystem boundaries, session handling, and CSRF protection.
  Path prefix comparisons alone do not establish containment.

## Security-sensitive boundaries

For Laminas or Mezzio, preserve PSR-7/PSR-15 boundaries and the project's module, config provider, factory, route,
and middleware pipeline conventions. Validate with the existing InputFilter or form layer, and keep authentication,
session, and CSRF handling in established framework facilities.

Inspect credentials, cryptographic operations, request-controlled paths, dynamic inclusion, and raw output.
Use established password and cryptographic APIs, not custom schemes. Compare secrets with `hash_equals`.
Use `random_int` or `random_bytes` for security values, not `rand` or `mt_rand`.
Avoid `unserialize` on untrusted input and verify serialization settings at trust boundaries.
Check deprecated APIs against the target PHP version.
