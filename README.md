# dsh-generative

A generative studio page for the [dsh](https://www.npmjs.com/package/@deepseek-ai/dsh) web UI. It makes images, video with sound, music, voices and 3D models on **your own GPU**, through a ComfyUI server you run yourself. There are no cloud APIs, no credits and no uploads to anyone else.

![The Generative page with a few finished images](docs/screenshots/studio.png)

Pick a model on the left, write a prompt (or press **Enhance** to have a local LLM write it for you), drop in reference images or audio if the tool takes them, and press **Generate**. Jobs queue on ComfyUI, show live progress and land in a gallery you can filter, favourite, reuse, download or delete. Every finished file is also copied to a folder on your disk, so it survives a ComfyUI output cleanup.

Or switch to **Canvas** and chain the tools into a flow, box by box: a prompt feeds an image model, the image becomes the first frame of a video, the video gets upscaled, and one click runs the whole chain in order. You don't have to wire it yourself: describe the flow in a sentence and your local LLM builds the board, right in the page or from any assistant through the bundled [MCP server](#5-optional-let-an-llm-build-boards-mcp).

## What it can make

| Tab | Tool | Model | Takes |
|---|---|---|---|
| Image | Krea 2 Turbo | Krea 2 (fp8) | prompt, optional style reference image |
| Image | Qwen-Image 2.1 | Qwen-Image 2.1 (int8) | prompt, or 1–2 images to edit; optional LoRA (outfit swap, next scene, consistency…) |
| Image | FLUX.2 [dev] | FLUX.2 dev (fp8): Turbo LoRA (8 steps) or full pass (20 steps) | prompt |
| Image | Ideogram 4 | Ideogram 4 (int8, two UNETs) | prompt; best at legible text such as posters and signs |
| Image | Upscale image | SeedVR2 3B (GGUF) | one image |
| Image | Outpaint | Qwen-Image 2.1 + Outpaint LoRA | one image; continues it past its edges |
| Image | Remove background | BiRefNet | one image |
| Video | Text to video | MiniMax H3 FastH3 (8 steps) | prompt; video comes **with audio** |
| Video | Image to video | FastH3 or H3 FL2VA (int8) | first frame (+ optional last frame) |
| Video | Reference to video | H3 Ref2VA (GGUF Q5_0 + 4-step LoRA) | 1–2 character references |
| Video | Upscale video | SeedVR2 3B (GGUF) | one video |
| Audio | Music | ACE-Step 1.5 XL turbo, or the lighter standard one | style tags + optional lyrics, BPM, key, language |
| Audio | MiniMax Music 3 | MiniMax Music 3 | song description + optional lyrics, up to 5 minutes |
| Audio | Sound effects | Stable Audio 3 | a description; effects, ambience, instrumental beds |
| Audio | Kokoro voice | Kokoro-82M (runs on the dsh machine's CPU, no GPU) | text |
| Audio | Voice clone | Qwen3-TTS | text + a voice sample |
| Audio | Voice Design | Qwen3-TTS VoiceDesign | text + a description of the voice |
| Audio | Transcribe | Qwen3-ASR 0.6B | an audio file or a video; gives text |
| Audio | Drama 3 | Fish Drama 3 (int8) | acted dialogue, optional voice sample |
| 3D | Text to 3D | Z-Image Turbo → TripoSplat | prompt; GLB mesh + splat + turntable |
| 3D | Image to 3D | TripoSplat | one image |
| Text | LLM Assistant (Canvas only) | your OpenAI-compatible LLM (section 4) | text and up to 2 images; writes prompts, lyrics, scripts, descriptions |

You only need the models for the tools you use. FLUX.2, Ideogram 4, Outpaint, MiniMax Music 3, Sound effects, and the Krea 2 and Qwen-Image decoders list the files they need, so when your ComfyUI lacks one of them the tool shows **Needs models** with the missing file names, and your LLM won't put it on a board. Any other tool with missing models fails with ComfyUI's own error on its card, which names the file. Either way, the other tools keep working.

<table>
<tr>
<td><img src="docs/screenshots/viewer.png" alt="A finished 3D result open in the viewer with its files and follow-up tools"></td>
<td><img src="docs/screenshots/audio.png" alt="The Audio tab with the music tool and finished songs"></td>
</tr>
<tr>
<td align="center">Open a result to see its files and settings, then send it to the next tool</td>
<td align="center">Music, voices and dialogue in the Audio tab</td>
</tr>
</table>

![Jobs in the queue with live progress from ComfyUI](docs/screenshots/progress.png)
*Jobs show their queue position, then each ComfyUI step live, with time left.*

## Canvas: chain tools into a flow

![A canvas the LLM built from one sentence: an idea feeds the LLM Assistant, which writes lyrics for ACE-Step; a style prompt sets the sound; a cover prompt feeds Krea. The Ask bar at the bottom takes the next request.](docs/screenshots/canvas.png)

Press **Canvas** at the top of the page. A board is made of boxes (nodes):

- **Prompt**: text you write.
- **File**: an image, video or audio file. Drop one from your disk, or from the **Assets** drawer of past results.
- **Model**: any tool from the table above, with its settings on the box and in the side panel.
- **LLM Assistant**: writes text for the next box, such as an image prompt, lyrics, a voiceover script or a description of an image.
- **Note**: a sticky note for yourself.

Drag from a box's output dot to another box's input to wire them. Wires only connect where the kinds fit. Text goes into prompts, images into image inputs, and so on, with two shortcuts: a video wired into an image input passes its last frame, and a video wired into an audio input passes its sound. Press ▶ on a model box and the boxes it depends on run first, in order; any of them that already has a result is reused instead of run again. **Run all** at the top runs the whole board (it becomes **Run selected** when boxes are selected). Flows run in the dsh process, not the browser, so a chain keeps going if you close the page. Each box keeps its results: pick one to send downstream, or pin it so later runs don't replace it. Every result also lands in the Studio gallery.

Start from a blank board or a template: *Image → video → upscale*, *Shot + continuation*, *Song with cover art*, *Product → cutout → 3D*, *Characters in a scene* or *Topic → voiceover*. Boards save as you work.

**Ask your LLM to build it.** Type what you want in the bar at the bottom of a board, or on the Canvas home page for a new board: "a 6 s video of a red fox at dawn with sound, then upscale it". Your LLM picks the models, writes the prompts, sets the settings you mention and wires the boxes. **Build** (Enter) only builds; **Build & run** (Ctrl+Enter) also runs what it built or changed. On a board that already has boxes it changes what is there ("make it night", "add a British voiceover", "use 9:16"), and the whole change is one Ctrl+Z. A question such as "what will this make?" gets an answer instead of a change. In testing, a request took 6–15 s with a local 35B mixture-of-experts model. It needs the LLM server from section 4, with tool calls switched on.

**Improve a prompt.** The wand on a prompt box (or **Improve** in the side panel) has your LLM rewrite the text for the model it feeds: the block format for H3 video, style tags for ACE-Step (plus lyrics, when the song has none yet), a cleaner script for a voice, an edit instruction for Qwen when images are wired into it. It looks at the images wired into that model. Ctrl+Z undoes it.

| Do this | To |
|---|---|
| Double-click the board, or press **Add** | add a box (type to search, Enter to pick) |
| Drop a wire on empty board | add a box already wired; the menu lists only what fits |
| Wheel, or Space + drag, or **H** then drag | pan |
| Ctrl + wheel, or **+** / **−** | zoom; **F** fits everything |
| Drag on empty board (**V** mode) | select several boxes; Ctrl+A selects all |
| Ctrl+C, Ctrl+V, Ctrl+D, Delete | copy, paste, duplicate, delete |
| Ctrl+Z, Ctrl+Y | undo, redo, including changes an assistant made |
| Enter | run the selected boxes |
| Enter / Ctrl+Enter in the Ask bar | build / build and run |

In Studio, finished videos have an **Extend** button that takes their last frame into Image to video, and LLM results show as text cards under the **Text** filter.

## Requirements

- **dsh** 0.2.0-rc.2 or newer with the `web` profile, on **Node 22+**.
- **A ComfyUI server** (0.48 or newer) on a machine with an NVIDIA GPU. It can be the same machine as dsh or another one on your network. Everything here was tested on an RTX 5060 Ti 16 GB with 64 GB of RAM:
  - images, music, upscaling and 3D are comfortable on 12–16 GB of VRAM;
  - the H3 video tools need 16 GB of VRAM and about 32 GB of system RAM;
  - Drama 3 needs about 48 GB of system RAM (the plugin frees ComfyUI's memory before it runs).
- Optional: **[uv](https://docs.astral.sh/uv/)** 0.6 or newer on the dsh machine, for the Kokoro voice tool. The first run installs its two pinned Python packages from the committed lock file and downloads the ~340 MB model, which is checked against a sha256. After that it needs no network.
- Optional: an **OpenAI-compatible LLM server** (llama.cpp's `llama-server` is ideal) for **Enhance**, **Improve**, the canvas **Ask** bar and the LLM Assistant box. Use a vision model if you want it to look at your reference images.

## 1. Install the plugin

```sh
git clone https://github.com/Aletech-Solutions/dsh-generative.git
dsh plugin --profile web add link:$PWD/dsh-generative
```

Restart `dsh web`. **Generative** shows up in the sidebar, below Automation tasks.

## 2. Point it at your servers

Create `~/.dsh/generative/config.json`:

```json
{
  "comfyUrl": "http://192.168.1.50:8188",
  "llmUrl": "http://127.0.0.1:8080/v1",
  "outDir": "~/Pictures/generative"
}
```

| Setting | Environment variable | Default | What it is |
|---|---|---|---|
| `comfyUrl` | `COMFY_URL` | `http://127.0.0.1:8188` | Your ComfyUI server |
| `llmUrl` | `GENERATIVE_LLM_URL` | `http://127.0.0.1:8080/v1` | OpenAI-compatible LLM server (`/chat/completions`) for Enhance, Improve, Ask and the LLM Assistant |
| `llmModel` | `GENERATIVE_LLM_MODEL` | *(empty: the server picks)* | The model those requests ask for. The picker on the page overrides it for your browser. Set it when the server holds several models, or when it answers a request without a model with an empty reply (vLLM does) |
| `audioLevel` | `GENERATIVE_AUDIO_LEVEL` | `on` | Finished speech is levelled to −16 LUFS and music to −14 LUFS, so clips in one project match. Needs ffmpeg on the dsh machine. `off` keeps files as the model made them |
| `videoUnet` | `GENERATIVE_VIDEO_UNET` | *(empty: the workflows' own loaders)* | `gguf` loads the H3 video models as Q5 GGUF files, for a 16 GB card. See [3.6](#36-optional-gguf-video-models-for-a-16-gb-card) |
| `outDir` | `GENERATIVE_OUT_DIR` | `<state dir>/outputs` | Where finished files are copied, one folder per day |
| `skillsDir` | `GENERATIVE_SKILLS_DIR` | *(empty: use the bundled workflows)* | Advanced: read `<skill>/workflows/*.api.json` from your own folder instead. A workflow missing there comes from the bundled copy |
| | `GENERATIVE_STATE_DIR` | `$DSH_HOME/generative` | Job list, uploads, canvases and this config file |
| | `DSH_HOME` | `~/.dsh` | dsh's own home. The state folder lives under it unless `GENERATIVE_STATE_DIR` says otherwise |

Environment variables win over the file. Restart dsh after a change. The status chip at the top of the page turns green with your GPU's name and VRAM when ComfyUI answers. `GET /generative/api/status` also reports the LLM server and default model, the video mode, and the files each tool is missing.

## 3. Set up your own ComfyUI server

Skip the parts you already have. The commands are for Linux; on Windows, the [ComfyUI portable build](https://github.com/comfyanonymous/ComfyUI/releases) covers steps 3.1 and 3.2.

### 3.1 Install ComfyUI

```sh
git clone https://github.com/comfyanonymous/ComfyUI.git
cd ComfyUI
python3 -m venv .venv && source .venv/bin/activate
# Pick the PyTorch build for your CUDA from https://pytorch.org/get-started/locally/
pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu128
pip install -r requirements.txt
```

### 3.2 Start it so dsh can reach it

```sh
python main.py --listen 0.0.0.0 --port 8188 --enable-manager
```

- `--listen 0.0.0.0` lets other machines on your network connect. If ComfyUI runs on the same machine as dsh, leave it out and keep the default `127.0.0.1`.
- `--enable-manager` turns on ComfyUI-Manager, which installs node packs and models from the UI.
- **ComfyUI has no login.** Anyone who can reach port 8188 can run jobs and read your outputs. Only open it to a network you trust: firewall it to your dsh machine's IP, or keep it on a VPN like Tailscale. Never forward it to the internet.

Check it from the dsh machine:

```sh
curl http://<comfy-host>:8188/system_stats
```

To start it at boot, wrap that command in a systemd service (Linux) or a scheduled task (Windows).

### 3.3 Install the custom node packs

Most nodes ship with ComfyUI. Four tools need an extra pack. Install them from **Manager → Custom Nodes Manager**, or clone them into `ComfyUI/custom_nodes/` and run `pip install -r requirements.txt` inside each one:

| Pack | Needed for |
|---|---|
| [kijai/ComfyUI-KJNodes](https://github.com/kijai/ComfyUI-KJNodes) | Reference to video (GGUF loader) |
| [numz/ComfyUI-SeedVR2_VideoUpscaler](https://github.com/numz/ComfyUI-SeedVR2_VideoUpscaler) | Upscale image, Upscale video |
| [1038lab/ComfyUI-QwenTTS](https://github.com/1038lab/ComfyUI-QwenTTS) | Voice clone and Voice Design (each downloads its own weights on first run, about 4.5 GB) |
| [PedroMarinhoDev/ComfyUI-Drama3](https://github.com/PedroMarinhoDev/ComfyUI-Drama3) | Drama 3 and Transcribe |
| [city96/ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF) | Only with `videoUnet: "gguf"` ([3.6](#36-optional-gguf-video-models-for-a-16-gb-card)) |

Restart ComfyUI after installing.

### 3.4 Download the models

Put each file in the folder shown, under `ComfyUI/models/`. The quickest way to find a download is to open the matching workflow from this repo's `workflows/` folder in ComfyUI (drag the `.api.json` onto the canvas): ComfyUI lists what's missing, and **Manager → Model Manager** or the official templates can fetch most of them. Sizes are what's on disk.

**Krea 2 Turbo** (`workflows/krea2/`)
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `krea2_turbo_fp8_scaled.safetensors` | 13 GB |
| `diffusion_models` | `krea2_turbo_int8_convrot.safetensors` (style reference only) | 13 GB |
| `text_encoders` | `qwen3vl_4b_fp8_scaled.safetensors` | 4.9 GB |
| `vae` | [`texture_fix_vae_for_qwen_image_1_and_krea_2_bf16.safetensors`](https://huggingface.co/madebyollin/texture-fix-vae-for-qwen-image-1-and-krea-2) | 254 MB |
| `loras` | `krea2_style_reference.safetensors` (style reference only) | 436 MB |

**Qwen-Image 2.1** (`workflows/qwen-image/`)
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `qwen_image_2.1_int8_convrot.safetensors` | 6.8 GB |
| `text_encoders` | `qwen3vl_8b_int8_convrot.safetensors` | 8.8 GB |
| `vae` | [`texture_fix_vae_for_qwen_image_2.1_bf16.safetensors`](https://huggingface.co/madebyollin/texture-fix-vae-for-qwen-image-2.1) | 676 MB |
| `loras` | Outpaint tool: [`qwen-image-2.1-outpaint-v2.safetensors`](https://huggingface.co/ausboss/Qwen-Image-2.1-Outpaint-LoRA) | 159 MB |
| `loras` | optional, Outfit swap: [`Qwen-Image-2.1-Outfit-Swap-Consistency-LoRA`](https://huggingface.co/ausboss/Qwen-Image-2.1-Outfit-Swap-Consistency-LoRA), saved as `qwen-image-2.1-outfit-swap.safetensors` | 159 MB |
| `loras` | optional, Next scene: `next_scene_step2500.safetensors` from [akhaliq](https://huggingface.co/akhaliq/Qwen-Image-2.1-Next-Scene-LoRA), saved as `qwen-image-2.1-next-scene.safetensors` | 336 MB |
| `loras` | optional, Restore photo: [`Qwen-Image-2.1-Restore-LoRA`](https://huggingface.co/ausboss/Qwen-Image-2.1-Restore-LoRA), saved as `qwen-image-2.1-restore.safetensors` | 159 MB |
| `loras` | optional, Camera angle: [`Qwen-Image-2.1-Multiple-Angles-LoRA`](https://huggingface.co/akhaliq/Qwen-Image-2.1-Multiple-Angles-LoRA) v2, saved as `qwen-image-2.1-multiple-angles-v2.safetensors`. Prompt with the view, such as "front-right quarter view, elevated shot" | 319 MB |
| `loras` | optional: `qwen-image-2.1-consistency.safetensors` and any other LoRA named in `lib/tools.js` (`QWEN_LORAS`) | |

The decoder replaces the stock `qwen_image_2.1_vae_bf16.safetensors`, which leaves a fine checkerboard in flat areas. On our test images it cut that pattern by 13 to 99 times. Camera angle kept the person in a real photo but turned a drawn character into someone else, and it can drop loose objects from the scene. The outpaint, outfit and restore LoRAs use the Qwen research licence, so check it before commercial use.

**FLUX.2 [dev]** (`workflows/flux2/`)
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `flux2_dev_fp8mixed.safetensors` | 33 GB |
| `text_encoders` | `mistral_3_small_flux2_fp8.safetensors` (the bf16 file is 33 GB; fp4 needs a Blackwell card) | 17 GB |
| `vae` | `flux2-vae.safetensors` (shared with TripoSplat and Ideogram 4) | 321 MB |
| `loras` | `Flux_2-Turbo-LoRA_comfyui.safetensors` (the Turbo pass only) | 2.6 GB |

**Ideogram 4** (`workflows/ideogram4/`)
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `ideogram4_int8_convrot.safetensors` | 8.9 GB |
| `diffusion_models` | `ideogram4_unconditional_int8_convrot.safetensors` (the CFG pass) | 8.9 GB |
| `text_encoders` | `qwen3vl_8b_fp8_scaled.safetensors` | 9.9 GB |
| `vae` | `flux2-vae.safetensors` | 321 MB |
| `loras` | `ideogram4_gray_screen_bypass.safetensors` (applied at −0.5) | |

Ideogram 4 can return a flat grey frame on some seeds. The tool already avoids the known causes: it defaults to 9:16 (1:1 came out grey on every seed tested), runs the bypass LoRA, and turns your sentence into the JSON caption the model reads, with quoted words and asked-for CAPITALS set as text. If a frame still comes out grey, change the seed.

**Upscale image / video** (`workflows/seedvr2-upscale/`)
| Folder | File | Size |
|---|---|---|
| `SEEDVR2` | `seedvr2_ema_3b-Q4_K_M.gguf` | 1.9 GB |
| `SEEDVR2` | `ema_vae_fp16.safetensors` | 479 MB |

**Remove background** (`workflows/remove-background/`, also used by 3D)
| Folder | File | Size |
|---|---|---|
| `background_removal` | `birefnet.safetensors` | 424 MB |

**Video: MiniMax H3** (`workflows/minimax-h3-video/`)
| Folder | File | Size | Used by |
|---|---|---|---|
| `text_encoders` | `qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors` | 15 GB | all H3 tools |
| `vae` | `minimax_h3_video_vae_fp16.safetensors` | 4.9 GB | all H3 tools |
| `vae` | `minimax_h3_audio_vae_fp32.safetensors` | 578 MB | all H3 tools |
| `diffusion_models` | `fastvideo_fasth3_8step_v2_pruned_int8_convrot.safetensors` | 21 GB | Text to video, Image to video (Fast) |
| `diffusion_models` | `minimax_h3_fl2va_pruned_int8_convrot.safetensors` | 20 GB | Image to video (Quality) |
| `unet` | `minimax_h3_ref2va_pruned-Q5_0.gguf` | 14 GB | Reference to video |
| `loras` | `minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors` | 1.9 GB | Reference to video |

**Music: ACE-Step 1.5** (`workflows/ace-step/`)
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `acestep_v1.5_xl_turbo_bf16.safetensors` (XL, the default) | 10 GB |
| `text_encoders` | `qwen_0.6b_ace15.safetensors` and `qwen_4b_ace15.safetensors` (XL) | 1.2 + 8.4 GB |
| `vae` | `ace_1.5_vae.safetensors` (XL) | 337 MB |
| `checkpoints` | `ace_step_1.5_turbo_aio.safetensors` (only for Model: Standard) | 10 GB |

**Music: MiniMax Music 3** (`workflows/minimax-music3/`, files from [Comfy-Org/MiniMax-Music-3](https://huggingface.co/Comfy-Org/MiniMax-Music-3))
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `minimax_music3_dit_fp16.safetensors` | 4.9 GB |
| `text_encoders` | `minimax_music3_text_encoder_pruned_int8_convrot.safetensors` | 9.2 GB |
| `vae` | `minimax_music3_dav.safetensors` | 217 MB |

Its community licence asks commercial products to show the name "MiniMax-Music3", and large companies to ask for permission.

**Sound effects: Stable Audio 3** (`workflows/stable-audio3/`, files from [Comfy-Org/stable-audio-3](https://huggingface.co/Comfy-Org/stable-audio-3), Stability community licence)
| Folder | File | Size |
|---|---|---|
| `checkpoints` | `stable_audio_3_medium_base.safetensors` | 9.2 GB |
| `text_encoders` | `t5gemma_b_b_ul2.safetensors` | 1.2 GB |

**Drama 3** (`workflows/drama3-tts/`)
| Folder | File | Size |
|---|---|---|
| `diffusion_models` | `drama3_int8experts_bf16.safetensors` | 37 GB |
| `vae` | `drama3_codec.safetensors` | 1.5 GB |
| `asr` | `qwen3_asr_0.6b_bf16.safetensors` (to transcribe a voice sample, and for Transcribe) | 1.5 GB |

**3D: TripoSplat** (`workflows/triposplat-3d/`)
| Folder | File | Size | Used by |
|---|---|---|---|
| `diffusion_models` | `triposplat_fp16.safetensors` | 707 MB | both |
| `vae` | `triposplat_vae_decoder_fp16.safetensors` | 550 MB | both |
| `vae` | `flux2-vae.safetensors` | 321 MB | both |
| `clip_vision` | `dino_v3_vit_h.safetensors` | 1.6 GB | both |
| `diffusion_models` | `z_image_turbo_bf16.safetensors` | 12 GB | Text to 3D |
| `text_encoders` | `qwen_3_4b.safetensors` | 7.5 GB | Text to 3D |
| `vae` | `ae.safetensors` | 320 MB | Text to 3D |

Using different files (a GGUF instead of fp8, a smaller text encoder)? Load the workflow in ComfyUI, swap the loader's file, export it again with **Workflow → Export (API)** over the same file name, and keep the node ids. The plugin sets inputs by node id.

### 3.5 Test it

Open **Generative** in dsh, pick **Krea 2 Turbo**, type a prompt and press **Generate**. The card shows the queue position, then each ComfyUI node as it runs, then the image. If it fails, the card shows ComfyUI's error, usually a missing model or node pack with its name.

### 3.6 Optional: GGUF video models for a 16 GB card

The H3 video workflows name int8 models of 20–21 GB. ComfyUI can run them on a 16 GB card by offloading part of the model to system RAM, which needs plenty of RAM and is slower. The same pruned models also exist as Q5 GGUF files. The two `Q5_0` files are 13.9 GB and fit in VRAM; the FastH3 one is 16.3 GB, so a 16 GB card still offloads a little of it. To use them:

1. Install [ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF).
2. Put these files in `ComfyUI/models/unet/`: `fastvideo_fasth3_8step_v2_pruned-Q5_K_M.gguf` (Text to video, Image to video Fast), `minimax_h3_fl2va_pruned-Q5_0.gguf` (Image to video Quality) and `minimax_h3_ref2va_pruned-Q5_0.gguf` (Reference to video, which uses it already).
3. Set `"videoUnet": "gguf"` in `config.json` (or `GENERATIVE_VIDEO_UNET=gguf`) and restart dsh.

Before each video job, the plugin swaps those loaders for ComfyUI-GGUF's `UnetLoaderGGUF`, so one node pack serves every video tool. Image, audio and 3D graphs are left alone. Without the setting, every graph goes to ComfyUI unchanged.

## 4. Optional: Enhance with a local LLM

Enhance turns a rough idea into the prompt format each tool wants: the block format for H3 video, an edit instruction for Qwen with references, tags plus lyrics for ACE-Step, a three-part caption plus lyrics for MiniMax Music 3, and stage cues for Drama 3. For every speech tool it also writes numbers, dates, prices and abbreviations out as words. The same server powers the canvas: the LLM Assistant box, **Improve** and the **Ask** bar. Any OpenAI-compatible server works; the Ask bar also needs tool calls, which llama.cpp turns on with `--jinja`. With llama.cpp and a vision model:

```sh
llama-server -m Qwen3-VL-8B-Instruct-Q4_K_M.gguf --mmproj mmproj-Qwen3-VL-8B-Instruct-f16.gguf \
  --host 0.0.0.0 --port 8080 -c 16384 -ngl 99 --jinja
```

Then set `llmUrl` to `http://<host>:8080/v1`. A bigger model builds better boards. Without a server, Enhance shows "Prompt helper unavailable" and everything else works as normal. If the LLM's answer for H3 comes back in the wrong shape, the plugin rebuilds the block format itself rather than send a broken prompt.

**Which model.** When the server lists its models (`GET <llmUrl>/models`), a picker appears next to **Enhance** and in the canvas **Ask** bar. Your choice is remembered in the browser and sent with Enhance, Improve, Ask and LLM Assistant runs. **LLM: default** asks for `llmModel` from the config, or for no model at all, which suits a llama.cpp server that holds one model. Servers that answer a request without a model with an empty reply, such as vLLM, need a model picked there or set in `llmModel`. When a request goes wrong, the error names the model it asked for, and a timeout names the server address it waited on.

## 5. Optional: let an LLM build boards (MCP)

The canvas Ask bar needs nothing extra. This section is for building boards from an assistant outside the page, such as a dsh chat, Claude Code or any other MCP client.

`bin/generative-mcp.js` is an MCP server that lets an LLM build, change and run canvases from plain language. Ask your assistant for "a 6 s video of a red fox at dawn with sound, upscaled, plus a calm piano track" and it picks the models, writes the prompts, adds the boxes and wires them. The new board opens in **Generative › Canvas** while you watch. When the assistant changes the board you have open, the change shows up live with a note, and Ctrl+Z undoes it.

| Tool | What it does |
|---|---|
| `list_models` | Node types, every model with its inputs, output and allowed settings, the wiring rules and the templates. The assistant calls this first. |
| `list_canvases` | Your boards, and which one is open or was built last. |
| `get_canvas` | One board as the assistant sees it: boxes, prompts, settings, wires, run status, results (file paths and LLM text), and what is still missing. |
| `create_canvas` | A new board from boxes and wires (laid out automatically), or from a template. It can run the board straight away. |
| `edit_canvas` | Add, update or remove boxes and wires, or rename a board, in one step. Without an id it edits the board you have open. |
| `run_canvas` | Run a board or some of its boxes, optionally waiting up to 10 minutes for the results. |
| `stop_canvas` | Stop a running board. |

The server checks what the LLM sends before it touches the board: unknown models, unknown settings, values outside a slider's range (clamped), wires whose kinds don't fit, loops, and prompts that are still empty. It answers with warnings the LLM can act on. File boxes accept local paths and upload them for you. The open page and the assistant never overwrite each other. Every save carries a revision, and a stale save is reloaded instead of applied.

The server has no dependencies and needs Node 18+. It talks to the plugin's routes in your running dsh, so run it on the same machine as dsh. `GENERATIVE_URL` points at dsh's web server and defaults to `http://127.0.0.1:3080`.

**In dsh**, add it to your web profile's `cordis.patch.yml` (`~/.dsh/profiles/web/cordis.patch.yml`). If the file already has a `- insert:` list, add the entry to it:

```yaml
- insert:
    - id: mcp-generative
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: generative
        transport: stdio
        command: node
        args: [ '/path/to/dsh-generative/bin/generative-mcp.js' ]
        env:
          GENERATIVE_URL: 'http://127.0.0.1:3080'
        failOnStartupError: false
```

dsh picks the change up on its own; `dsh --dump-config` shows whether it composed.

**In other clients**, use the same command. For example, Claude Code:

```sh
claude mcp add generative -e GENERATIVE_URL=http://127.0.0.1:3080 -- node /path/to/dsh-generative/bin/generative-mcp.js
```

or any client that takes a JSON config:

```json
{ "mcpServers": { "generative": { "command": "node", "args": ["/path/to/dsh-generative/bin/generative-mcp.js"], "env": { "GENERATIVE_URL": "http://127.0.0.1:3080" } } } }
```

It works with local models that support tool calls. It was tested with Qwen through llama.cpp, which built and then edited a board from a single request each time.

## Running dsh under a service account

If dsh runs as a system service (its own user, perhaps behind a reverse proxy) rather than in your terminal:

- **State.** The job list, uploads and canvases go to `$DSH_HOME/generative`, under dsh's own home, which a deployment keeps writable. Set `GENERATIVE_STATE_DIR` to put them somewhere else.
- **Reverse proxy.** The routes only answer loopback hosts and the hosts dsh was started with `--trusted-host <host>`. The plugin checks that list on every request, so start dsh with your public host name if a proxy forwards the `Host` header. A host that isn't on the list gets 403.
- **Kokoro.** `uv` is looked up in the account's `~/.local/bin`, then in `$DSH_HOME/.local/bin`, then on `PATH`. If the account's HOME is read-only, the voice process gets its own HOME in `<state dir>/kokoro-home` for uv's cache, the Python environment and the model files. On a normal desktop it keeps your HOME, so what you already downloaded is reused. A missing `uv` shows up on the card as "uv not found".

## How it works

```
browser (dsh web)                dsh host process                    your GPU machine
┌──────────────────┐   /generative/api/*   ┌──────────────────┐   HTTP + WebSocket  ┌──────────┐
│ lib/client.js    │ ───────────────────▶ │ lib/index.js     │ ─────────────────▶ │ ComfyUI  │
│ Generative page  │ ◀─────────────────── │ jobs, uploads,   │ ◀───────────────── │ :8188    │
└──────────────────┘   live job updates   │ copies outputs   │   progress, files   └──────────┘
      MCP client (any LLM) ─ stdio ─▶ bin/generative-mcp.js ─ HTTP ─▶ │ canvases, flows  │
                                          │ lib/tools.js     │ ─ /chat/completions ▶ llama.cpp (Enhance, Improve, Ask, LLM box)
                                          │ lib/prompting.js │ ─ uv run ──────────▶ Kokoro (local CPU)
                                          └──────────────────┘
```

| File | Role |
|---|---|
| `lib/index.js` | Host half. Routes under `/generative/api` (catalog, status, jobs, run, upload, cancel, delete, favourite, enhance, canvases, flows) and `/generative/file`; the full list is at the top of the file. Loads a workflow, sets its inputs, uploads reference files to ComfyUI, queues it, follows progress over ComfyUI's WebSocket (with a `/queue` + `/history` check for missed events) and copies the outputs. Runs canvas flows in dependency order. Jobs are kept in `jobs.json` (last 600), canvases in `canvases/`. |
| `lib/tools.js` | The 17 tools: form fields for the page, the inputs each one takes, the model files some of them declare, and a `build()` that picks a workflow and lists the node inputs to set. Also the seed range and the GGUF video rewrite. |
| `lib/builder.js` | Turns a description of boxes and wires (from the Ask bar or the MCP server) into a checked, laid-out canvas. |
| `lib/assistant.js` | What an LLM reads and calls to build boards: the node and wire schemas (shared with the MCP server), a compact model guide, the Ask and Improve instructions. |
| `lib/templates.js` | The six starter boards. |
| `bin/generative-mcp.js` | The MCP server (section 5). |
| `lib/prompting.js` | Enhance: reads what you gave it (references, quoted dialogue, lyrics, language) and asks the LLM for the right format per tool. |
| `lib/client.js` | The page itself, plain `React.createElement`, no build step. |
| `workflows/` | ComfyUI API workflows, one folder per tool family. |
| `scripts/kokoro_tts.py` | Kokoro-82M ONNX text to speech, run with `uv run --script --frozen` from its lock file, `kokoro_tts.py.lock`. |
| `tests/` | `npm test`: the request fence, the state folder, the LLM model choice and timeouts, seeds, the GGUF rewrite, Kokoro, the FLUX.2 and Ideogram 4 graphs, and the missing-model check. Everything runs against fakes, with no network. |
| `cordis.patch.yml` | Mounts the host half into dsh. |

The routes only answer requests from loopback hosts (plus any host dsh was started with `--trusted-host`) and from the same origin, like dsh's own media preview, so other machines on your network can't drive your GPU through dsh.

## Troubleshooting

- **"ComfyUI offline" chip**: hover it to see the URL it's trying. Run `curl <comfyUrl>/system_stats` from the dsh machine. If that fails, check `--listen` and your firewall.
- **"Value not in list" or "missing node type" on a card**: a model file or node pack from section 3 is missing. The error names it.
- **A tool shows "Needs models"**: ComfyUI doesn't list one of the files it needs. The tool's panel names each file and folder. Once the files are in place, the tool unlocks within a minute.
- **"Seed must be a whole number between 0 and 4294967295"**: every seed stays in that range, because the SeedVR2 upscaler accepts nothing larger. Clear the seed field for a random one. Seeds reused from jobs made before 0.3.0 can be too large.
- **Enhance says "returned nothing and no model is chosen"**: the LLM server wants a model name. Pick one next to Enhance or set `llmModel`.
- **"timeout: http://…"**: the LLM server at that address gave no answer within the limit (3 minutes for Enhance and Improve, 4 for Ask).
- **Every request answers 403 behind a proxy**: start dsh with `--trusted-host <your host>`; see [Running dsh under a service account](#running-dsh-under-a-service-account).
- **Out of memory on video**: close other GPU apps and try a shorter duration or a smaller aspect ratio. H3 needs the full 16 GB.
- **Kokoro fails**: install `uv` (0.6 or newer). The first run needs to reach PyPI and GitHub once to install the pinned packages and download the model. "sha256 mismatch" means the download was broken or changed, and the file was deleted. Run it again.
- **A tool stopped working after you edited a workflow**: the node ids changed. Put them back or update `build()` in `lib/tools.js`.

## Development

```sh
npm test            # every tests/test-*.mjs, each in its own node process
node tests/run.mjs seed   # only the files whose name contains "seed"
```

The tests need Node 22+ and `python3` (for the Kokoro download check). They start the host half on a fake dsh context and fake ComfyUI and LLM servers, so they run offline and never touch your real state. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

After changing Kokoro's dependencies, regenerate the lock with `uv lock --script scripts/kokoro_tts.py`.

## Credits

Several fixes and the FLUX.2 and Ideogram 4 tools in 0.3.0 come from [wizardeur/dsh-generative](https://github.com/wizardeur/dsh-generative), a fork that runs this plugin on a dsh server deployment. The changelog names each one.

## License

MIT. The models keep their own licenses; check each one before using its outputs commercially.
