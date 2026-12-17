# Changelog

## 0.3.0 (2026-12-17)

Items marked *(wizardeur)* were found and first fixed in
[wizardeur/dsh-generative](https://github.com/wizardeur/dsh-generative), a fork
that runs this plugin on a dsh server deployment. They are ported here, adapted
to the Canvas, the Ask bar and the MCP server, with tests.

### Added

- **FLUX.2 [dev]** image tool, with a Turbo pass (LoRA, 8 steps) and a Quality pass (20 steps). *(wizardeur)*
- **Ideogram 4** image tool for legible text and layout. It defaults to 9:16, uses the grey-screen bypass LoRA at −0.5, and turns your prompt into the JSON caption the model reads. A prompt that already is a caption passes through as it is. *(wizardeur)*
- **Model check.** A tool can list the model files it needs (`models` in `lib/tools.js`), and the host checks them against ComfyUI's `/models` lists. A tool that lacks a file shows **Needs models** on the page with each missing file, is left out of the model guide the Ask bar and the MCP server give the LLM, and is refused by name before a job is queued. While ComfyUI is unreachable, nothing counts as missing.
- **LLM model picker** next to Enhance and in the canvas Ask bar, listing the models the server offers (`GET /generative/api/llm-models`). The choice goes with Enhance, Improve, Ask and LLM Assistant runs. The default comes from `llmModel` / `GENERATIVE_LLM_MODEL`; when neither is set, the request names no model, as before. *(wizardeur: Enhance only; here every LLM request)*
- **GGUF video models** for a 16 GB card: `videoUnet: "gguf"` / `GENERATIVE_VIDEO_UNET=gguf` swaps the H3 video loaders for ComfyUI-GGUF's Q4 files before a job is submitted. Off by default. *(wizardeur)*
- `tests/` and `npm test`: nine test files, all against fakes, each one confirmed to fail against 0.2.0. *(wizardeur wrote most of them)*

### Fixed

- **Upscale (SeedVR2) failed with a random seed.** Seeds were drawn from 48 bits, while the SeedVR2 node accepts up to 4294967295, so a random seed failed validation nearly every time. Every seed now stays in 0–4294967295, a batch wraps at the top, and a typed seed outside the range is refused with a message. *(wizardeur)*
- **403 behind a reverse proxy.** The trusted hosts (`--trusted-host`) were read once when the plugin started, from `webRuntime` only. They are now read on every request from both `webStartup` and `webRuntime`, and the two lists are merged. The fork read `webStartup` first, so an empty list there hid `webRuntime`'s hosts; this version doesn't have that problem. *(wizardeur)*
- **State under a read-only HOME.** The state folder defaults to `$DSH_HOME/generative` (still `~/.dsh/generative` without `DSH_HOME`). *(wizardeur)*
- **Kokoro on a service account.** A spawn failure showed only "kokoro exited -2" because the close event overwrote the real error. A missing `uv` now says "uv not found", and `uv` is also looked up under `$DSH_HOME/.local/bin`. A read-only HOME is swapped for `<state dir>/kokoro-home`. A writable one is kept, so desktops reuse their cache and models; the fork always swapped it, which re-downloads 340 MB and hides uv's installed Pythons. `PATH` never gains the working directory. *(wizardeur, adapted)*
- **Kokoro supply chain.** `kokoro-onnx==0.6.1` and `soundfile==0.14.0` are pinned, a fresh `uv lock --script` lock is committed, the script runs with `--frozen`, and each downloaded model file must match its sha256 or it is deleted. *(wizardeur; lock regenerated here)*
- **LLM errors name what was asked.** An empty reply names the model, or says that no model is chosen. A failing server reports its status and the model. A timeout names the server address. *(wizardeur)*
- The Ask bar treats an empty first answer as a failure instead of "did not change the board".
- With `skillsDir` set, a workflow that isn't in the skills folder now loads from the bundled copy. That is how FLUX.2 and Ideogram 4 run on a setup that reads the other workflows from skills.

## 0.2.0 (2026-12-17)

- **Canvas**: a node board that chains tools into flows (prompt, file, model, LLM Assistant and note nodes), run in the dsh process in dependency order, with six templates.
- **MCP server** (`bin/generative-mcp.js`, 7 tools) so any LLM can build, change and run boards from plain language.
- **Ask bar** on the canvas (your LLM builds or changes the board, then optionally runs it) and **Improve** on prompt boxes.

## 0.1.0 (2026-12-09)

- First public release: the Studio page with 14 tools across image, video with sound, music, voice and 3D, all on your own ComfyUI server, plus Enhance on a local LLM.
