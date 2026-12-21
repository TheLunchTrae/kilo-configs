---
name: verify
description: Run configured checks and report source-linked PASS, FAIL, BLOCKED, or SKIP evidence without fixes.
---

# Verify

Run the project's configured checks and report what they show.
Don't edit application code or apply fixes here;
report a formatting or fixable lint failure as an action item to run the fix command.
Commands can produce their normal build artifacts.
When I or the project limit verification,
read `@agent-references/verification-scope.md` first and apply it to every step.
When all agent verification is excluded, report that and stop.

1. Find the checks in the project instructions, manifests, and scripts, and confirm the installed toolchain.
2. Record the source state and working directory, including uncommitted and untracked changes,
   because HEAD alone doesn't identify them.
3. Run the smallest relevant acceptance check first,
   then the configured type, lint, unit, integration, and build checks in scope, in the project's order.
   Independent read-only checks can run in parallel.
4. Bound each command. Report timeouts and missing access instead of retrying.
5. Record each command, its status and exit code, and useful evidence such as a test count or an artifact path.
6. Check coverage only where the project configures it, against the project's own policy.
7. Report CI separately. Local checks don't prove CI success, native configuration loading, or UX behavior.
8. Treat results as stale when source, dependencies, generated inputs, or configuration change.

Existing verification suites prove only the contracts they exercise.
Map the changed behavior to actual assertions,
and report coverage gaps for a separate `verification-tests` assignment instead of writing tests here.
Changed requirements need reviewed expectations before tests can verify them.

## Results

| Status | Meaning |
| --- | --- |
| PASS | The check ran on the stated source state and satisfied its actual acceptance conditions. |
| FAIL | The check ran and found a relevant failure. Distinguish pre-existing failures from regressions. |
| BLOCKED | A required check could not finish because environment, permission, or access is missing. |
| SKIP | The check does not apply, is not configured, or is explicitly excluded. State why. This is not a pass. |

For an exclusion, name its source and the scope it leaves unverified,
and apply accepted conditional exclusions without asking again.
A zero exit status with no tests collected proves nothing.
Don't invent a runner, install packages to hide missing configuration, suppress warnings, or weaken assertions.
Keep earlier attempts and failures in the report.
Task status says whether the assignment is complete, not whether the checks passed.
