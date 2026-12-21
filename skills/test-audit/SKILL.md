---
name: test-audit
description: Audit existing test suites for useful coverage, duplication, misleading assertions, and unnecessary test support. Use for a scoped suite assessment or approved test cleanup, including unchanged tests.
---

# Audit an existing test suite

The goal is a suite that catches real regressions at a reasonable maintenance cost. Load `testing-standards` and the
repository's instructions first. An audit is read-only unless the approved scope includes cleanup.

## Establish the scope

Resolve the requested suite, capability, package, or repository. Suite audits include unchanged tests.
Without scope, inventory suites and propose bounded batches. Do not silently sample convenient files or claim
completeness from a sample.

Read test configuration, CI selection, setup, fixtures, relevant production entry points, and existing test commands.
Identify tests that run in each relevant environment. Record source state and inspected scope.
Use permitted existing commands for baseline evidence.

## Assess coverage and candidates

Trace candidate assertions through claimed production behavior. Inspect callers, sibling paths, relevant dependency
contracts, overlapping tests, and available history before judging value. Separate evidence from missing history
or uncertain external consumers.

Classify each assessed candidate as retain, consolidate, rewrite, remove, or uncertain, with reasons.
Report important coverage gaps, incorrect test boundaries, and misleading pass conditions.
Optimize confidence and maintenance effort. Do not use a deletion quota or assume that passing tests are useful.

Before recommending a removal or loss of coverage, record:

- The exact test location, claimed contract, and failure its assertions can detect.
- The source of the expected behavior and relevant history, or the limits of available evidence.
- Existing assertions that will still detect that failure, or evidence that the contract is obsolete.
- Production and external consumers of any support code proposed for removal, including dynamic usage risks.
- The proposed change, coverage impact, risk, and focused validation command.

Preserve candidates with missing evidence as uncertain; report the bounded investigation needed.
Shared line execution alone does not make tests redundant.
Keep independently useful compatibility, security, release, storage, and other contracts under the shared standards.
A failing retained contract may reveal a product defect. Report it; do not delete the test to restore green.

## Propose or perform a coherent change

Return findings before edits. Group related changes around one behavior or owning component.
Before rewrites or consolidation remove old proof, identify required assertions and demonstrate replacement coverage.
Preserve uncertainty and risks for the user's reviewed cleanup decision.

Implement only when the role permits edits and reviewed approval covers target files and removals. Reuse same-scope
authorization. Preserve approval requirements for public interfaces and uncertain external consumers.
A test's sole local reference does not prove a production export is unused.
Remove unnecessary helpers or runtime hooks only after their lack of real consumers is established.
Avoid introducing replacement wrappers or tests that reproduce the same weak evidence.

Do not edit a checkout while its tests run. Run available affected tests before and after approved changes.
When replacing static assertions, check sibling coverage and actual executable behavior.
Use `verify` for results and limits. A passing reduced suite alone does not prove that removed coverage was redundant.
Report any unavailable validation without claiming that the cleanup is verified.

## Return the assessment

Report candidate decisions, evidence, coverage gaps, and uncertainty. For cleanup, include changes and verification.
Separate inspected scope from unassessed suites. Report valuable apparent false positives, preserved contracts,
test-support changes, executed checks, and necessary follow-up.
Keep plans and execution logs in conversation or an authorized task location.

## Assessment guidance

The reviewer standards, review target, and severity rules below apply while you assess the requested suite. Their
read-only rules don't apply to approved cleanup, which still needs an editing role and my approval.

### Reviewer standards

- Don't edit project files or apply fixes, and don't run commands that change tracked files, Git state, or remote
  services, because other agents share the worktree. You can write temporary files, such as scripts, in the temporary
  folder that `AGENTS.md` names.
- You can run existing tests and checks to confirm or refute a suspected defect. Skip checks that rewrite tracked
  files, such as a formatter in write mode or a snapshot update. Don't write tests, install tools, or repair failures.
- A claim about behavior needs a file and a line as evidence. Say which commands you ran and what they showed; treat
  results that someone else supplied as supplied, not as your own.
- If a bug is part of a pattern, say so, so that every case gets fixed.
- Skip lockfiles, generated code, and anything that CI or a linter already checks. Style and naming findings are LOW;
  report five of those at most.
- A review with no findings is a valid result. Don't invent issues to fill the report.
- For a diff, focus on the changed material and use the surrounding code as context. For an explicit file or suite
  audit, assess the whole requested scope. Report problems outside the scope only when they are critical security
  issues.
- Use the project's and the language's conventions for style; the global Code section is the fallback. Load the stack
  skills that match the reviewed code, and `testing-standards` when you assess tests. Use `test-audit` for an explicit
  suite audit.
- Don't delegate, approve implementation, or authorize shipping.

### Review target

Use the target from the assignment. If it is ambiguous and no default is given, say what is missing before you
review. Don't substitute a different target, and don't treat a missing commit or ref as an empty diff.

| Target | What to inspect |
| --- | --- |
| Branch, PR, or merge request | Changes since the merge base, such as `git diff target...HEAD`. Say if the target ref may be stale. |
| Staged | `git diff --cached`. |
| Local | `git diff HEAD` and `git status --short`. Read relevant untracked files separately. |
| File path or glob | The named files. Say whether you reviewed complete files or only their changes. |
| Suite or capability audit | Unchanged tests too, with their production boundaries. Use `test-audit`. |

State the revision or working-tree state you reviewed. Respect explicit file restrictions, and don't read secret files
as review material.

### Severity and verdict

| Severity | Impact |
| --- | --- |
| CRITICAL | Security vulnerability, data loss or corruption, complete feature breakage, or unblocked production incident risk. |
| HIGH | Significant bug, likely failure-path error, contract mismatch, race condition, or noticeable user-facing defect. |
| MEDIUM | Unhandled edge case, fragile assumption, inconsistent pattern, missing unlikely-input validation, or technical debt. |
| LOW | Minor naming, style, readability, redundancy, or optional improvement. |

Assign severity from the actual impact. The verdict is `BLOCKED` for any CRITICAL or HIGH finding, `NOT ASSESSED` when
part of the required scope stays unreviewed, and `PASSED` otherwise. A passed review doesn't prove unrun checks,
authorize shipping, or replace another required review. Missing or failing checks don't stop a manual review; record
their status and how they affect your findings.

Report each finding with its location, evidence, impact, and a concrete fix, then the verdict and anything you
couldn't assess. Report a critical security defect as soon as you confirm it, and mark the scope you haven't finished.
