# DeepTutor — Agent-Native Architecture

## Branching (read first)

**`nhg-dev` is the main development branch of this fork.**

- Start new work from `nhg-dev`, and merge finished work back into `nhg-dev`.
- Do not merge or commit work directly to `main` or `dev`.
- This overrides the upstream instructions in `CONTRIBUTING.md`, which say to
  branch from and merge into `dev`.

## Project Rules

### Never assume, confirm with the PO
Never assume requirements, behavior, naming, scope or design decisions. When anything is unclear or not stated, stop and ask the Product Owner (PO) before writing code.

### Human readability first
Write code for people to read:
- Use descriptive names for variables, functions and types.
- Keep functions small and focused on one job.
- Prefer plain, explicit code over clever or overly terse code.
- Keep the structure flat and easy to follow.
- Give fixed values a named constant with its unit, such as `DEBOUNCE_MS`.

### Comments
- No unnecessary, long or hard-to-read comments. Let clear names and structure explain the code.
- Allowed: doc comments (`"""docstrings"""`, `/** */`), a short one-line comment for a "why" the code cannot show, and `shortcut: <the limit>, <when to upgrade>` notes.

### UI design
- **Always use the `impeccable` skill when designing new UI or redesigning existing UI.** Load it before writing any UI code. If it is missing, install it from the repo root with `npx impeccable install --providers=claude --project` (`.claude/` is git-ignored, so each developer installs it once).
- The NHG design system in `18062026-nhg-design-system/` and the rules below take priority over impeccable's own suggestions. Never redraw, recolor or stretch the NHG logos.
- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Banned: decorative gradients, nested cards and hype copy.
- Give each screen one clear primary action, and never show the same action twice.
- Keep controls in the same place when the view or mode changes.
- Take colors from the shared theme variables in `web/app/globals.css`, and check light and dark themes. Use `lucide-react` for interface icons.
- Write interface text in the user's words, without internal names or raw technical output.

### UI behavior
- Show what the app is doing, and confirm when it is done. Disable conflicting actions while it is busy.
- Give every empty state a next step.
- Show an error next to what caused it, say how to fix it, and keep what the user typed.
- Never discard unsaved work without asking.
- Show keyboard shortcuts in menus and tooltips.
- Everything works by keyboard, with a visible focus ring. Every input and icon-only button has an accessible name.
- Let users select and copy errors and other useful text.

### Backend and frontend boundaries
- The backend owns the state, rules and permissions. The frontend sends what the user wants to do and draws what the backend returns.
- Keep API routers thin: they translate between HTTP or WebSocket and plain Python services that can be tested without a server.
- `deeptutor/core` must not import app, API, runtime or service code, and nothing below the API layer imports `deeptutor.api`. `lint-imports` checks this.
- Put a feature's API calls in one typed module, such as `web/features/classroom/api.ts`, not inside components.
- After changing an API schema, run `npm run contracts:generate` in `web/` and commit the result. Never edit `web/contracts/generated/` by hand.
- Read `web/AGENTS.md` before writing frontend code: this Next.js version has breaking changes.

### Interface text and languages
- Show all interface text through `t()`, with the English copy as the key. No inline language maps or `zh ? "..." : "..."` branches.
- Add every new key to all catalogs in `web/locales/`. See [Interface and reply languages](docs-for-dev/I18N.md).

### Errors and data safety
- Errors that reach the user have a message they can understand.
- Never swallow an exception silently: handle it, log it or let it propagate.
- Write app data files to a temporary file, then rename it over the old one.
- A missing or corrupt settings file never stops the app: use the defaults, and warn if it was corrupt.

### Security and privacy
- Check the user's role and ownership in the backend for every request. Hiding a button is not access control.
- Never commit secrets, runtime data from `data/`, or real student or staff data.
- Use public or synthetic data in tests and examples, never real personal data.

### Tests
- Test logic in plain Python and TypeScript modules, not through the UI.
- Before calling work done, run the checks that fit the change (see [Testing](docs-for-dev/TESTING.md)). Report failures as they are.
  - Python: focused `pytest`, `ruff check .`, `ruff format --check .` and `lint-imports`.
  - Web: `npm run check:fast` in `web/`.

## Overview

DeepTutor is an **agent-native** intelligent learning companion organized
around a two-layer plugin model — single-shot **Tools** invoked by the
LLM, and multi-stage **Capabilities** that take over a turn — exposed
through three entry points: CLI, WebSocket API, and Python SDK. All three
enter the durable turn application service before the shared turn engine
routes a normalized context to the selected capability.

## Architecture

