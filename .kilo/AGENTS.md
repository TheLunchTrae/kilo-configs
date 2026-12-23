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

The configuration targets [Kilo 7.10.0](https://github.com/Kilo-Org/kilocode/releases/tag/v7.10.0).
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

Tool Inspector is the only Lunchbox plugin.
It uses its Kilo package and does not read OpenCode directories or `OPENCODE_*` variables.
Model Profiles and Prompt Composer are retired: do not register them again.
Tool Inspector 1.2 is built for Kilo 7.9.x, and `/tools` also works on Kilo 7.10.0.
Keep its `tui.jsonc` range on one minor, and update it when a release targets the pinned Kilo minor.

- Kilo installs each npm plugin specifier once into `$XDG_CACHE_HOME/kilo/packages/<specifier>`
  (else `~/.cache/kilo/packages/`) and does not refresh it.
  The plugin cache refresh under Plugin contracts removes an outdated range install,
  so the next start installs the newest matching release.

### Native behavior and plugin limits

- The user works mainly through one top-level agent. `code` is the default primary agent.
  `agents/code.md` supplies its prompt. `kilo.jsonc` supplies its permissions through `agent.code.permission`.
  Keep `agent.code.mode` set to `primary` so Markdown merging preserves its routing.
  Kilo addresses `code` by name:
  it is the native default, the plan follow-up starts implementation in it, and `/review` fixes target it.
  Do not add a replacement primary.
- Native `plan` is the only other primary agent. The user selects it for large tasks.
  It writes `.kilo/plans/<timestamp>-<slug>.md` in a Git project, or a file under the Kilo data directory otherwise.
  Its follow-up hands the plan to `code` in a new or the same session. It delegates only to `explore`.
  `plan_enter` is a permission key in the pinned release, not a registered tool,
  so `code` cannot switch the user into plan mode.
- Keep the native `ask`, `debug`, and deprecated `orchestrator` modes disabled. `code` covers their work.
  `/review` can offer fixes in `debug` or `orchestrator`. Those options are unverified while the modes are disabled.
- Global `edit` is `ask`. Do not change it to a wildcard denial.
  Kilo appends a global denial after the native plan guard, which blocks plan files.
  Task children of a native agent also inherit denials, so `general` would lose its edit tools when `code` starts it.
  Kilo does not inherit `ask` rules into Task children.
- Give every agent an explicit `edit` rule: `allow` for writers and `deny` for read-only agents.
  Global `edit` and the read-only subagents also allow `*/AppData/Local/Temp/*`, the user's temporary folder on Windows,
  so they can write anywhere in it.
  The leading `*` also matches a `TEMP` path that names the user folder by its 8.3 short name.
  Kilo matches `edit` patterns against the path relative to the worktree,
  so absolute, `~`, and `$HOME` patterns miss it.
  Outside a Git repository the worktree is `/`, so a pattern that starts with `..` misses it too.
  The pattern also matches a project path that contains `/AppData/Local/Temp/`,
  such as a folder named `~` that a file tool creates from a `~/AppData/Local/Temp` path.
  Root `AGENTS.md` gives file tools absolute paths. An agent without one asks before each edit.
  Native `plan` keeps its own plan-file guard, which Kilo applies after the global rules,
  so `plan` cannot write in the temporary folder.
  Kilo applies global rules after the native `explore` deny-all, so `explore` needs its explicit `edit: { "*": deny }`.
  With that denial, Kilo turns off the file tools of `explore`, so a temporary-folder allow would have no effect.
  The experimental Scout flag adds `scout` and reference agents built the same way. If it is enabled, deny their edits.
- `web_search: true` supplies the native `websearch` tool for direct providers.
  Without it, Kilo supplies the tool only for its gateway providers or when a search provider flag is set.
  The tool sends queries to a hosted search service and follows the default `allow` rule.
- Keep provider/model identifiers, variants, and permission order unchanged.
  Direct `anthropic/` identifiers do not become Kilo Gateway identifiers.
  Account access and model availability require a separate user-side check.
  Every agent names an `anthropic/` model directly, so the Anthropic provider must be connected; there is no fallback.
- Kilo forcibly denies tools for `summary`, `compaction`, and `title`, so their agent settings set only models.
  Kilo also enforces a read-only shell allowlist for `explore`.
- Set models natively with `model` and `variant`.
  Do not add `modelRef`, `models.jsonc`, or `{{include:...}}`; they were plugin contracts, not native Kilo features.
- Local server plugins use Kilo's published plugin API.
  Use the pinned `@kilocode/plugin` and `@kilocode/sdk` packages for local server and TUI integrations.
  Keep helper modules and auto-discovery placement intact.
- The config panel uses shared TUI APIs, but source compatibility does not verify interactive rendering.
  Kilo and this workspace use different OpenTUI versions.
  Verify source activation on Kilo and report rendering checks separately.
  Npm-installed plugin behavior is outside this repository's test scope.
- Secret guards are heuristic defenses, not a sandbox. A plugin that fails to load provides no protection.

### Verification and upstream evidence

- Run native integration checks on the pinned Kilo release. Do not install OpenCode for regression coverage.
- Preserve the third-party test exclusion below. Do not load published Lunchbox plugins in repository fixtures.
- Configuration and discovery:
  [Kilo CLI](https://kilo.ai/docs/code-with-ai/platforms/cli),
  [plugins](https://kilo.ai/docs/automate/extending/plugins),
  [released reference resolution](https://github.com/Kilo-Org/kilocode/blob/v7.10.0/packages/opencode/src/kilocode/reference.ts),
  [released agent policy](https://github.com/Kilo-Org/kilocode/blob/v7.10.0/packages/opencode/src/kilocode/agent/index.ts).

## Configuration and prompts

- For Kilo configuration, agents, permissions, commands, or skills, load the built-in `kilo-config` skill
  and check its advice against the installed version and the effective configuration.
  It describes permission rules as first-match, but the runtime uses the last match,
  so put broad fallbacks before their exceptions and don't copy its fallback-last examples.
  Don't add a duplicate configuration skill to this repository.
- Native agent files own prompts, modes, colors, `model`, `variant`, and custom agent permissions.
  `kilo.jsonc` owns the main settings, built-in agent settings, models, and permissions,
  and the complete global permission block.
  Keep the shell default, its exceptions, and permanent approvals in that file.
  Keep personal JSON and JSONC configs free of explanatory code comments.
- Preserve provider/model choices unless explicitly requested.
  Inspect installed dependencies and current native behavior before changing runtime assumptions.
  Do not infer loading or permissions from JSON parsing alone.
- Preserve title/compaction `variant`, the global Task denial, ordered shell rules, and secret Read guards.
  Agent permissions append to global rules; the last matching rule wins.
- Keep object-valued permissions in object form across global defaults, JSON agent overrides, and agent frontmatter.
  Use `edit: { "*": allow }` in YAML to override `"edit": { "*": "ask" }`; do not use `edit: allow`.
- The global shell default is `allow`: `"*": "allow"` is the first `bash` rule.
  The rules after the default ask or deny for commands that agents are likely to run during normal work
  and that cannot be undone, such as recursive deletes and discarded uncommitted work,
  or that change remote services or registries, or need elevated rights.
  The last match wins.
  After the leading `"*": "allow"`, the `bash` rules match the `opencode-configs` shell rules one for one, in order.
  Change both together.
  Commands that Git or the user can undo run without approval, such as branch and tag deletion,
  which the reflog or a fetch restores.
  Do not add rules for commands that agents run only when the user asks,
  such as history rewrites, reflog expiry, or account logins, or for obfuscated forms that agents do not write.
  Root `AGENTS.md` "Actions that can't be undone" still tells agents to ask first.
  Add an allow only to narrow an earlier ask. Do not restate the default.
  Prefer simple prefixes such as `git push *` over flag variants, and use a command boundary for short names:
  `rm *` must not match `rmdir`.
  Kilo's built-in shell rules come before the global rules, so the explicit default also overrides the built-in asks,
  as OpenCode's native default does.
  The `block-secrets` and `scrub-secrets` plugins cover `.env` reads and secret environment variables in shell commands.
  The native `explore` and `plan` agents append their read-only shell ceiling after the global rules,
  so the default does not reach them.
- Remote changes ask: `git push`, Git global options before `push` such as `git -C <dir> push`,
  `gh` commands other than the allowed ones, `docker push`, and `terraform apply` and `destroy`.
  The push rule for global options also asks for `git -C <dir> stash push`.
  `gh pr create` and `gh repo sync` can push, so `gh` writes ask like `git push`.
  Read-only `gh` subcommands and `gh api` are allowed, as listed in `kilo.jsonc`.
  `gh auth status` asks again with `-t` or `--show-token`.
  `gh api` asks again for `-X`, `--method`, `-f`, `-F`, and `--input`.
  The `-f` rule also matches `--field`, `--raw-field`, and `-f` inside a path such as `contents/my-feature.md`.
  A `-X GET` read and a GraphQL query with `-f` also ask.
- `plugins/auto-approval/` can approve an action that would ask, when the user's messages requested it.
  See "Plugin contracts" before you change the push rules.
- Local Git work runs without approval:
  commits, amends, rebases, merges, stashes, branch and tag changes, and worktrees.
  These Git rules ask because they discard uncommitted work:
  `git checkout` with `--`, with an argument that contains `.` or ends in `/`,
  or with `-f` or `--force` and its abbreviations;
  `git switch` with `-f`, `--force`, `--force-create`, or `--discard-changes` and its abbreviations;
  `git restore`, except `git restore --staged` without `-W` or `--worktree`;
  `git rm` with `-f`, one letter before `f`, or `--force`; `git stash drop`;
  and Git global options before `reset --hard` or `clean`.
  The `.` rule matches `.`, `./src`, and file names with an extension.
  Branch names cannot start with `.`, but the rule also asks for names such as `release-1.2`.
  Not matched: `git checkout` paths without `.`, `--`, or a trailing `/`,
  such as `git checkout Makefile` and `git checkout HEAD src`; option groups such as `-qf`; `-p` and `--patch`; `-B`;
  and `git worktree add -B`, which also resets an existing branch.
  Root `AGENTS.md` tells agents to use `git switch` to change branches.
  On Windows, `-w` in a `git restore --staged` path and `-x` in a `gh api` path also ask.
- Deny `git reset --hard`, also after other arguments, `git clean`, forced worktree removal,
  `gh pr merge`, and `kubectl delete`.
  Deny package publishing for each package manager's publish, unpublish, yank, and push commands,
  also through `npx`, `pnpm`, `yarn`, `bunx`, and `python -m`.
  `kilo.jsonc` holds the list. Not matched: options before the subcommand, such as `npm --registry <url> publish`.
- Shell edits and web requests, such as in-place `sed` and `awk`, `tee`, `touch`, `curl`, and `wget`,
  run without approval.
  They skip the `edit` rules and the comment guard.
  `tee`, `sed -i`, and redirections also skip the external-directory check,
  so writes to dotfiles and other repositories rely on root `AGENTS.md` "Actions that can't be undone".
  Not matched: `curl` and `wget` requests that change remote services,
  such as `curl -X DELETE`, and downloads piped into a shell.
  Root `AGENTS.md` Tools prefers the native edit and web tools. Keep native tools available.
- File deletion: `rm` without options runs without approval.
  Its exceptions ask for unquoted options after a space, in any position, and for `$` or backtick expansions.
  Outside the temporary folder, `rm -rf` and `rm -fr` are denied.
  `find` asks for `-delete` and for `-exec` or `-execdir` that runs `rm`, and `xargs` asks before it runs `rm`.
  The `-exec` rule also asks for other text that contains `rm `, such as `-exec grep "form "`. `sudo` asks.
  Commands that contain `Remove-Item`, and `cmd` with a ` /s` or ` //s` option, such as `rd /s` and `del /s`, ask,
  because they delete recursively without `rm`.
  Other PowerShell and `cmd` commands run without approval. `rimraf` asks, also through `npx`, `pnpm dlx`, and `bunx`.
  Kilo's shell permission patterns render `$'...'` as `_'...'`, so the `rm` exceptions miss it.
  Temporary-folder deletes: `rm` with options runs without approval
  when one option word is followed by one path that starts with `~/AppData/Local/Temp/`, `/tmp/`, `$TEMP/`, or `$TMP/`,
  the variables also after `"`, with at least one character after the slash.
  These allows come after the `rm` asks and denies.
  Later rules restore the earlier result for a second word after the options or a `..`:
  `rm -* * ?*` and `rm -* *..*` ask, and their `rm -rf` and `rm -fr` forms deny.
  So a second path, a redirection such as `2>/dev/null`, `--`, or a second option word keeps the earlier ask or deny.
  The rules do not change non-temporary deletes.
  Kilo patterns cannot match a literal `*` or `?`, so `rm -rf ~/AppData/Local/Temp/*` empties the temporary folder.
  The rules match path text and do not follow links.
  The `~` allows assume that Git Bash's `HOME` is the user profile folder,
  which Kilo's external-directory check uses for `~`.
  If `HOME` names another folder, such as after `HOME=...;` earlier in the same command,
  a `~/AppData/Local/Temp/<name>` delete reaches that folder's `AppData/Local/Temp/<name>` without approval.
  Git Bash maps `/tmp` through its mount table instead, so root `AGENTS.md` writes shell paths with `/tmp`.
  Kilo's external-directory check skips expanded paths, ANSI-C strings, and leading globs.
  It treats `~+`, `~-`, `~user`, brace-expanded paths, and relative paths
  after a `cd` to an expanded directory as project paths.
  It allows Kilo's own temporary folder, `os.tmpdir()` plus `kilo`, and its tool-output directory without a prompt.
  It also allows discovered skill directories outside Kilo's configuration directories,
  such as `~/.agents/skills/<name>/`.
  Commands and edits in a sibling worktree such as `../topic` ask through this check.
  `git worktree add ../topic` and `git -C ../topic` do not.
  Agent Manager worktrees live in `.kilo/worktrees/` inside the project, so they do not ask either.
- Temporary folder: the global `external_directory` rule allows `*/AppData/Local/Temp/*`.
  Its leading `*` also matches the temporary folder of another user profile,
  which Windows file permissions normally protect.
  On Windows, Kilo converts a POSIX shell path that starts with `/` through `cygpath -w`,
  so a Git Bash `/tmp` path resolves to the temporary folder and needs no rule of its own.
  File tools resolve `/tmp` to `C:\tmp` on the current drive, which no rule allows.
  After the native `plan` and `explore` limits, Kilo applies only the global denials again,
  so both agents can read the temporary folder.
  `tests/temp-folder.native.ts` runs without `--auto`.
  It checks that every agent reads the temporary folder,
  that every writing agent writes anywhere in it, also through a short-name path, and that writes outside it still ask.
  `kilo run --agent` replaces a subagent with the default agent, so the test starts subagents through the `task` tool.
  `tests/native-modes.native.ts` checks that read-only agents write there but not in the project.
  `tests/clean-policy.native.ts` checks the temporary-folder `rm` rules and the forms that bypass them.
- Data loss outside Git asks: Docker prunes and volume removal, database drops and resets for the ORMs in use,
  and options such as `--force-reset` and `--accept-data-loss`.
  The Doctrine, Prisma, and option rules match anywhere in a command, such as `php bin/console doctrine:database:drop`,
  and so also ask for quoted text such as commit messages and search patterns.
  Not matched: Laravel `artisan migrate:fresh`, `migrate:reset`, and `db:wipe`,
  and `docker rm -v` and `docker compose rm -v`.
- These rules target ordinary commands, not obfuscation or wrappers.
  Not matched: options before a Git subcommand other than `push`, `reset --hard`, and `clean`;
  wrappers such as `command`, `env`, `bash -c`, and `sh -c`; and quoted, escaped, and brace-expanded options.
  Interpreters such as `node`, `python`, and `npx` run any code.
  Other cloud, container, and database commands run without approval,
  such as `aws s3 rm`, `kubectl apply`, and SQL that a database client runs.
  Root `AGENTS.md` "Actions that can't be undone" covers the rest,
  and its Authorization section covers commits, pushes, and other externally visible actions.
  Agents run project scripts through the shell, so `shell.env` scrubbing covers them.
- Keep permissions minimal. Allow by default.
  Add an ask or deny only for what agents are likely to try during normal work and the user wants to limit.
  Set each global rule to what most agents need, and give the other agents their own rule.
  Prefer a tool-prefix allow with explicit approval or denial exceptions when it needs fewer rules
  than an allowlist of subcommands.
  Put broad allows before their exceptions.
  Use a scoped allowlist when it needs fewer rules or the exceptions cannot express the required boundaries.
  Preserve task authorization and safety requirements.
  Add a rule only when it changes behavior; never restate a default or an inherited rule.
- Read-only agents inherit the global shell policy,
  so it lets them edit files and change local Git state through the shell.
  Their prompts forbid commands that change tracked files, Git state, or remote services.
  Reviewers and the planner can run existing tests and checks.
  Root `AGENTS.md` prefers the native `read`, `grep`, and `glob` tools for file reads, listings, and searches.
  Native read-only modes retain their stricter shell ceilings.
- The native `code` agent is the primary integrator.
  Planner/reviewers are read-only leaves that write only temporary files.
  Built-in general is an editing worker; explore retains native restrictions. Native `plan` delegates only to `explore`.
  Keep delegation exact and deny by default. No routes from reviewers to writers.
  Keep `subagent_depth` at one so a primary agent can start workers but workers cannot create another Task layer.
  `agent_manager` is a separate top-level session route, not a Task child. It is denied globally and asks for `code`.
  The read-only `agent_manager_models` tool is a separate permission and stays available.
  Verify transitive reachability and both routes without granting tools to make a check pass.
- Skills are native `skills/<name>/SKILL.md` files with discoverable descriptions.
  Load stack guidance only for relevant work.
  Do not recreate language personas, automatic stage fan-out, or universal response envelopes.
- The reviewer standards, review target, and severity and verdict sections are copied into both reviewer agents
  and `skills/test-audit/SKILL.md`, because a skill can't rely on an agent prompt being loaded.
  When you change one copy, change all three.
  Conditional references remain under the hidden `agent-references` reference in `references/agent/`.
  Keep a reference only for guidance that is read rarely.
  Guidance that every agent needs lives in root `AGENTS.md`, such as its Code section.
  Guidance with one main consumer lives in that prompt, such as delegation and completion in the primary agent.
  The `delivery` skill carries its own short copy of the completion checks.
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
- `/tools` is read-only.
  It omits MCP tools, and its agent access lists omit hidden agents such as `compaction` and `title`.
- Keep the GitHub MCP typed and disabled without credential interpolation. Do not inspect secrets for verification.
  The Playwright MCP is enabled with its `devtools`, `network`, `pdf`, `storage`, `testing`, and `vision` capabilities,
  and its tools run without approval.
  `storage` tools read and set cookies and web storage in the Playwright browser profile.
  MCP tools are denied globally, so other agents are not offered them.
  `code` runs Playwright tools without approval and asks before GitHub tools.
  The explicit Playwright denial matters for native `plan`:
  `kilo debug agent plan` resolves its Playwright rule to deny,
  but without the global rule `kilo run` offers it the tool.
  `tests/mcp-access.native.ts` checks each agent's MCP tools with local stand-in servers.

## Plugin tooling

Keep local plugin entrypoints in `plugins/` unless a documented loader or runtime constraint requires another location.
Keep shared helper modules outside auto-discovered plugin directories so their exports are not treated as plugins.
Document placement exceptions in source or these maintenance notes.
Verify native discovery before moving or registering entrypoints,
and do not register an auto-discovered entrypoint again.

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

After changing code, tests, or JSON or JSONC files, run `npm run lint:fix`, then `npm run format`, then `npm run check`.

Use Node 22.18 or newer. Rendered view tests need Bun on PATH. Kilo native installation supports x64 Linux/Windows.
Source TUI activation needs Linux `script`; report other skips.
Set `npm_config_cache` to a writable task-local directory when necessary.

Test only what lives in this repository: `plugins/`, `extensions/`, their native loading, and `kilo.jsonc` policy.
Never test npm-installed or other third-party plugins here, including Tool Inspector.
Do not add unit or native tests that load, configure, or assert their behavior,
and do not install them as dependencies to make such tests possible.
Their behavior belongs in their owning repositories. Native fixtures load only local plugins and extensions.
Do not add unit or native snapshot assertions for personal config shapes,
fixed agent names/counts, model inventories, or exact permission maps.
Use ad hoc reference and permission inspection during migrations.
Report native loading separately from model-assisted execution.
Do not send paid provider requests or use real credentials in test fixtures.

The native runner verifies the published pinned release and uses fresh temporary state.
Registry/installation failures stop the run; do not silently fall back to a cached binary.
Report unavailable checks and preexisting failures.

## Plugin contracts

Read `plugins/block-secrets.ts`, `extensions/security/secret-paths.ts`, and their tests before modifying them.
Preserve path keys `filePath`, `file_path`, and `path`; `pattern` is a path only for glob.
Match case-insensitively and normalize backslashes. A complete `secrets` segment overrides template basenames.
Reject calls even when the error toast fails. Keep denial diagnostics accurate.
Bash token checks are heuristic; expansion, aliases, symlinks, and parent-directory searches limit protection.
Bash words split at whitespace and control operators,
and the text after the first few and the last `:` or `=` is also checked,
so Git `rev:path` reads such as `git show HEAD:.env` are denied.
Keep that bound; checking every suffix of a long word takes quadratic time.
Blob ids, globs, brace expansion, archives, and paths inside interpreter code,
such as `python3 -c "open('.env')"` or `node -e`, still bypass the check.
`plugins/scrub-secrets.ts` blanks variables only for session shell calls; keep terminal panels unscrubbed.
It also drops hunk lines and binary patch data of denied paths from diff output.
Keep hunk header counts and the non-hunk-line check as the hunk end,
so a cut or combined hunk cannot hide the next `diff ` header.
A denied hunk fails closed: lines after it drop until a new file, commit, or hunk header.
Not redacted: `--graph`, indented, line-numbered, or JSON-escaped patches, normal-format `diff` output,
hunks without a file header, and header-less patches after a hunk whose counts are too large.
Use synthetic credential-shaped values in its tests. Do not describe the plugin as a sandbox.

`plugins/comment-guard.ts` blocks edit, write, and apply_patch calls
whose added comment lines reference the conversation, prompt, requests, or earlier iterations.
It checks added line, block, trailing, and Python docstring comments in code files, not strings, code, or prose files.
Keep its phrase list narrow to avoid false positives.
`KILO_COMMENT_GUARD=all` blocks every new non-directive comment,
`off` disables the guard, and any other value blocks only leaks.
Comment detection is heuristic, not a parser.

`plugins/plugin-cache-refresh.ts` works around Kilo caching each npm plugin spec
in `<XDG cache>/kilo/packages/<name>@<spec>` with no expiry,
so a dist-tag such as `@latest` or a range such as `^0.3.2` keeps its first install.
The Tool Inspector range above therefore needs this plugin to pick up releases.
Once per process, in the background, it checks each cached tag or range install against the registry.
A range resolves as npm-pick-manifest does:
`latest` when it satisfies the range and is published, not deprecated, and compatible with the running Node version;
otherwise the best-ranked satisfying version.
Bare specs are cached as `@latest` and are covered. Exact versions, Git, and alias specs are left alone.
On Windows, ranges with `<`, `>`, `|`, or `*` are stored under replaced names and are not checked.
`semver` is a runtime dependency for range matching; `extensions/plugin-cache/semver.d.ts` declares its types.
About 3 seconds after startup, it removes outdated entries and shows a toast asking for a restart.
The delay keeps removal out of the TUI's own plugin loading.
A reload reinstalls the files but keeps the loaded modules, so only a restart loads the new versions.
The process hosting the server, such as the Kilo daemon, needs a restart too.
Removal while running is safe only for plugins that import all their code at load
and read no files from their package folder later.
Tool Inspector meets this; check any other plugin before using a tag or range for it.
Removal skips an entry whose installed version changed since the check, and renames an entry before deleting it.
Registry settings come only from `~/.npmrc`, the file these machines use:
`registry`, `@scope:registry`, and per-registry `_authToken` or `_auth`.
Credentials go only to their matching registry, without following redirects. Registry failures keep the cache.
Custom CA settings such as `cafile` are not read.
Shared logic lives in `extensions/plugin-cache/`
because the loader calls every function export of a `plugins/` file as a plugin.
The implementation matches the opencode-configs copy except for the cache path and product names.

`plugins/auto-approval/` answers a permission prompt for the user when their own messages asked for the action.
It has its own folder, so Kilo does not discover it: its options must come from the `plugin` list in `kilo.jsonc`.
Kilo has no hook that runs before a prompt, so the plugin reads the `permission.asked` event and replies `once`.
The prompt therefore shows until the model answers, and the user can answer it first.
Kilo handles denied actions itself, and the plugin never replies `reject` or `always`.
Kilo has no model call for plugins, so the plugin asks in a session of its own below the current one and deletes it.
That session gets no tools, and `experimental.chat.system.transform` replaces its system prompt,
so the agent prompt and `AGENTS.md` do not reach the judgment.
Keep the judgment of the messages in that model, not in phrase lists.
Keep the limits in code, because a model can be wrong or misled.
An error, a timeout, an unclear answer, or a message that arrives during a judgment keeps the prompt.
Do not shorten the history: a cut could remove an instruction not to act. Above the size limit the action asks.
Agents write the prompts of subagent sessions, so those sessions always ask.
Text that an `agent_manager` call sent can set limits but cannot request an action.
It can also withdraw a request, so it starts a new turn and uses up the messages for a push.
The plugin knows it by comparing messages with the prompts of such calls,
so a user message that contains one of these prompts requests nothing until Kilo restarts.
Synthetic message text is ignored.

A `git push` has stricter limits than other actions.
The model sees the messages, the push, and the branch.
Do not send the rest of the shell call: an agent writes commit messages and other text in it.
Only one plain push of the current branch or `HEAD` from the session directory can be approved,
with commit and output commands around it.
Forced, deleting, mirroring, tag, `src:dst`, URL, and hook-skipping pushes always ask,
and so does a push combined with any other command.
Permission patterns leave out `cd`, assignments, and the `workdir` argument, list a repeated command once,
and replace some characters, so the plugin takes the full shell call from `tool.execute.before` and splits it itself.
It knows only the shell syntax that such calls need. Any other syntax asks, so do not make it skip unknown text.
Bash reads some text in quotes in surprising ways, so compare a change to the parser with Bash itself.
The patterns must also hold exactly one command that is not a commit or output command.
Any push that the plugin recognizes uses up the messages before it when it starts:
one that the user approves by hand, one that a subagent runs,
and one that no permission rule matches, such as `timeout 60 git push`.
It does not recognize a push inside a script or a Git alias.
Other text that contains `git` before `push`, such as a search for `git push`, can count as a push.
Later push judgments see used messages only as limits.
A push asks when the messages changed after its call started, because a new message can withdraw the request.
Shell text with `git` before `push` that the push pattern does not know, such as `sudo git push` or `Git push`,
always asks, so no push reaches the judgment for other actions.
This also catches other commands with those two words, such as `git stash push`.

For any other action the model must see the whole tool call, which the agent wrote,
so its instructions tell it to treat that text as data. This path has fewer limits in code:

- Only typed messages of the current turn can request an action. Earlier messages only set limits.
  A turn starts with the first message after the session went idle, or after the turn was stopped.
- A message that the user sends during the work joins the turn.
  Kilo reports idle before it starts on such a message and runs no hook then,
  so the plugin reads which message the agent answers.
  After an automatic compaction, the agent answers a message that Kilo wrote, which the plugin knows by its metadata.
  Work on any other message that no hook reported asks. Examples are a plan follow-up,
  and a new message that Kilo repeats because it did not fit before the compaction.
- A rejection, an interruption, or a failure stops the turn, also when Kilo lets the agent go on after feedback.
  In a subagent session, these also stop the turns of the sessions above it, which go on without the subagent.
  They use up the messages for a push as well.
- The model judges the same action once in a turn, except approved folder access, which covers one call only.
  Actions are judged one at a time, so the model sees which earlier judged ones it or the user approved.
  Folder access is judged in parallel.
  Each turn has a limit for the number of judgments, with a separate one for folder access.

Known limits:

- Messages are kept in memory only, so a restart or a fork loses the limits that earlier messages set.
- Pasted text and the text of commands count as the user's message.
- Git configuration, hooks, and the checked-out branch decide what a plain push does,
  and agents can change them without a prompt. The plugin checks the branch again only just before it approves.
- An agent can answer a prompt through the Kilo server if it can reach it.

`kilo run` answers prompts itself, so the plugin has no effect there. `doom_loop` requests name no call and always ask.
A malformed model fails the plugin at startup, which only the Kilo log shows.
`tests/auto-approval.native.ts` uses a mock model, so it does not show how well a real model judges messages.
The rules follow the `opencode-configs` plugin, but the two share no code, because the plugin interfaces differ.
Change the rules in both together.

The config panel lives in `extensions/session-tools/` with shared UI helpers outside auto-discovered plugin directories.
Its TUI-only entrypoint is registered in `tui.jsonc` and stays outside server plugin auto-discovery.
Keep the config view read-only and preserve evidence limits. Session Bookmarks is retired.
Leave existing bookmark data untouched. Do not add workflow-stage tracking to this panel.

## Writing prompts

Root `AGENTS.md`, agents, skills, commands, and references load into sessions in every project,
so each line costs attention everywhere.
Current models follow plain instructions well, and heavy steering works against them.

- Keep what an agent can't learn from the code or the configuration,
  such as a host quirk, a preference that differs from good defaults, or the reason for a rule.
  Don't describe the folder structure or restate configuration rules.
- Don't restate what a tool, reference, or harness message already tells the agent,
  such as parameters, paths, or behavior.
  Say when to use the tool, and add only the rules that this configuration adds.
- Give the goal and the reason, not a step-by-step script. Put real multi-step procedures in a skill.
- Write rules as plain sentences. All-caps emphasis such as IMPORTANT or MUST makes models apply a rule too widely.
- If a rule must never be broken,
  enforce it with a permission rule, a plugin, or a test, and keep one plain sentence in the prompt that explains it.
- Drop rules that only correct a one-off mistake or an older model's habit, and rules that a linter or formatter checks.
- When you shorten an instruction, check that its conditions and exceptions survive.
  Report behavior changes separately from wording changes.

## Documentation and third-party material

Read `@agent-references/asd-ste100.md`; apply repository rules first.
Use LF, readable Markdown, and 120-character lines except indivisible URLs or literals.
Preserve code, paths, identifiers, uncertainty, and requirement strength. Use two spaces for YAML indentation.

Before adapting third-party text, inspect the source and license.
Required notices belong in `notices/` with covered files identified in the README.
Keep the root license separate and include notices with standalone distributions.
Do not add licenses merely for general ideas or independently authored guidance.
Text that the user wrote is not third-party text, also when it is copied from another of the user's repositories.
Apply the rules above to third-party text in the user's repositories too.
