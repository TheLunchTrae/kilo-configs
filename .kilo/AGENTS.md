# Kilo Code configuration maintenance

## Scope

This repository supplies reusable global Kilo Code configuration. Root `AGENTS.md` ships to every session.
Keep repository-only maintenance rules here; `.kilo/kilo.jsonc` loads this file through `instructions`.
The target is Kilo Code only. Do not maintain an OpenCode host or add fallback support for its configuration.
Do not move maintenance rules into global config.
Keep `README.md` to a brief personal-configuration description, except for required license notices.
Do not add a usage guide or store task reports, private conversations, or research dumps here.
Read affected source before editing. Follow root authorization, tool-selection, security, and verification rules.

## Kilo runtime

The configuration targets [Kilo 7.8.40](https://github.com/Kilo-Org/kilocode/releases/tag/v7.8.40).
Use Kilo configuration and state paths. Preserve published API identifiers that the current plugins require.

### Configuration paths

- The default installation is `~/.config/kilo/`. Keep the full repository layout together.
  Kilo reads `kilo.jsonc`, `tui.jsonc`, `AGENTS.md`, agents, commands, skills, and local plugins from that directory.
  The nested `.kilo/` directory contains maintenance rules only.
- `references.agent-references.path` uses the default installation's absolute home-relative path.
  Kilo resolves ordinary relative reference paths against the work project, not this configuration directory.
  For custom XDG or configuration directories, set this reference to the actual absolute directory.
- Local guards read `KILO_COMMENT_GUARD` and `KILO_SCRUB_ENV_ALLOW`. They do not read the retired OpenCode variables.
- Do not migrate or delete existing sessions, credentials, or bookmarks as part of setup.
- Preserve the Windows Git Bash path in `shell`. Other platforms must select an installed shell before use.

### Lunchbox plugin packages

Tool Inspector is the only Lunchbox plugin. It uses its Kilo package and does not read OpenCode directories or
`OPENCODE_*` variables. Model Profiles and Prompt Composer are retired: do not register them again.

- Kilo installs each npm plugin specifier once into `$XDG_CACHE_HOME/kilo/packages/<specifier>`
  (else `~/.cache/kilo/packages/`) and does not refresh it. The plugin cache refresh under Plugin contracts removes
  an outdated range install, so the next start installs the newest matching release.

### Native behavior and plugin limits

- The user works mainly through one top-level agent. `code` is the default primary agent.
  `agents/code.md` supplies its prompt. `kilo.jsonc` supplies its permissions through `agent.code.permission`.
  Keep `agent.code.mode` set to `primary` so Markdown merging preserves its routing.
  Kilo addresses `code` by name: it is the native default,
  the plan follow-up starts implementation in it, and `/review` fixes target it. Do not add a replacement primary.
- Native `plan` is the only other primary agent. The user selects it for large tasks. It writes
  `.kilo/plans/<timestamp>-<slug>.md` in a Git project, or a file under the Kilo data directory otherwise.
  Its follow-up hands the plan to `code` in a new or the same session.
  It delegates only to `explore`. `plan_enter` is a permission key in the pinned release, not a registered tool,
  so `code` cannot switch the user into plan mode.
- Keep the native `ask`, `debug`, and deprecated `orchestrator` modes disabled. `code` covers their work.
  `/review` can offer fixes in `debug` or `orchestrator`. Those options are unverified while the modes are disabled.
- Global `edit` is `ask`. Do not change it to a wildcard denial. Kilo appends a global denial after the native plan
  guard, which blocks plan files. Task children of a native agent also inherit denials, so `general` would lose its
  edit tools when `code` starts it. Kilo does not inherit `ask` rules into Task children.
- Give every agent an explicit `edit` rule: `allow` for writers and `deny` for read-only agents.
  Global `edit` and the read-only subagents also allow `*/AppData/Local/Temp/*`, the user's temporary folder on
  Windows, so they can write anywhere in it. The leading `*` also matches a `TEMP` path that names the user folder by
  its 8.3 short name. Kilo matches `edit` patterns against the path relative to the worktree, so absolute, `~`, and
  `$HOME` patterns miss it. Outside a Git repository the worktree is `/`, so a pattern that starts with `..` misses
  it too. The pattern also matches a project path that contains `/AppData/Local/Temp/`, such as a folder named `~`
  that a file tool creates from a `~/AppData/Local/Temp` path. Root `AGENTS.md` gives file tools absolute paths.
  An agent without one asks before each edit. Native `plan` keeps its own plan-file guard, which Kilo applies after
  the global rules, so `plan` cannot write in the temporary folder.
  Kilo applies global rules after the native `explore` deny-all, so `explore` needs its explicit `edit: { "*": deny }`.
  With that denial, Kilo turns off the file tools of `explore`, so a temporary-folder allow would have no effect.
  The experimental Scout flag adds `scout` and reference agents built the same way. If it is enabled, deny their edits.
- `web_search: true` supplies the native `websearch` tool for direct providers. Without it, Kilo supplies the tool
  only for its gateway providers or when a search provider flag is set. The tool sends queries to a hosted search
  service and follows the default `allow` rule.
- Keep provider/model identifiers, variants, and permission order unchanged.
  Direct `anthropic/` identifiers do not become Kilo Gateway identifiers.
  Account access and model availability require a separate user-side check.
  Every agent names an `anthropic/` model directly, so the Anthropic provider must be connected; there is no fallback.
- Kilo forcibly denies tools for `summary`, `compaction`, and `title`.
  Their retained `edit: { "*": ask }` settings express the source policy but do not override that native restriction.
  Kilo also enforces a read-only shell allowlist for `explore`.
- Set models natively with `model` and `variant`. Do not add `modelRef`, `models.jsonc`, or `{{include:...}}`;
  they were plugin contracts, not native Kilo features.
- Local server plugins use Kilo's published plugin API.
  Use the pinned `@kilocode/plugin` and `@kilocode/sdk` packages for local server and TUI integrations.
  Keep helper modules and auto-discovery placement intact.
- Config/context panels use shared TUI APIs, but source compatibility does not verify interactive
  rendering. Kilo and this workspace use different OpenTUI versions. Verify source activation on Kilo and report
  rendering checks separately. Npm-installed plugin behavior is outside this repository's test scope.
- Secret guards are heuristic defenses, not a sandbox. A plugin that fails to load provides no protection.

### Verification and upstream evidence

- Run native integration checks on the pinned Kilo release. Do not install OpenCode for regression coverage.
- Preserve the third-party test exclusion below. Do not load published Lunchbox plugins in repository fixtures.
- Configuration and discovery:
  [Kilo CLI](https://kilo.ai/docs/code-with-ai/platforms/cli),
  [plugins](https://kilo.ai/docs/automate/extending/plugins),
  [released reference resolution](https://github.com/Kilo-Org/kilocode/blob/v7.8.40/packages/opencode/src/kilocode/reference.ts),
  [released agent policy](https://github.com/Kilo-Org/kilocode/blob/v7.8.40/packages/opencode/src/kilocode/agent/index.ts).

## Configuration and prompts

- Native agent files own prompts, modes, colors, `model`, `variant`, and custom agent permissions.
  `kilo.jsonc` owns the main settings, built-in agent settings, models, and permissions, and the complete global
  permission block. Keep the shell default, its exceptions, and permanent approvals in that file.
  Keep personal JSON and JSONC configs free of explanatory code comments.
- Preserve provider/model choices unless explicitly requested. Inspect installed dependencies and current native
  behavior before changing runtime assumptions. Do not infer loading or permissions from JSON parsing alone.
- Preserve system edit approval, title/compaction `variant`, the global Task denial, ordered shell rules,
  and secret Read guards. Agent permissions append to global rules; the last matching rule wins.
- Keep object-valued permissions in object form across global defaults, JSON agent overrides, and agent frontmatter.
  Use `edit: { "*": allow }` in YAML to override `"edit": { "*": "ask" }`; do not use `edit: allow`.
- The global shell default is `allow`: `"*": "allow"` is the first `bash` rule. The rules after the default ask or deny
  for commands that agents are likely to run during normal work and that are hard to reverse, discard uncommitted
  work, change remote services, registries, or accounts, need elevated rights, or can expose secrets. The last match
  wins. Do not add rules for commands that agents run only when the user asks, such as account logins, registry
  ownership changes, reflog expiry, or `gh` deletes that the `gh` ask already covers. Root `AGENTS.md` Shell Safety
  still tells agents not to run them without approval.
  Add an allow only to narrow an earlier ask. Do not restate the default. Prefer simple prefixes such as
  `git push *` over flag variants, and use a command boundary for short names: `rm *` must not match `rmdir`.
  Kilo's built-in shell rules come before the global rules, so the default also overrides the built-in asks.
  `*.env*` and `printenv *` restore the built-in asks for environment-file reads and environment output. `*.env*`
  matches every command that contains `.env`: also `.env.example`, which the built-in rules allow, and `process.env`
  and `os.environ` in inline scripts.
  The native `explore` and `plan` agents append their read-only shell ceiling after the global rules, so the default
  does not reach them.
- Remote, account, and global configuration changes ask: `git push`, Git global options before `push` such as
  `git -C <dir> push`, `gh` commands other than the allowed ones, `docker push`, `terraform apply` and `destroy`,
  `npm config`, and `git config` with `--global` or `--system`, also for reads. The push rule for global options
  also asks for `git -C <dir> stash push`. `gh pr create` and `gh repo sync` can push, so `gh` writes ask like
  `git push`. The allowed `gh` commands are `--version` and `version`; `auth status`; `issue list`, `status`, and
  `view`; `label list`; `pr checkout`, `checks`, `diff`, `list`, `status`, and `view`; `release download`, `list`, and
  `view`; `repo clone` and `view`; `run download`, `list`, `view`, and `watch`; `search`; `workflow list` and `view`;
  and `api`. `gh auth status` asks again with `-t` or `--show-token`. `gh api` asks again for `-X`, `--method`, `-f`, `-F`, and `--input`. The `-f` rule also
  matches `--field`, `--raw-field`, and `-f` inside a path such as `contents/my-feature.md`. A `-X GET` read and a
  GraphQL query with `-f` also ask.
- Local Git work runs without approval: commits, amends, rebases, merges, stashes, branch creation and switches,
  and worktrees. These Git rules ask because they discard uncommitted work, remove references, or stage ignored
  files: `git checkout` with `--`, with an argument that contains `.` or ends in `/`, or with `-f` or `--force` and
  its abbreviations; `git switch` with `-f`, `--force`, `--force-create`, or `--discard-changes` and its
  abbreviations; `git restore`, except `git restore --staged` without `-W` or `--worktree`; `git rm` with `-f`, one
  letter before `f`, or `--force`; `git stash drop`; plain `git worktree remove`; Git global
  options before `reset --hard` or `clean`; and `git add` with `-f` or `--force`. The `.` rule matches `.`, `./src`,
  and file names with an extension. Branch names cannot start with `.`, but the rule also asks for names such as
  `release-1.2`. Not matched: `git checkout` paths without `.`, `--`, or a trailing `/`, such as
  `git checkout Makefile` and `git checkout HEAD src`; option groups such as `-qf`; `-p` and `--patch`; `-B`; and
  `git worktree add -B`, which also resets an existing branch.
  Root `AGENTS.md` tells agents to use `git switch` to change branches. Kilo ignores case on Windows, so a `-B` or
  `-C` rule would also ask for `-b` and `-c`. `git checkout -B` and `git switch -C` therefore run without approval
  and can reset an existing branch; its old commit stays in the reflog. On Windows, `-w` in a `git restore --staged`
  path and `-x` in a `gh api` path also ask.
  `git branch *` asks for options that delete, force, or overwrite a branch: `-d`, `-D`, `--delete` and its
  abbreviations, `-f`, `--forc` and `--force`, `-M`, and `-C`. The `--d` rule also asks for branch names that contain
  `--d`. Not matched: option groups such as `-qf`, `-mf`, `-rd`, `-qM`, and `-vqD`. Kilo ignores case on Windows,
  so `-m` and `-c` also ask there. `xargs` asks before it runs `git branch`.
- Deny `git reset --hard`, also after other arguments, `git clean`, `git stash clear`, `git tag -d` and
  `--delete`, forced worktree removal, `git filter-branch`, `git filter-repo`, `gh pr merge`, and `kubectl delete`.
  Deny package publishing: `npm publish` and `npm unpublish` with their `npm pu` and `npm unp` abbreviations,
  `pnpm publish`, `bun publish`, `yarn publish`, `yarn npm publish`, `cargo publish`, `cargo yank`, `dotnet nuget push`,
  `dotnet nuget delete`, `twine upload`, also through `python -m` and `python3 -m`, `uv publish`, `poetry publish`,
  `hatch publish`, `gem push`, `deno publish`, and `vsce publish`, also through `npx`, `pnpm`, `yarn`, and `bunx`.
  Not matched: options before the subcommand, such as `npm --registry <url> publish`.
- Shell edits and web requests, such as in-place `sed` and `awk`, `tee`, `touch`, `curl`, and `wget`, run without
  approval. They skip the `edit` rules and the comment guard. `tee`, `sed -i`, and redirections also skip the
  external-directory check, so writes to dotfiles and other repositories rely on root `AGENTS.md` Shell Safety.
  Not matched: `curl` and `wget` requests that change remote services, such as `curl -X DELETE`, and downloads piped
  into a shell. Root `AGENTS.md` Tool Selection prefers the native edit and web tools. Keep native tools available.
- File deletion: `rm` without options runs without approval. Its exceptions ask for unquoted options after a space, in
  any position, and for `$` or backtick expansions. Outside the temporary folder, `rm -rf` and `rm -fr` are denied.
  `find` asks for `-delete` and for `-exec` or `-execdir` that runs `rm`, and `xargs` asks before it runs `rm`. The
  `-exec` rule also asks for other text that contains `rm `, such as `-exec grep "form "`. `sudo` asks. PowerShell
  (`powershell` and `pwsh`) and `cmd` ask, because they can delete recursively without `rm`. `rimraf` asks, also
  through `npx`, `pnpm dlx`, and `bunx`.
  Kilo's shell permission patterns render `$'...'` as `_'...'`, so the `rm` exceptions miss it.
  In the temporary folder, `rm -rf`, `rm -r`, `rm -R`, `rm -f`, and `rm -d` run without approval for one path that
  starts with `~/AppData/Local/Temp/` or `/tmp/`. The allows name each option, because a pattern character for the
  option would also match a lone `-`, which Bash passes to `rm` as a file name, or a glob such as `-*`. The allows are
  anchored after the option, so an earlier path such as `build<<<~/AppData/Local/Temp/x` does not match them. The rules
  after those allows restore the usual ask or deny when the command also contains a space or tab, `$`, a backtick, a
  quote, `{`, `[`, `<`, `>`, `..`, `/./`, or `//`. These characters can add a second path, expand to another path, or
  redirect input or output. Kilo changes backslashes to `/` in patterns and commands before it matches them, so `/./`
  and `//` also catch escaped dots such as `.\./`, and `'` catches `$'...'`. `rm -fr` stays denied. Absolute paths, such
  as `C:/Users/...` or `/c/Users/...`, and `$TEMP` and `$TMP` paths get no allow, because a variable can be empty or
  hold another path. Kilo patterns cannot match a literal `*` or `?`, so the rules cannot block globs:
  `rm -rf ~/AppData/Local/Temp/*` empties the temporary folder, and before Bash 5.2 a glob such as `.*` also matches
  `..`. Git for Windows ships Bash 5.2. The rules match path text and do not follow links.
  The `~` allows assume that Git Bash's `HOME` is the user profile folder, which Kilo's external-directory check
  uses for `~`. If `HOME` names another folder, such as after `HOME=...;` earlier in the same command, a
  `~/AppData/Local/Temp/<name>` delete reaches that folder's `AppData/Local/Temp/<name>` without approval. Git Bash
  maps `/tmp` through its mount table instead, so root `AGENTS.md` writes shell paths with `/tmp`.
  Kilo's external-directory check skips expanded paths, ANSI-C strings, and leading globs. It treats `~+`, `~-`,
  `~user`, brace-expanded paths, and relative paths after a `cd` to an expanded directory as project paths. It allows
  Kilo's own temporary folder, `os.tmpdir()` plus `kilo`, and its tool-output directory without a prompt. It also
  allows discovered skill directories outside Kilo's configuration directories, such as `~/.agents/skills/<name>/`.
  Commands and edits in a sibling worktree such as `../topic` ask through this check.
  `git worktree add ../topic` and `git -C ../topic` do not. Agent Manager worktrees live in `.kilo/worktrees/` inside
  the project, so they do not ask either.
- Temporary folder: the global `external_directory` rule allows `*/AppData/Local/Temp/*`. Its leading `*` also
  matches the temporary folder of another user profile, which Windows file permissions normally protect. On Windows,
  Kilo converts a POSIX shell path that starts with `/` through `cygpath -w`, so a Git Bash `/tmp` path resolves to
  the temporary folder and needs no rule of its own. File tools resolve `/tmp` to `C:\tmp` on the current drive,
  which no rule allows.
  After the native `plan` and `explore` limits, Kilo applies only the global denials again, so both agents can read
  the temporary folder. `tests/temp-folder.native.ts` runs without `--auto`. It checks that every agent reads the
  temporary folder, that every writing agent writes anywhere in it, also through a short-name path, and that writes
  outside it still ask. `kilo run --agent` replaces a subagent with the default agent, so the test starts subagents
  through the `task` tool. `tests/native-modes.native.ts` checks that read-only agents write there but not in the
  project. `tests/clean-policy.native.ts` checks the temporary-folder `rm` rules and the forms that bypass them.
- Data loss outside Git asks: Docker prune commands, `docker volume rm` and `remove`, `docker compose down` and
  `docker-compose down` with `-v` or `--volumes`, `dotnet ef database drop`, Doctrine `:drop` commands,
  `prisma migrate reset`, `--force-reset`, `--accept-data-loss`, and `dropdb`. The Doctrine, Prisma, and option
  rules match anywhere in a command, such as `php bin/console doctrine:database:drop`, and so also ask for quoted
  text such as commit messages and search patterns. Not matched: Laravel `artisan migrate:fresh`, `migrate:reset`,
  and `db:wipe`, and `docker rm -v` and `docker compose rm -v`.
- These rules target ordinary commands, not obfuscation or wrappers. Not matched: options before a Git subcommand
  other than `push`, `reset --hard`, and `clean`; wrappers such as `command`, `env`, `bash -c`, and `sh -c`; and
  quoted, escaped, and brace-expanded options. Interpreters such as `node`, `python`, and `npx` run any code.
  Other cloud, container, and database commands run without approval, such as `aws s3 rm`, `kubectl apply`, and
  SQL that a database client runs. Root `AGENTS.md` Shell Safety lists the commands agents must not run without
  specific approval, and its authorization rules cover commits, pushes, and other externally visible actions.
  Agents run project scripts through the shell, so `shell.env` scrubbing covers them.
- Keep permissions minimal. Allow by default and add an ask or deny only for what agents are likely to try during
  normal work and the user wants to limit. Set each global rule to what most agents need, and give the other agents
  their own rule. Prefer a tool-prefix allow with explicit approval or denial exceptions when it needs fewer
  rules than an allowlist of subcommands. Put broad allows before their exceptions. Use a scoped allowlist when it
  needs fewer rules or the exceptions cannot express the required boundaries. Preserve task authorization and safety
  requirements. Add a rule only when it changes behavior; never restate a default or an inherited rule.
- Read-only agents inherit the global shell policy, so it lets them edit files and change local Git state through
  the shell. Their prompts forbid commands that change tracked files, Git state, or remote services. Reviewers and
  the planner can run existing tests and checks.
  Root `AGENTS.md` prefers the native `read`, `grep`, and `glob` tools for file reads, listings, and searches.
  Native read-only modes retain their stricter shell ceilings.
- The native `code` agent is the primary integrator. Planner/reviewers are read-only leaves that write only
  temporary files. Built-in general is an editing worker; explore retains native restrictions. Native `plan`
  delegates only to `explore`.
  Keep delegation exact and deny by default. No routes from reviewers to writers.
  Keep `subagent_depth` at one so a primary agent can start workers but workers cannot create another Task layer.
  `agent_manager` is a separate top-level session route, not a Task child. It is denied globally and asks for `code`.
  The read-only `agent_manager_models` tool is a separate permission and stays available.
  Verify transitive reachability and both routes without granting tools to make a check pass.
- Skills are native `skills/<name>/SKILL.md` files with discoverable descriptions. Load stack guidance only for
  relevant work. Do not recreate language personas, automatic stage fan-out, or universal response envelopes.
- Shared implementation and review guidance is written directly into each agent and skill body that uses it:
  implementation guidance in `agents/code.md` and `skills/verification-tests/SKILL.md`, and reviewer standards,
  review target, and review criteria in both reviewer agents and `skills/test-audit/SKILL.md`.
  Keep these copies consistent when one changes.
  Conditional references remain under the hidden `agent-references` reference in `references/agent/`.
  Keep a reference only for guidance that is read rarely. Guidance that every agent needs lives in root `AGENTS.md`,
  such as Coding Standards. Guidance with one main consumer lives in that prompt, such as delegation and completion in
  the primary agent. The `delivery` skill carries its own short copy of the completion checks.
  A procedure with a clear trigger and several consumers is a skill, such as `testing-standards`.
  Verify moved-file consumers during migrations; hidden visibility grants no permission.
- Keep required references with standalone skills. Skills cannot override role or authorization limits.
- Kilo loads global instructions for task sessions; children do not inherit parent role prompts.
  Built-ins without authored prompts must retain native fallback prompts.
- Keep utility commands in the selected role. `/test-audit` explicitly invokes a fresh reviewer subtask.
  Preserve `$ARGUMENTS`, the native `/resume` selector, and `/resume-work` handoff behavior.
- Register Tool Inspector once, in the TUI list only; it has no server entrypoint.
  Kilo installs npm plugins from these lists; do not add them to `package.json`.
  Keep runtime metadata out of provider request options; do not add plugin-only agent keys.
  Do not add compatibility layers for removed roles.
- Restart the server after editing prompts or native files. Existing sessions may retain model selections.
- `/tools` is read-only. It omits MCP tools, and its agent access lists omit hidden agents such as `compaction`
  and `title`.
- Keep the GitHub MCP typed and disabled without credential interpolation. Do not inspect secrets for verification.
  The Playwright MCP is enabled with its `devtools`, `network`, `pdf`, `storage`, `testing`, and `vision`
  capabilities, and its tools run without approval. `storage` tools read and set cookies and web storage in the
  Playwright browser profile. MCP tools are denied globally, so other agents are not offered them. `code` runs
  Playwright tools without approval and asks before GitHub tools. The explicit Playwright denial matters for native
  `plan`: `kilo debug agent plan` resolves its Playwright rule to deny, but without the global rule `kilo run`
  offers it the tool. `tests/mcp-access.native.ts` checks each agent's MCP tools with local stand-in servers.

## Plugin tooling

Keep local plugin entrypoints in `plugins/` unless a documented loader or runtime constraint requires another location.
Keep shared helper modules outside auto-discovered plugin directories so their exports are not treated as plugins.
Document placement exceptions in source or these maintenance notes. Verify native discovery before moving or
registering entrypoints, and do not register an auto-discovered entrypoint again.

Run `npm ci` before editing plugins/extensions. Use workspace TypeScript and preserve compiler/OpenTUI JSX settings.
The DOM library supports Solid declarations; runtime ESLint globals remain limited to Node.js.
Keep npm, pinned dependencies, loader-required exports, and Promise-returning hooks. Explain narrow lint suppressions.

| Command | Purpose |
| --- | --- |
| `npm run lint:fix` | Apply ESLint fixes. |
| `npm run format` | Format plugin/extension code, tests, and tooling configuration. |
| `npm run check` | Type check, strict lint, formatting check, and unit tests. |
| `npm run test:native` | Install pinned Kilo and check local integrations with isolated synthetic fixtures. |
| `npm run test:kilo` | Run the same Kilo native integration suite. |
| `npm run test:render` | Render the value view with Bun. |

After changing code, tests, or JSON or JSONC files, run `npm run lint:fix`, then `npm run format`, then
`npm run check`.

Use Node 22.18 or newer. Rendered view tests need Bun on PATH.
Kilo native installation supports x64 Linux/Windows. Source TUI activation needs Linux `script`; report other skips.
Set `npm_config_cache` to a writable task-local directory when necessary.

Test only what lives in this repository: `plugins/`, `extensions/`, their native loading, and `kilo.jsonc` policy.
Never test npm-installed or other third-party plugins here, including Tool Inspector.
Do not add unit or native tests that load, configure, or assert their behavior,
and do not install them as dependencies to make such tests possible.
Their behavior belongs in their owning repositories. Native fixtures load only local plugins and extensions.
Do not add unit or native snapshot assertions for personal config shapes, fixed agent names/counts, model inventories,
or exact permission maps. Use ad hoc reference and permission inspection during migrations.
Report native loading separately from model-assisted execution.
Do not send paid provider requests or use real credentials in test fixtures.

The native runner verifies the published pinned release and uses fresh temporary state. Registry/installation
failures stop the run; do not silently fall back to a cached binary. Report unavailable checks and preexisting failures.

## Plugin contracts

Read `plugins/block-secrets.ts`, `extensions/security/secret-paths.ts`, and their tests before modifying them.
Preserve path keys `filePath`, `file_path`, and `path`; `pattern` is a path only for glob. Match case-insensitively
and normalize backslashes. A complete `secrets` segment overrides template basenames. Reject calls even when the error
toast fails. Keep denial diagnostics accurate.
Bash token checks are heuristic; expansion, aliases, symlinks, and parent-directory searches limit protection.
Bash words split at whitespace and control operators, and the text after the first few and the last `:` or `=` is
also checked, so Git `rev:path` reads such as `git show HEAD:.env` are denied. Keep that bound; checking every suffix
of a long word takes quadratic time. Blob ids, globs, brace expansion, archives, and paths inside interpreter code
such as `python3 -c "open('.env')"` or `node -e` still bypass the check.
`plugins/scrub-secrets.ts` blanks variables only for session shell calls; keep terminal panels unscrubbed.
It also drops hunk lines and binary patch data of denied paths from diff output. Keep hunk header counts and the
non-hunk-line check as the hunk end, so a cut or combined hunk cannot hide the next `diff ` header. A denied hunk
fails closed: lines after it drop until a new file, commit, or hunk header. Not redacted: `--graph`, indented,
line-numbered, or JSON-escaped patches, normal-format `diff` output, hunks without a file header, and header-less
patches after a hunk whose counts are too large.
Use synthetic credential-shaped values in its tests.
Do not describe the plugin as a sandbox.

`plugins/comment-guard.ts` blocks edit, write, and apply_patch calls whose added comment lines reference the
conversation, prompt, requests, or earlier iterations. It checks added line, block, trailing, and Python docstring
comments in code files, not strings, code, or prose files. Keep its phrase list narrow to avoid false positives.
`KILO_COMMENT_GUARD=all` blocks every new non-directive comment, `off` disables the guard, and any other value
blocks only leaks. Comment detection is heuristic, not a parser.

`plugins/plugin-cache-refresh.ts` works around Kilo caching each npm plugin spec in
`<XDG cache>/kilo/packages/<name>@<spec>` with no expiry, so a dist-tag such as `@latest` or a range such as `^0.3.2`
keeps its first install. The Tool Inspector range above therefore needs this plugin to pick up releases.
Once per process, in the background, it checks each cached tag or range install against the registry.
A range resolves as npm-pick-manifest does: `latest` when it satisfies the range and is published, not deprecated,
and compatible with the running Node version; otherwise the best-ranked satisfying version.
Bare specs are cached as `@latest` and are covered. Exact versions, Git, and alias specs are left alone.
On Windows, ranges with `<`, `>`, `|`, or `*` are stored under replaced names and are not checked.
`semver` is a runtime dependency for range matching; `extensions/plugin-cache/semver.d.ts` declares its types.
About 3 seconds after startup, it removes outdated entries and shows a toast asking for a restart. The delay keeps
removal out of the TUI's own plugin loading. A reload reinstalls the files but keeps the loaded modules, so only a
restart loads the new versions. The process hosting the server, such as the Kilo daemon, needs a restart too.
Removal while running is safe only for plugins that import all their code at load and read no files from their
package folder later. Tool Inspector meets this; check any other plugin before using a tag or range for it.
Removal skips an entry whose installed version changed since the check, and renames an entry before deleting it.
Registry settings come only from `~/.npmrc`, the file these machines use: `registry`, `@scope:registry`, and
per-registry `_authToken` or `_auth`. Credentials go only to their matching registry, without following redirects.
Registry failures keep the cache. Custom CA settings such as `cafile` are not read.
Shared logic lives in `extensions/plugin-cache/` because the loader calls every function export of a `plugins/` file
as a plugin. The implementation matches the opencode-configs copy except for the cache path and product names.

Session tools live in `extensions/session-tools/` with shared UI helpers outside auto-discovered plugin directories.
Their TUI-only entrypoints are registered in `tui.jsonc` and stay outside server plugin auto-discovery.
Keep config/context views read-only and preserve evidence limits. Session Bookmarks is retired.
Leave existing bookmark data untouched. Do not add workflow-stage tracking to these panels.

## Documentation and third-party material

Read `@agent-references/asd-ste100.md`; apply repository rules first. Use LF, readable Markdown, and 120-character
lines except indivisible URLs or literals. Preserve code, paths, identifiers, uncertainty, and requirement strength.
Use two spaces for YAML indentation. Keep skill bodies concise without weakening safeguards.

Before adapting third-party text, inspect the source and license. Required notices belong in `notices/` with covered
files identified in the README. Keep the root license separate and include notices with standalone distributions.
Do not add licenses merely for general ideas or independently authored guidance.
Text that the user wrote is not third-party text, also when it is copied from another of the user's repositories.
Apply the rules above to third-party text in the user's repositories too.