```
Entry Points:  CLI (Typer)  |  WebSocket /ws  |  Python SDK
                    ↓                   ↓                   ↓
              ┌─────────────────────────────────────────────────┐
              │          TurnApplicationService                 │
              │   persists, coordinates, and replays turns      │
              └──────────────────────┬──────────────────────────┘
                                     ↓
              ┌─────────────────────────────────────────────────┐
              │       TurnEngine → ChatOrchestrator              │
              │   routes UnifiedContext → selected Capability    │
              │   (defaults to `chat`)                           │
              └──────────┬──────────────┬───────────────────────┘
                         │              │
              ┌──────────▼──┐  ┌────────▼──────────┐
              │ ToolRegistry │  │ CapabilityRegistry │
              │  (Level 1)   │  │   (Level 2)        │
              └──────────────┘  └────────────────────┘
```

`TurnApplicationService` owns durable turn state and replay through the
session store and runtime coordinator. Each execution uses a per-turn
`StreamBus`; the orchestrator emits events, the turn runtime persists them,
and adapters replay them to consumers. Runtime settings live in
`data/user/settings/*.json` — project-root `.env` files are intentionally
ignored.

### Level 1 — Tools

Single-function tools the LLM picks on demand. Eight user-toggleable tools
surface in `/settings/tools`:

| Tool                 | Description                                   |
| -------------------- | --------------------------------------------- |
| `brainstorm`         | Breadth-first idea exploration with rationale |
| `web_search`         | Web search with citations                     |
| `paper_search`       | arXiv preprint search                         |
| `zotero_search`      | Search a configured Zotero library            |
| `reason`             | Dedicated deep-reasoning LLM call             |
| `geogebra_analysis`  | Analyze math images into GeoGebra commands    |
| `imagegen`           | Generate images                               |
| `videogen`           | Generate videos                               |

`USER_TOGGLEABLE_TOOL_NAMES` in `deeptutor/tools/builtin/__init__.py` is the
authoritative toggle list. Other built-ins are **context-gated** or
capability-owned: `CONFIGURABLE_BUILTIN_TOOL_NAMES` declares the context-gated
surface, while `deeptutor/agents/_shared/tool_composition.py` owns the mount
rules (`ToolMountFlags`) and the always-available workspace tools. Examples
include `rag`, memory and notebook tools, `read_skill`, deferred MCP/CLI tools,
`exec`, `ask_user`, and mastery navigation. `--tool` selects from the
user-toggleable whitelist; it does not bypass context or capability gates.

### Level 2 — Capabilities

Multi-stage pipelines that own the turn:

| Capability       | Stages                                                |
| ---------------- | ----------------------------------------------------- |
| `chat`           | exploring → responding (single agentic loop, default) |
| `ask_questions`  | responding (chat loop forced through `ask_user`)      |
| `deep_solve`     | responding (chat loop + solve planning tools)         |
| `deep_question`  | ideation → generation                                 |
| `deep_research`  | rephrasing → decomposing → researching → reporting    |
| `visualize`      | analyzing → generating → reviewing (SVG / Chart.js / Mermaid / HTML; or routes to Manim sub-stages via `render_type`) |
| `math_animator`  | concept_analysis → concept_design → code_generation → code_retry → summary → render_output |
| `mastery_path`   | responding (Guided Learning — chat loop + mastery tools, gated per topic type) |
| `immersive_reading` | responding (document- or timestamp-grounded media reading loop) |
| `video_lesson`   | code_generation → render_check → render_output (Remotion lesson played live in the browser, with TTS narration) |
| `audio_overview` | retrieving → script_writing → voice_generation → publishing (grounded two-voice audio overview + transcript from a knowledge base) |

Capabilities are declared per module in `deeptutor/modules/manifests/*.json`
(`capabilities` key); update this table when a manifest adds or renames one.

All capabilities converge on `emit_capability_result()` in
`deeptutor/agents/_shared/capability_result.py` so every turn emits the same envelope
(response payload + `cost_summary` from `UsageTracker`). Status copy and
prompts are i18n'd via `capabilities/prompts/{en,zh}/<name>.yaml`.

## CLI Usage

```bash
# Install from the current dev source checkout
python -m pip install -r requirements/full.txt
python -m pip install -e . --no-deps

# Alternative in 1.7.0: choose one in a separate wheel environment
python -m pip install "deeptutor[full]"  # Full app, CLI + Web/API
python -m pip install deeptutor         # Core CLI/SDK (chat + ask_questions)
python -m pip install deeptutor-cli     # Compatibility alias for core

# Run any capability
deeptutor run chat "Explain Fourier transform"
deeptutor run deep_solve "Solve x^2=4" --kb my-kb
deeptutor run visualize "Animate sine wave" --config render_mode=manim_video

# Interactive REPL
deeptutor chat
# (inside the REPL: /regenerate or /retry re-runs the last user message)

# Partners (IM-connected companions)
deeptutor partner list

# Knowledge bases, memory, server
deeptutor kb list
deeptutor kb create my-kb --doc textbook.pdf
deeptutor memory show
deeptutor serve --port 8001       # API server only
deeptutor start                   # backend + frontend together
```

