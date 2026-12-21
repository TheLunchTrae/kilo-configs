---
name: test-first
description: Observe a meaningful failing test, implement a bounded behavior change, and verify the result.
---

# Test-first change

Use this for a behavior fix or feature that has a test seam. Load `testing-standards` before you choose or write the
test. Use `end-to-end-tests` when the journey needs the real application path, and share one coverage design between
the two. When I or the project limit verification, read `@agent-references/verification-scope.md`: report excluded
red/green checks as `SKIP` and continue the approved work. An execution-only exclusion still allows writing the test.

1. Inspect the code and the configured test command. Record existing failures first.
2. Define the acceptance examples independently of the implementation you have in mind.
3. Add the smallest meaningful test and run it against the unchanged code.
4. Observe the intended failure, and record the command, working directory, and diagnostic. A syntax error, missing
   dependency, timeout, or zero collected tests is not a valid red result.
5. Make the smallest coherent change.
6. Run the same test to green, then the adjacent regression checks.
7. Simplify within scope, and rerun the affected checks.

Keep the test's expectation independent of the patch. Don't weaken or rewrite an assertion to make the patch pass; if
the requirement really changed, bring the new expectation to me for review. Don't reconstruct a failure you never
observed or use a failed infrastructure check as proof.

For a pure refactor, pin the current behavior with characterization tests; green-to-green is correct. For a
documentation-only change, use structural checks instead of inventing a unit test. If required execution is
unavailable and not excluded, report `BLOCKED` with the missing dependency or environment. Don't install new tooling
or touch production data to get a green result, and stop retrying when no new evidence supports another attempt.

Return the diff, the observed red and green evidence, regression results, and remaining limits.