Examples beyond core require their owning modules; use `deeptutor module list`
to inspect installed/enabled/ready states and `deeptutor plugin list` to discover
registered capabilities and tools. Source Web startup also needs Node.js 22 LTS
and `npm ci --legacy-peer-deps` in `web/`. CLI-only source users can skip frontend
setup, but still need the full Python dependencies. Follow
[Agent Setup](docs-for-dev/AGENT_SETUP.md) for credentials and verification.

## Key Files

| Path                                       | Purpose                              |
| ------------------------------------------ | ------------------------------------ |
| `deeptutor/runtime/orchestrator.py`        | `ChatOrchestrator` — unified entry   |
| `deeptutor/runtime/launcher.py`            | Backend + frontend lifecycle / port discovery |
| `deeptutor/runtime/registry/`              | Tool + Capability registries         |
| `deeptutor/runtime/bootstrap/builtin_capabilities.py` | Built-in capability class paths |
| `deeptutor/services/config/runtime_settings.py` | JSON settings + process-env overrides |
| `deeptutor/services/subagent/`             | Local/remote agent connectors; register each backend in `registry.py` and its model options in `models.py` (Grok CLI uses native `streaming-json`) |
| `deeptutor/core/stream.py`, `deeptutor/runtime/stream_bus.py` | StreamEvent protocol + async fan-out |
| `deeptutor/core/tool_protocol.py`          | `BaseTool` + `ToolDefinition`         |
| `deeptutor/core/capability_protocol.py`    | `TurnCapability` + `CapabilityManifest` |
| `deeptutor/core/context.py`                | `UnifiedContext` dataclass            |
| `deeptutor/tools/builtin/__init__.py`      | All built-in tool wrappers           |
| `deeptutor/capabilities/`                  | Built-in capability implementations  |
| `deeptutor/app/`                           | `DeepTutorApp` SDK facade + durable application service |
| `deeptutor_cli/main.py`                    | Typer CLI entry point                |
| `deeptutor/api/routers/unified_ws.py`      | Unified WebSocket endpoint           |
| `apps/desktop/`                            | Open DeepTutor desktop apps for MacOS and Windows (Electron shell + bundled core; per-target builds in `platforms/`) |

## Dependency Layers

The 1.7.0 layout is modular; 1.6.15 and earlier packages use the
previous layout. Core owns the CLI, SDK and shared runtime; feature wheels must
match its version. `deeptutor-cli` is a metadata-only compatibility alias.
For development, use source or [local wheels](docs-for-dev/MODULES.md).

Module manifests own dependency groups; generated requirements files support
source, Docker and CI installs. `pyproject.toml` stores extra templates under
`tool.deeptutor.optional-dependencies`; `build_metadata.py` resolves same-version
wheel pins. Source checkouts expose all modules and install external dependencies
through `requirements/full.txt`, followed by `pip install -e . --no-deps`.
Use the source helper for optional extras rather than installing feature wheels
over the checkout:

```bash
python scripts/install_extras.py partners       # Partner channel SDKs
python scripts/install_extras.py matrix         # Matrix channel without E2EE/libolm
python scripts/install_extras.py matrix-e2e     # Matrix with end-to-end encryption
python scripts/install_extras.py math-animator  # Manim; also needs system LaTeX/ffmpeg
python scripts/install_extras.py dev            # Test / lint tooling
python scripts/install_extras.py all            # Full + Manim + dev dependencies
```

Stop DeepTutor before module changes. Source supports `module enable/disable`;
wheel environments also support `module install/uninstall`. Upgrading a legacy
`deeptutor-cli` installation requires uninstalling it before installing the new
packages, preserving the same `DEEPTUTOR_HOME`; see the setup guide. Validate
with `python -m pip check`, `deeptutor module list`, and the setup readiness checks.

## Desktop Release Requirement

Starting with the release after v1.7.1, publish the Intel Mac (`macos-x64`)
DMG together with the Apple Silicon (`macos-arm64`) DMG and Windows installer
and portable ZIP for every version. Wait for the Desktop Release workflow,
including `verify-release`, and verify the downloads on the actual GitHub
Release before reporting completion. If any platform fails, fix and rerun it;
do not silently omit Intel Mac or treat a partial desktop release as complete.
See `apps/desktop/README.md` for the build and publication flow.
