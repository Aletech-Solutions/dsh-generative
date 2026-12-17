/**
 * dsh-generative — browser half.
 *
 * Adds a "Generative" row right under Automation tasks (sidebar.panellist,
 * order 11) and a full-page studio in the `main` slot: pick a category and a
 * model, drop references, write a prompt, generate; results stream into a
 * gallery with live ComfyUI progress and one-click follow-ups (animate,
 * extend, upscale, to 3D, remove background, use as reference).
 *
 * The Canvas view is a node board in the style of Higgsfield Canvas: prompt,
 * reference, model, LLM and note nodes wired output → input. The host runs
 * the graph in dependency order (see lib/index.js, /generative/api/flow/*).
 *
 * Plain React.createElement, no build step. Talks only to the host half's
 * /generative routes.
 */
window.__ModuleLoader__.load({
  id: "@local/dsh-generative",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    var React = require("react");
    var h = React.createElement;
    var useState = React.useState, useEffect = React.useEffect, useRef = React.useRef,
      useMemo = React.useMemo, useCallback = React.useCallback;

    var PANEL_ID = "generative";
    var NS = "generative";
    var STORAGE_KEY = "dsh-generative:ui";

    // ── icons (24px stroke set) ──────────────────────────────────────────────
    var ICONS = {
      sparkles: "M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15zM5 2l.6 1.4L7 4l-1.4.6L5 6l-.6-1.4L3 4l1.4-.6L5 2z",
      image: "M3 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 15l-5-5L5 21",
      video: "M15 10l5-3v10l-5-3M3 7a2 2 0 012-2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z",
      audio: "M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM21 16a3 3 0 11-6 0 3 3 0 016 0z",
      "3d": "M12 2l9 5v10l-9 5-9-5V7l9-5zM12 22V12M21 7l-9 5-9-5",
      upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
      x: "M6 6l12 12M18 6L6 18",
      download: "M12 4v12M7 11l5 5 5-5M4 20h16",
      star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3z",
      trash: "M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3",
      refresh: "M20 11a8 8 0 10-2.3 5.7M20 4v7h-7",
      wand: "M15 4V2M15 10V8M11 6h2M17 6h2M4 20L14 10M18.5 2.5l3 3",
      film: "M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4",
      copy: "M9 9h11v11H9zM5 15H4V4h11v1",
      play: "M7 4l13 8-13 8V4z",
      dice: "M4 4h16v16H4zM8.5 8.5h.01M15.5 15.5h.01M15.5 8.5h.01M8.5 15.5h.01M12 12h.01",
      chat: "M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z",
      cutout: "M6 3v12a3 3 0 003 3h12M3 6h12a3 3 0 013 3v12",
      expand: "M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7",
      ref: "M12 5v14M5 12h14",
      stop: "M6 6h12v12H6z",
      alert: "M12 8v5M12 16h.01M10.3 3.9L2 18a2 2 0 001.7 3h16.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
      cpu: "M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2M7 5h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2zM9 9h6v6H9z",
      type: "M5 7V4h14v3M12 4v16M9 20h6",
      note: "M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h5",
      flow: "M3 5h6v5H3zM15 14h6v5h-6zM9 7.5h3a2 2 0 012 2v5a2 2 0 002 2",
      undo: "M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3",
      redo: "M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3",
      hand: "M8 13V5.5a1.5 1.5 0 013 0V11M11 10V4.5a1.5 1.5 0 013 0V11M14 10.5V6a1.5 1.5 0 013 0v7a7 7 0 01-7 7h-.5a6 6 0 01-4.6-2.2L3.5 15a1.5 1.5 0 012.3-1.9L8 15.5",
      pointer: "M5 3l14 7-6 2-2 6L5 3z",
      plus: "M12 5v14M5 12h14",
      minus: "M5 12h14",
      fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
      map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
      back: "M15 18l-6-6 6-6",
      grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
      text: "M4 6h16M4 10h16M4 14h10M4 18h7",
    };

    function Icon(props) {
      var size = props.size || 16;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: props.fill ? "currentColor" : "none",
        stroke: "currentColor", strokeWidth: props.stroke || 1.8, strokeLinecap: "round", strokeLinejoin: "round",
        className: props.className, "aria-hidden": "true",
      }, h("path", { d: ICONS[props.name] || ICONS.sparkles }));
    }

    function SidebarIcon(props) {
      return h(Icon, { name: "sparkles", size: props.size || 16 });
    }

    // ── helpers ──────────────────────────────────────────────────────────────
    function fileUrl(path, download) {
      return "/generative/file?path=" + encodeURIComponent(path) + (download ? "&download=1" : "");
    }

    function api(path, body, signal) {
      var init = body === undefined ? {} : {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      };
      if (signal) init.signal = signal;
      return fetch("/generative/api/" + path, init).then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
          return data;
        });
      });
    }

    function uploadFile(file) {
      return fetch("/generative/api/upload?name=" + encodeURIComponent(file.name || "paste.png"), {
        method: "POST", headers: { "content-type": "application/octet-stream" }, body: file,
      }).then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.error || "upload failed");
          return data;
        });
      });
    }

    function loadUi() {
      try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch (e) { return {}; }
    }
    function saveUi(value) {
      // Merged into what is stored, so the Studio state and the LLM model choice never overwrite each other.
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.assign(loadUi(), value))); } catch (e) { /* storage off */ }
    }

    // ── LLM model choice (Enhance, Improve, Ask, the LLM Assistant node) ─────
    // The host names this model in every LLM request; "" means its configured
    // default (or none, for a server that holds one model).
    var llmModelsPromise = null;
    function fetchLlmModels() {
      if (!llmModelsPromise) llmModelsPromise = api("llm-models").catch(function () { llmModelsPromise = null; return { models: [] }; });
      return llmModelsPromise;
    }
    function chosenLlmModel() { return String(loadUi().llmModel || ""); }
    /** A small picker for the LLM model. Hidden while the server lists no models. */
    function LlmPicker(props) {
      var _i = useState(null), info = _i[0], setInfo = _i[1];
      var _m = useState(chosenLlmModel), model = _m[0], setModel = _m[1];
      useEffect(function () {
        var alive = true;
        fetchLlmModels().then(function (d) { if (alive) setInfo(d); });
        return function () { alive = false; };
      }, []);
      var list = info && Array.isArray(info.models) ? info.models : [];
      if (list.length === 0) return null;
      var value = list.indexOf(model) === -1 ? "" : model;
      return h("select", {
        className: cx("gx-model", props.className), value: value, disabled: props.disabled,
        title: "The LLM model that Enhance, Improve, Ask and the LLM Assistant use", "aria-label": "LLM model",
        onChange: function (e) { setModel(e.target.value); saveUi({ llmModel: e.target.value }); },
      }, [h("option", { key: "", value: "" }, info.model ? "LLM: default (" + info.model + ")" : "LLM: server default")].concat(list.map(function (m) {
        return h("option", { key: m, value: m }, m);
      })));
    }

    var ACTIVE = { submitting: 1, queued: 1, running: 1 };
    var KIND_RANK = { video: 0, image: 1, audio: 2, model: 3, file: 4 };

    function primaryOutput(job) {
      var outs = (job.outputs || []).slice();
      outs.sort(function (a, b) { return (KIND_RANK[a.kind] || 9) - (KIND_RANK[b.kind] || 9); });
      return outs[0] || null;
    }
    function firstOfKind(job, kind) {
      return (job.outputs || []).find(function (o) { return o.kind === kind; }) || null;
    }
    function kindOfPath(path) {
      var ext = (path.split(".").pop() || "").toLowerCase();
      if (["png", "jpg", "jpeg", "webp", "gif"].indexOf(ext) !== -1) return "image";
      if (["mp4", "webm", "mov", "mkv"].indexOf(ext) !== -1) return "video";
      if (["mp3", "wav", "flac", "ogg", "opus", "m4a"].indexOf(ext) !== -1) return "audio";
      return "file";
    }
    function fmtSecs(s) {
      s = Math.max(0, Math.round(s));
      if (s < 60) return s + "s";
      return Math.floor(s / 60) + "m " + String(s % 60).padStart(2, "0") + "s";
    }
    function fmtAgo(ms) {
      var s = (Date.now() - ms) / 1000;
      if (s < 60) return "just now";
      if (s < 3600) return Math.floor(s / 60) + " min ago";
      if (s < 86400) return Math.floor(s / 3600) + " h ago";
      return new Date(ms).toLocaleDateString();
    }
    function defaultsFor(tool) {
      var out = {};
      (tool.fields || []).forEach(function (f) { out[f.key] = f.default; });
      return out;
    }
    function aspectBox(a) {
      var p = String(a).split(":"), w = Number(p[0]), hh = Number(p[1]);
      var s = 14 / Math.max(w, hh);
      return { width: Math.max(5, w * s) + "px", height: Math.max(5, hh * s) + "px" };
    }
    function cx() {
      return Array.prototype.filter.call(arguments, Boolean).join(" ");
    }

    // ── fields ───────────────────────────────────────────────────────────────
    function Field(props) {
      var f = props.field, value = props.value, set = props.onChange;
      var control;
      if (f.type === "aspect") {
        control = h("div", { className: "gx-aspects" }, f.options.map(function (a) {
          return h("button", {
            key: a, type: "button", className: cx("gx-aspect", value === a && "is-on"), onClick: function () { set(a); }, title: a,
          }, h("span", { className: "gx-aspect-box", style: aspectBox(a) }), h("span", null, a));
        }));
      } else if (f.type === "segment") {
        control = h("div", { className: "gx-seg" }, f.options.map(function (o) {
          return h("button", {
            key: String(o[0]), type: "button", className: cx(String(value) === String(o[0]) && "is-on"), onClick: function () { set(o[0]); },
          }, o[1]);
        }));
      } else if (f.type === "select") {
        control = h("div", { className: "gx-select" },
          h("select", { value: value == null ? "" : value, onChange: function (e) { set(e.target.value); } },
            f.options.map(function (o) { return h("option", { key: o[0], value: o[0] }, o[1]); })));
      } else if (f.type === "slider") {
        control = h("div", { className: "gx-slider" },
          h("input", {
            type: "range", min: f.min, max: f.max, step: f.step, value: value,
            onChange: function (e) { set(Number(e.target.value)); },
            style: { "--gx-fill": ((Number(value) - f.min) / (f.max - f.min) * 100) + "%" },
          }),
          h("span", { className: "gx-slider-val" }, (f.step < 1 ? Number(value).toFixed(2) : value) + (f.unit || "")));
      } else if (f.type === "textarea") {
        control = h("textarea", {
          className: "gx-textarea gx-lyrics", rows: 6, value: value || "", placeholder: f.placeholder,
          onChange: function (e) { set(e.target.value); },
        });
      } else if (f.type === "seed") {
        control = h("div", { className: "gx-seed" },
          h("input", {
            type: "number", placeholder: "Random", value: value == null ? "" : value,
            onChange: function (e) { set(e.target.value === "" ? null : Number(e.target.value)); },
          }),
          h("button", {
            type: "button", className: "gx-icon-btn", title: value == null ? "Lock a seed" : "Back to random",
            onClick: function () { set(value == null ? Math.floor(Math.random() * 1e9) : null); },
          }, h(Icon, { name: value == null ? "dice" : "x", size: 15 })));
      }
      return h("div", { className: cx("gx-field", "gx-field-" + f.type) },
        h("label", { className: "gx-label" }, f.label), control);
    }

    // ── reference slots ──────────────────────────────────────────────────────
    function RefSlots(props) {
      var spec = props.spec, refs = props.refs;
      var inputRef = useRef(null);
      var _d = useState(false), drag = _d[0], setDrag = _d[1];
      if (!spec || !spec.max) return null;
      var full = refs.length >= spec.max;
      function onDrop(e) {
        e.preventDefault();
        setDrag(false);
        var path = e.dataTransfer.getData("application/x-generative-path");
        if (path) return props.onAddPath(path);
        props.onFiles(Array.prototype.slice.call(e.dataTransfer.files || []));
      }
      var accept = spec.accept === "video" ? "video/*" : spec.accept === "audio" ? "audio/*,video/*" : "image/*";
      return h("div", { className: "gx-refs" },
        h("div", { className: "gx-label" }, spec.label,
          h("span", { className: "gx-dim" }, spec.min ? " · required" : " · optional", spec.max > 1 ? " · up to " + spec.max : "")),
        h("div", { className: "gx-ref-row" },
          refs.map(function (r, i) {
            return h("div", { key: r.path, className: "gx-ref" },
              r.kind === "video"
                ? h("video", { src: fileUrl(r.path), muted: true, playsInline: true, preload: "metadata" })
                : r.kind === "audio"
                  ? h("button", { type: "button", className: "gx-ref-audio", title: "Play " + (r.name || "sample"), onClick: function (e) { var a = e.currentTarget.querySelector("audio"); if (a) a.paused ? a.play() : a.pause(); } },
                      h(Icon, { name: "audio", size: 22 }), h("audio", { src: fileUrl(r.path), preload: "none" }))
                  : h("img", { src: fileUrl(r.path), alt: "" }),
              h("span", { className: "gx-ref-n" }, spec.slots && spec.slots[i] ? spec.slots[i] : i + 1),
              h("button", { type: "button", className: "gx-ref-x", title: "Remove", onClick: function () { props.onRemove(i); } },
                h(Icon, { name: "x", size: 12, stroke: 2.4 })));
          }),
          full ? null : h("button", {
            type: "button",
            className: cx("gx-ref-drop", drag && "is-drag", refs.length === 0 && "is-wide"),
            onClick: function () { inputRef.current && inputRef.current.click(); },
            onDragOver: function (e) { e.preventDefault(); setDrag(true); },
            onDragLeave: function () { setDrag(false); },
            onDrop: onDrop,
          },
            h(Icon, { name: props.uploading ? "refresh" : "upload", size: 18, className: props.uploading ? "gx-spin" : "" }),
            refs.length > 0 && spec.slots && spec.slots[refs.length] ? h("span", { className: "gx-ref-slot" }, spec.slots[refs.length], refs.length >= (spec.min || 0) ? h("span", { className: "gx-dim" }, " · optional") : null) : null,
            refs.length === 0 ? h("span", null, "Drop, paste or ", h("u", null, "browse"), spec.accept === "video" ? " a video" : spec.accept === "audio" ? " a voice sample (audio or video)" : " an image",
              h("br"), h("span", { className: "gx-dim" }, "or drag a result from the gallery")) : null),
          h("input", {
            ref: inputRef, type: "file", accept: accept, multiple: spec.max > 1, hidden: true,
            onChange: function (e) { props.onFiles(Array.prototype.slice.call(e.target.files || [])); e.target.value = ""; },
          })));
    }

    // ── gallery card ─────────────────────────────────────────────────────────
    function Progress(props) {
      var job = props.job, now = props.now;
      var elapsed = job.startedAt ? (now - job.startedAt) / 1000 : 0;
      var frac = null, label;
      if (job.status === "submitting") label = "Uploading…";
      else if (job.status === "queued") label = job.queuePos ? "In queue · #" + job.queuePos : "Queued";
      else {
        var stage = job.stage || "Starting";
        if (job.progress && job.progress.max) {
          frac = job.progress.value / job.progress.max;
          label = stage + " · " + job.progress.value + "/" + job.progress.max;
        } else label = stage;
      }
      var overall = job.status === "running" && job.eta ? Math.min(0.97, elapsed / job.eta) : null;
      return h("div", { className: "gx-progress" },
        h("div", { className: "gx-progress-glow" }),
        h("div", { className: "gx-progress-body" },
          h("div", { className: "gx-progress-ring" }, h(Icon, { name: "sparkles", size: 22 })),
          h("div", { className: "gx-progress-label" }, label),
          h("div", { className: "gx-progress-time" },
            job.status === "running" ? fmtSecs(elapsed) + (job.eta ? " · ~" + fmtSecs(Math.max(0, job.eta - elapsed)) + " left" : "") : ""),
          h("div", { className: "gx-bar" },
            h("div", { className: cx("gx-bar-fill", overall == null && frac == null && "is-indet"), style: { width: ((frac != null ? frac : overall || 0) * 100) + "%" } })),
          frac != null && overall != null ? h("div", { className: "gx-bar gx-bar-thin" }, h("div", { className: "gx-bar-fill", style: { width: overall * 100 + "%" } })) : null));
    }

    function Media(props) {
      var out = props.out, job = props.job;
      if (!out && job.text != null) return h("div", { className: "gx-textcard" }, h(Icon, { name: "text", size: 16 }), h("p", null, job.text));
      if (!out) return h("div", { className: "gx-media-empty" }, h(Icon, { name: "alert", size: 20 }));
      if (out.kind === "image") return h("img", { src: fileUrl(out.path), alt: job.prompt, loading: "lazy", draggable: false });
      if (out.kind === "video") {
        return h("video", {
          src: fileUrl(out.path), muted: true, loop: true, playsInline: true, preload: "metadata",
          onMouseEnter: function (e) { e.currentTarget.play().catch(function () {}); },
          onMouseLeave: function (e) { e.currentTarget.pause(); },
        });
      }
      if (out.kind === "audio") {
        var hue = (job.id.charCodeAt(0) * 7 + job.id.charCodeAt(1) * 13) % 360;
        return h("div", { className: "gx-audio", style: { "--gx-hue": hue } },
          h("div", { className: "gx-wave" }, Array.from({ length: 28 }, function (_, i) {
            var v = 0.25 + 0.75 * Math.abs(Math.sin((i + 1) * (hue % 7 + 3) * 0.37));
            return h("span", { key: i, style: { height: Math.round(v * 100) + "%" } });
          })),
          h("audio", { src: fileUrl(out.path), controls: true, preload: "none", onClick: function (e) { e.stopPropagation(); } }));
      }
      return h("div", { className: "gx-media-empty" }, h(Icon, { name: "3d", size: 34 }), h("span", null, out.name));
    }

    function Card(props) {
      var job = props.job, act = props.act;
      var active = !!ACTIVE[job.status];
      var out = primaryOutput(job);
      var draggablePath = out && (out.kind === "image" || out.kind === "video" || out.kind === "audio") ? out.path : null;
      var copyText = !out && job.text ? job.text : null;
      return h("div", {
        className: cx("gx-card", "gx-card-" + job.cat, active && "is-active", job.status === "error" && "is-error"),
        draggable: !!draggablePath,
        onDragStart: function (e) {
          if (!draggablePath) return;
          e.dataTransfer.setData("application/x-generative-path", draggablePath);
          e.dataTransfer.effectAllowed = "copy";
        },
      },
        h("div", { className: "gx-card-media", onClick: function () { if (!active) act("open", job); } },
          active ? h(Progress, { job: job, now: props.now })
            : job.status === "done" ? h(Media, { out: out, job: job })
            : h("div", { className: "gx-card-fail" }, h(Icon, { name: job.status === "cancelled" ? "stop" : "alert", size: 20 }),
              h("span", null, job.error || job.status)),
          job.status === "done" && (job.outputs || []).length > 1 ? h("span", { className: "gx-count" }, (job.outputs || []).length + " files") : null,
          h("span", { className: "gx-chip-tool" }, job.label),
          job.favorite ? h("span", { className: "gx-fav-dot" }, h(Icon, { name: "star", size: 12, fill: true })) : null),
        h("div", { className: "gx-card-foot" },
          h("div", { className: "gx-card-prompt", title: job.prompt }, job.prompt || h("span", { className: "gx-dim" }, job.label)),
          h("div", { className: "gx-card-actions" },
            active
              ? h("button", { className: "gx-icon-btn", title: "Cancel", onClick: function () { act("cancel", job); } }, h(Icon, { name: "stop", size: 14 }))
              : [
                h("button", { key: "r", className: "gx-icon-btn", title: "Reuse settings", onClick: function () { act("reuse", job); } }, h(Icon, { name: "refresh", size: 14 })),
                job.status === "done" ? h("button", { key: "f", className: cx("gx-icon-btn", job.favorite && "is-fav"), title: "Favorite", onClick: function () { act("favorite", job); } }, h(Icon, { name: "star", size: 14, fill: job.favorite })) : null,
                job.status === "done" && out ? h("a", { key: "d", className: "gx-icon-btn", title: "Download", href: fileUrl(out.path, true) }, h(Icon, { name: "download", size: 14 })) : null,
                copyText ? h("button", { key: "c", className: "gx-icon-btn", title: "Copy text", onClick: function () { act("copy", job, copyText, "text"); } }, h(Icon, { name: "copy", size: 14 })) : null,
                h("button", { key: "x", className: "gx-icon-btn", title: "Delete", onClick: function () { act("delete", job); } }, h(Icon, { name: "trash", size: 14 })),
              ])));
    }

    // ── viewer ───────────────────────────────────────────────────────────────
    function Viewer(props) {
      var job = props.job, act = props.act;
      var _s = useState(0), sel = _s[0], setSel = _s[1];
      var outs = (job.outputs || []).slice().sort(function (a, b) { return (KIND_RANK[a.kind] || 9) - (KIND_RANK[b.kind] || 9); });
      var out = outs[sel] || outs[0];
      useEffect(function () {
        function onKey(e) { if (e.key === "Escape") props.onClose(); }
        window.addEventListener("keydown", onKey);
        return function () { window.removeEventListener("keydown", onKey); };
      }, []);
      var img = firstOfKind(job, "image"), vid = firstOfKind(job, "video");
      var follow = [];
      if (img) {
        follow.push(["Animate", "film", function () { act("follow", job, "h3-i2v", img.path); }]);
        follow.push(["Characters → video", "video", function () { act("follow", job, "h3-r2v", img.path); }]);
        follow.push(["Edit with Qwen", "wand", function () { act("follow", job, "qwen-image", img.path); }]);
        follow.push(["Upscale", "expand", function () { act("follow", job, "upscale-image", img.path, true); }]);
        follow.push(["Remove BG", "cutout", function () { act("follow", job, "rmbg", img.path, true); }]);
        follow.push(["To 3D", "3d", function () { act("follow", job, "image-3d", img.path, true); }]);
      }
      if (vid && job.cat === "video") {
        follow.push(["Extend", "film", function () { act("extend", job, vid.path); }]);
        follow.push(["Upscale video", "expand", function () { act("follow", job, "upscale-video", vid.path, true); }]);
      }
      var params = Object.keys(job.params || {}).filter(function (k) { return job.params[k] !== "" && job.params[k] != null && k !== "lyrics"; });
      return h("div", { className: "gx-viewer", onClick: props.onClose },
        h("div", { className: "gx-viewer-box", onClick: function (e) { e.stopPropagation(); } },
          h("div", { className: "gx-viewer-stage" },
            !out && job.text != null ? h("div", { className: "gx-viewer-text" }, job.text)
              : !out ? null
              : out.kind === "image" ? h("img", { src: fileUrl(out.path), alt: job.prompt })
              : out.kind === "video" ? h("video", { src: fileUrl(out.path), controls: true, autoPlay: true, loop: true, playsInline: true })
              : out.kind === "audio" ? h("div", { className: "gx-viewer-audio" }, h(Icon, { name: "audio", size: 48 }), h("audio", { src: fileUrl(out.path), controls: true, autoPlay: true }))
              : h("div", { className: "gx-viewer-file" }, h(Icon, { name: "3d", size: 56 }), h("div", null, out.name),
                h("a", { className: "gx-btn", href: fileUrl(out.path, true) }, h(Icon, { name: "download", size: 15 }), "Download")),
            h("button", { className: "gx-viewer-close", onClick: props.onClose, title: "Close (Esc)" }, h(Icon, { name: "x", size: 18 }))),
          h("aside", { className: "gx-viewer-side" },
            h("div", { className: "gx-viewer-tool" }, h(Icon, { name: job.cat === "text" ? "text" : job.cat, size: 15 }), job.label,
              h("span", { className: "gx-dim" }, " · ", fmtAgo(job.createdAt),
                job.finishedAt && job.startedAt ? " · took " + fmtSecs((job.finishedAt - job.startedAt) / 1000) : "")),
            job.prompt ? h("div", { className: "gx-viewer-prompt" }, job.prompt) : null,
            job.params && job.params.lyrics ? h("pre", { className: "gx-viewer-lyrics" }, job.params.lyrics) : null,
            h("div", { className: "gx-viewer-params" }, params.map(function (k) {
              return h("span", { key: k, className: "gx-pill" }, h("b", null, k), " ", String(job.params[k]));
            })),
            outs.length > 1 ? h("div", { className: "gx-viewer-files" },
              h("div", { className: "gx-label" }, "Files"),
              outs.map(function (o, i) {
                return h("div", { key: o.path, className: cx("gx-file", i === sel && "is-on") },
                  h("button", { className: "gx-file-main", onClick: function () { setSel(i); } }, h(Icon, { name: o.kind === "model" ? "3d" : o.kind, size: 14 }), h("span", null, o.name)),
                  h("a", { className: "gx-icon-btn", href: fileUrl(o.path, true), title: "Download" }, h(Icon, { name: "download", size: 13 })));
              })) : null,
            follow.length ? h("div", { className: "gx-viewer-follow" },
              h("div", { className: "gx-label" }, "Continue with"),
              h("div", { className: "gx-follow-grid" }, follow.map(function (f) {
                return h("button", { key: f[0], className: "gx-follow", onClick: f[2] }, h(Icon, { name: f[1], size: 15 }), f[0]);
              }))) : null,
            h("div", { className: "gx-viewer-actions" },
              h("button", { className: "gx-btn", onClick: function () { act("reuse", job); props.onClose(); } }, h(Icon, { name: "refresh", size: 15 }), "Reuse"),
              out ? h("button", { className: "gx-btn", onClick: function () { act("copy", job, out.path); } }, h(Icon, { name: "copy", size: 15 }), "Copy path") : null,
              !out && job.text ? h("button", { className: "gx-btn", onClick: function () { act("copy", job, job.text, "text"); } }, h(Icon, { name: "copy", size: 15 }), "Copy text") : null,
              out ? h("button", { className: "gx-btn", onClick: function () { act("chat", job, out.path); } }, h(Icon, { name: "chat", size: 15 }), "Use in chat") : null,
              out ? h("a", { className: "gx-btn", href: fileUrl(out.path, true) }, h(Icon, { name: "download", size: 15 }), "Download") : null,
              h("button", { className: cx("gx-btn", job.favorite && "is-fav"), onClick: function () { act("favorite", job); } }, h(Icon, { name: "star", size: 15, fill: job.favorite }), job.favorite ? "Saved" : "Favorite"),
              h("button", { className: "gx-btn gx-btn-danger", onClick: function () { act("delete", job); props.onClose(); } }, h(Icon, { name: "trash", size: 15 }), "Delete")))));
    }

    // ── canvas: model ────────────────────────────────────────────────────────
    // A canvas is { id, name, viewport, nodes[], edges[] }. Node types: prompt,
    // ref (a file), gen (a model), llm (the LLM Assistant) and note. Edges run
    // from a node's single output to a named input port of another node; the
    // host runs the graph (see /generative/api/flow/*).
    var CANVAS_KEY = "dsh-generative:canvas";
    var KIND_COLOR = { text: "#c8f542", image: "#5ec8f0", video: "#f472d0", audio: "#f5a524", model: "#9b8cff", file: "#a5a5b0" };
    var KIND_NAME = { text: "text", image: "an image", video: "a video", audio: "audio", model: "a 3D model", file: "a file" };
    var NODE_W = { prompt: 280, ref: 240, gen: 300, llm: 300, note: 220 };
    var NODE_H_GUESS = { prompt: 190, ref: 230, gen: 340, llm: 320, note: 130 }; // before a node is measured
    var FIT_TOP = 64, FIT_BOTTOM = 140; // board space under the top bar and above the Ask bar + toolbar
    var EST_H = { prompt: 190, ref: 230, gen: 380, llm: 330, note: 150 };
    var HEAD_H = 40, INS_TOP = 6, PORT_H = 26;
    var NOTE_COLORS = { yellow: "#f5d76e", green: "#9be38f", blue: "#8ec5ff", pink: "#ff9ccf" };
    var CLIP = null; // copied nodes, shared between boards

    function uid(prefix) {
      return prefix + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 8);
    }
    function newCanvasId() {
      return "cv-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function baseName(path) { return String(path || "").split("/").pop(); }

    /** Same rule as tools.js canFeed: a video gives its last frame or its sound, a 3D job its concept or turntable. */
    function canFeed(from, want) {
      if (!from || !want) return false;
      if (from === want) return true;
      if (from === "video") return want === "image" || want === "audio";
      if (from === "model") return want === "image" || want === "video";
      return false;
    }
    function feedNote(from, want) {
      if (from === want) return "";
      if (from === "video" && want === "image") return "last frame";
      if (from === "video" && want === "audio") return "sound";
      if (from === "model" && want === "image") return "concept";
      if (from === "model" && want === "video") return "turntable";
      return "";
    }

    function inputPorts(node, tool) {
      if (!tool || (node.type !== "gen" && node.type !== "llm")) return [];
      var list = [];
      if (!tool.noPrompt) list.push({ port: "text", label: tool.promptLabel || "Prompt", want: "text", multi: true });
      (tool.textInputs || []).forEach(function (t) { list.push({ port: t.port, label: t.label, want: "text", multi: true }); });
      var r = tool.refs || {};
      for (var i = 0; i < (r.max || 0); i++) {
        list.push({
          port: "ref" + i, want: r.accept || "image", required: i < (r.min || 0),
          label: (r.slots && r.slots[i]) || (r.max > 1 ? (r.label || "Reference") + " " + (i + 1) : (r.label || "Reference")),
        });
      }
      return list;
    }
    function outputKind(node, tool) {
      if (!node) return null;
      if (node.type === "prompt" || node.type === "llm") return "text";
      if (node.type === "ref") return (node.data && node.data.kind) || "image";
      if (node.type === "gen") return tool ? tool.output : null;
      return null;
    }
    function portPos(node, side, index) {
      var w = NODE_W[node.type] || 280;
      if (side === "out") return { x: node.x + w, y: node.y + HEAD_H / 2 };
      return { x: node.x, y: node.y + HEAD_H + INS_TOP + index * PORT_H + PORT_H / 2 };
    }
    function wirePath(a, b) {
      var dx = Math.max(50, Math.abs(b.x - a.x) * 0.5);
      return "M" + a.x + "," + a.y + " C" + (a.x + dx) + "," + a.y + " " + (b.x - dx) + "," + b.y + " " + b.x + "," + b.y;
    }
    function wouldLoop(edges, from, to) {
      var stack = [to], seen = {};
      while (stack.length) {
        var id = stack.pop();
        if (id === from) return true;
        if (seen[id]) continue;
        seen[id] = 1;
        edges.forEach(function (e) { if (e.from === id) stack.push(e.to); });
      }
      return false;
    }
    /** Drop edges whose port is gone or whose kinds no longer fit (after a model or file change). */
    function pruneEdges(doc, toolMap) {
      var byId = {};
      doc.nodes.forEach(function (n) { byId[n.id] = n; });
      var edges = doc.edges.filter(function (e) {
        var a = byId[e.from], b = byId[e.to];
        if (!a || !b) return false;
        var port = inputPorts(b, toolMap[b.data && b.data.tool]).find(function (p) { return p.port === e.toPort; });
        return !!port && canFeed(outputKind(a, toolMap[a.data && a.data.tool]), port.want);
      });
      return edges.length === doc.edges.length ? doc : Object.assign({}, doc, { edges: edges });
    }
    function nodeLabel(node, toolMap) {
      if (!node) return "?";
      if (node.type === "prompt") return "Prompt";
      if (node.type === "ref") return node.data && node.data.name ? node.data.name : "Reference";
      if (node.type === "note") return "Note";
      var t = toolMap[node.data && node.data.tool];
      return t ? t.label : "Model";
    }

    function jobsByNode(jobs, canvasId) {
      var map = {};
      jobs.forEach(function (j) {
        if (j.canvasId === canvasId && j.nodeId) (map[j.nodeId] = map[j.nodeId] || []).push(j);
      });
      return map; // newest first, as the host keeps them
    }
    /** The job a node hands downstream: its pinned result, else the newest finished one. */
    function resultJob(node, list) {
      list = list || [];
      var pick = node.data && node.data.pick;
      if (pick) {
        var p = list.find(function (j) { return j.id === pick && j.status === "done"; });
        if (p) return p;
      }
      var latest = list[0] && list[0].batchId;
      return list.find(function (j) { return j.batchId === latest && j.status === "done"; }) || list.find(function (j) { return j.status === "done"; }) || null;
    }
    function nodeState(node, list, flow) {
      list = list || [];
      var fs = flow[node.id];
      var active = list.find(function (j) { return ACTIVE[j.status]; });
      if (active) return { kind: "running", job: active };
      if (fs && fs.state === "waiting") return { kind: "waiting" };
      if (fs && fs.state === "running") return { kind: "starting" };
      var newest = list[0];
      var res = resultJob(node, list);
      if (fs && (fs.state === "error" || fs.state === "skipped") && (!newest || fs.at >= newest.createdAt)) return { kind: "error", error: fs.error, job: res };
      if (newest && newest.status === "error" && (!res || newest.createdAt > res.createdAt) && !(node.data && node.data.pick)) return { kind: "error", error: newest.error, job: res };
      if (res) return { kind: "done", job: res };
      if (newest && newest.status === "cancelled") return { kind: "cancelled" };
      return { kind: "idle" };
    }

    function makeNode(type, x, y, extra) {
      var data;
      if (type === "prompt") data = { text: "" };
      else if (type === "ref") data = { path: null, kind: "image", name: "" };
      else if (type === "llm") data = { tool: "llm", prompt: "", params: { preset: "image", instruction: "" } };
      else if (type === "note") data = { text: "", color: "yellow" };
      else data = { tool: null, prompt: "", params: {} };
      return { id: uid("n"), type: type, x: Math.round(x), y: Math.round(y), data: Object.assign(data, extra || {}) };
    }
    function makeCanvas(tpl) {
      var now = Date.now(), ids = {};
      var nodes = tpl ? tpl.nodes.map(function (n) {
        var id = uid("n");
        ids[n.id] = id;
        return { id: id, type: n.type, x: n.x, y: n.y, data: JSON.parse(JSON.stringify(n.data || {})) };
      }) : [];
      var edges = tpl ? tpl.edges.filter(function (e) { return ids[e.from] && ids[e.to]; }).map(function (e) {
        return { id: uid("e"), from: ids[e.from], fromPort: "out", to: ids[e.to], toPort: e.toPort };
      }) : [];
      return { id: newCanvasId(), name: tpl ? tpl.name : "Untitled canvas", createdAt: now, updatedAt: now, viewport: { x: 0, y: 0, zoom: 1 }, nodes: nodes, edges: edges };
    }
    function bboxOf(nodes, sizes) {
      var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      nodes.forEach(function (n) {
        var s = (sizes && sizes[n.id]) || { w: NODE_W[n.type] || 280, h: EST_H[n.type] || 200 };
        b.x0 = Math.min(b.x0, n.x); b.y0 = Math.min(b.y0, n.y);
        b.x1 = Math.max(b.x1, n.x + s.w); b.y1 = Math.max(b.y1, n.y + s.h);
      });
      return b;
    }

    // ── canvas: add menu ─────────────────────────────────────────────────────
    function AddMenu(props) {
      var _q = useState(""), q = _q[0], setQ = _q[1];
      var _hi = useState(0), hi = _hi[0], setHi = _hi[1];
      var inputRef = useRef(null);
      useEffect(function () { inputRef.current && inputRef.current.focus(); }, []);
      var flat = [];
      var groups = props.groups.map(function (g) {
        var items = g.items.filter(function (it) {
          return !q || (it.label + " " + (it.sub || "")).toLowerCase().indexOf(q.toLowerCase()) !== -1;
        });
        items.forEach(function (it) { flat.push(it); });
        return { label: g.label, items: items };
      }).filter(function (g) { return g.items.length; });
      var pos = Math.min(hi, Math.max(0, flat.length - 1));
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); props.onClose(); }
        else if (e.key === "ArrowDown") { e.preventDefault(); setHi(Math.min(flat.length - 1, pos + 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setHi(Math.max(0, pos - 1)); }
        else if (e.key === "Enter" && flat[pos]) { e.preventDefault(); props.onPick(flat[pos]); }
      }
      var n = -1;
      return h("div", {
        className: "gx-cv-menu gx-cv-ui", style: { left: props.x + "px", top: props.y + "px" },
        onPointerDown: function (e) { e.stopPropagation(); }, onContextMenu: function (e) { e.preventDefault(); },
      },
        props.title ? h("div", { className: "gx-cv-menu-title" }, props.title) : null,
        h("input", {
          ref: inputRef, className: "gx-cv-menu-search", placeholder: "Search nodes and models", value: q,
          onChange: function (e) { setQ(e.target.value); setHi(0); }, onKeyDown: onKey,
        }),
        h("div", { className: "gx-cv-menu-list" },
          flat.length === 0 ? h("div", { className: "gx-cv-menu-empty" }, "Nothing fits here") : null,
          groups.map(function (g) {
            return h("div", { key: g.label },
              h("div", { className: "gx-cv-menu-group" }, g.label),
              g.items.map(function (it) {
                n += 1;
                var mine = n;
                return h("button", {
                  key: it.key, type: "button", className: cx("gx-cv-menu-item", mine === pos && "is-hi"),
                  onMouseEnter: function () { setHi(mine); }, onClick: function () { props.onPick(it); },
                },
                  h("span", { className: "gx-cv-menu-ic", style: it.color ? { color: it.color } : null }, h(Icon, { name: it.icon, size: 15 })),
                  h("span", { className: "gx-cv-menu-txt" }, h("span", null, it.label), it.sub ? h("span", { className: "gx-dim" }, it.sub) : null),
                  it.badge ? h("span", { className: "gx-badge" }, it.badge) : null);
              }));
          })));
    }

    // ── canvas: node ─────────────────────────────────────────────────────────
    function NodeMedia(props) {
      var job = props.job;
      if (job.text != null && !(job.outputs || []).length) {
        return h("div", { className: "gx-node-text gx-node-scroll" }, job.text);
      }
      var out = primaryOutput(job);
      if (!out) return h("div", { className: "gx-node-empty" }, h(Icon, { name: "alert", size: 18 }), "No file");
      if (out.kind === "image") return h("img", { src: fileUrl(out.path), alt: "", draggable: false });
      if (out.kind === "video") {
        return h("video", {
          src: fileUrl(out.path), muted: true, loop: true, playsInline: true, preload: "metadata",
          onMouseEnter: function (e) { e.currentTarget.play().catch(function () {}); },
          onMouseLeave: function (e) { e.currentTarget.pause(); },
        });
      }
      if (out.kind === "audio") {
        return h("div", { className: "gx-node-audio" }, h(Icon, { name: "audio", size: 22 }),
          h("audio", { src: fileUrl(out.path), controls: true, preload: "none" }));
      }
      var still = firstOfKind(job, "image"), turn = firstOfKind(job, "video");
      if (turn) return h("video", { src: fileUrl(turn.path), muted: true, loop: true, autoPlay: true, playsInline: true });
      if (still) return h("img", { src: fileUrl(still.path), alt: "", draggable: false });
      return h("div", { className: "gx-node-empty" }, h(Icon, { name: "3d", size: 22 }), out.name);
    }

    function CanvasNode(props) {
      var node = props.node, tool = props.tool, st = props.state, data = node.data || {};
      var w = NODE_W[node.type] || 280;
      var outKind = props.outKind;
      var wiring = props.wiring;
      var title, icon;
      if (node.type === "prompt") { title = "Prompt"; icon = "type"; }
      else if (node.type === "ref") { title = "Reference"; icon = data.kind === "video" ? "video" : data.kind === "audio" ? "audio" : "image"; }
      else if (node.type === "note") { title = "Note"; icon = "note"; }
      else if (node.type === "llm") { title = "LLM Assistant"; icon = "chat"; }
      else { title = tool ? tool.label : "Pick a model"; icon = tool ? tool.cat : "alert"; }
      var runnable = node.type === "gen" || node.type === "llm";
      var busy = st && (st.kind === "running" || st.kind === "waiting" || st.kind === "starting");

      function outClass() {
        if (!wiring || !wiring.to) return "";
        if (wiring.to.node === node.id) return "is-no";
        return canFeed(outKind, wiring.to.want) ? "is-ok" : "is-no";
      }
      function inClass(p) {
        if (!wiring || !wiring.from) return "";
        if (wiring.from.node === node.id) return "is-no";
        return canFeed(wiring.from.kind, p.want) ? "is-ok" : "is-no";
      }

      var chip = null;
      if (runnable && st) {
        if (st.kind === "running") {
          var j = st.job, pct = j.progress && j.progress.max ? Math.round(j.progress.value / j.progress.max * 100) + "%" : null;
          chip = h("span", { className: "gx-nchip is-run" }, j.status === "queued" ? (j.queuePos ? "Queue #" + j.queuePos : "Queued") : j.status === "submitting" ? "Sending" : (pct || "Running"));
        } else if (st.kind === "waiting") chip = h("span", { className: "gx-nchip is-wait" }, "Waiting");
        else if (st.kind === "starting") chip = h("span", { className: "gx-nchip is-run" }, "Preparing");
        else if (st.kind === "error") chip = h("span", { className: "gx-nchip is-err" }, "Failed");
        else if (st.kind === "done") chip = h("span", { className: "gx-nchip is-ok" }, data.pick ? "Pinned" : "Done");
      }

      var head = h("div", { className: "gx-node-head" },
        h("span", { className: "gx-node-ic", style: outKind ? { color: KIND_COLOR[outKind] } : null }, h(Icon, { name: icon, size: 14 })),
        h("span", { className: "gx-node-title", title: title }, title),
        chip,
        runnable ? h("button", {
          type: "button", className: cx("gx-node-run", busy && "is-busy"),
          title: busy ? "Stop this node" : "Run this node (and any input that has no result yet)",
          onClick: function (e) { e.stopPropagation(); busy ? props.onStop(node) : props.onRun(node); },
        }, h(Icon, { name: busy ? "stop" : "play", size: 12, fill: true })) : null,
        node.type === "ref" && data.path ? h("button", {
          type: "button", className: "gx-node-mini", title: "Replace the file", onClick: function (e) { e.stopPropagation(); props.onBrowse(node); },
        }, h(Icon, { name: "upload", size: 13 })) : null,
        node.type === "prompt" ? h("button", {
          type: "button", className: cx("gx-node-mini gx-node-improve", props.improving && "is-busy"), disabled: props.improving,
          title: props.improving ? "Improving…" : "Improve: your LLM rewrites this for the model it feeds",
          onClick: function (e) { e.stopPropagation(); props.onImprove(node); },
        }, h(Icon, { name: props.improving ? "refresh" : "wand", size: 13, className: props.improving ? "gx-spin" : "" })) : null,
        node.type === "note" ? h("span", { className: "gx-note-colors" }, Object.keys(NOTE_COLORS).map(function (c) {
          return h("button", {
            key: c, type: "button", className: cx("gx-note-dot", data.color === c && "is-on"), style: { background: NOTE_COLORS[c] }, title: c,
            onClick: function (e) { e.stopPropagation(); props.onData({ color: c }); },
          });
        })) : null,
        outKind ? h("div", {
          className: cx("gx-port gx-port-out", outClass()), style: { "--k": KIND_COLOR[outKind] },
          "data-port": "out", "data-side": "out", "data-node": node.id, title: "Drag to connect · gives " + KIND_NAME[outKind],
          onPointerDown: function (e) { props.onOutDown(e, node); },
        }) : null);

      var ins = props.ports.length ? h("div", { className: "gx-node-ins" }, props.ports.map(function (p) {
        var links = props.links[p.port] || [];
        return h("div", { key: p.port, className: "gx-ni" },
          h("div", {
            className: cx("gx-port gx-port-in", links.length && "is-on", inClass(p)), style: { "--k": KIND_COLOR[p.want] },
            "data-port": p.port, "data-side": "in", "data-node": node.id,
            title: links.length ? "Drag to rewire" : "Takes " + KIND_NAME[p.want] + " · drag to a source, or onto empty space to add one",
            onPointerDown: function (e) { props.onInDown(e, node, p); },
          }),
          h("span", { className: "gx-ni-label" }, p.label),
          links.length
            ? h("span", { className: "gx-ni-src" }, links.map(function (l) { return l.label + (l.note ? " · " + l.note : ""); }).join(", "))
            : p.port === "text" && tool && !tool.promptOptional
              ? (String(data.prompt || "").trim() ? h("span", { className: "gx-ni-src gx-dim" }, "own prompt") : h("span", { className: "gx-ni-src gx-dim is-req" }, "needs text"))
              : h("span", { className: cx("gx-ni-src gx-dim", p.required && "is-req") }, p.required ? "required" : "optional"));
      })) : null;

      var body = null;
      if (node.type === "prompt") {
        body = h("textarea", {
          className: cx("gx-node-ta", props.improving && "is-busy"), rows: 6, value: data.text || "", readOnly: props.improving,
          placeholder: "Describe the subject, the scene, the sound…",
          onChange: function (e) { props.onData({ text: e.target.value }, "text"); },
        });
      } else if (node.type === "note") {
        body = h("textarea", {
          className: "gx-node-ta gx-note-ta", rows: 4, value: data.text || "", placeholder: "Write a note…",
          onChange: function (e) { props.onData({ text: e.target.value }, "text"); },
        });
      } else if (node.type === "ref") {
        body = data.path
          ? h("div", { className: "gx-node-media is-fit" },
            data.kind === "video" ? h("video", { src: fileUrl(data.path), muted: true, loop: true, playsInline: true, preload: "metadata", onMouseEnter: function (e) { e.currentTarget.play().catch(function () {}); }, onMouseLeave: function (e) { e.currentTarget.pause(); } })
              : data.kind === "audio" ? h("div", { className: "gx-node-audio" }, h(Icon, { name: "audio", size: 22 }), h("audio", { src: fileUrl(data.path), controls: true, preload: "none" }))
              : h("img", { src: fileUrl(data.path), alt: "", draggable: false }))
          : h("button", {
            type: "button", className: cx("gx-node-drop", data.uploading && "is-busy"),
            onClick: function (e) { e.stopPropagation(); props.onBrowse(node); },
          }, h(Icon, { name: data.uploading ? "refresh" : "upload", size: 18, className: data.uploading ? "gx-spin" : "" }),
            h("span", null, data.uploading ? "Uploading…" : "Drop " + KIND_NAME[data.kind || "image"] + " here"),
            data.uploading ? null : h("span", { className: "gx-dim" }, "click to browse, or drag a result from Assets"));
        if (data.path && data.name) body = h(React.Fragment, null, body, h("div", { className: "gx-node-cap", title: data.name }, data.name));
      } else if (runnable) {
        var media;
        if (!tool) media = h("div", { className: "gx-node-empty" }, h(Icon, { name: "alert", size: 18 }), "Choose a model in the panel");
        else if (st.kind === "running") media = h("div", { className: "gx-node-prog" }, h(Progress, { job: st.job, now: props.now }));
        else if (st.kind === "waiting" || st.kind === "starting") {
          media = h("div", { className: "gx-node-empty is-wait" }, h(Icon, { name: "sparkles", size: 20, className: "gx-pulse" }),
            st.kind === "waiting" ? "Waiting for its inputs" : "Preparing inputs…");
        } else if (st.kind === "error" && !st.job) {
          media = h("div", { className: "gx-node-empty is-err" }, h(Icon, { name: "alert", size: 18 }), h("span", { className: "gx-node-err" }, st.error || "Failed"));
        } else if (st.job && st.job.text != null && !(st.job.outputs || []).length) {
          media = h(React.Fragment, null, h(NodeMedia, { job: st.job }),
            st.kind === "error" ? h("div", { className: "gx-node-empty is-err" }, h("span", { className: "gx-node-err" }, st.error || "Last run failed")) : null);
        } else if (st.job) {
          media = h("div", { className: "gx-node-media is-fit", onDoubleClick: function (e) { e.stopPropagation(); props.onOpen(st.job); } }, h(NodeMedia, { job: st.job }),
            st.kind === "error" ? h("div", { className: "gx-node-errbar", title: st.error }, h(Icon, { name: "alert", size: 12 }), st.error || "Last run failed") : null);
        } else {
          media = h("div", { className: "gx-node-empty" }, h(Icon, { name: tool.cat === "text" ? "chat" : tool.cat, size: 20 }),
            h("span", null, "Not run yet"), h("span", { className: "gx-dim" }, "~" + fmtSecs(tool.eta || 30) + " · press ▶"));
        }
        var done = (props.jobs || []).filter(function (j) { return j.status === "done"; }).slice(0, 8);
        var strip = done.length > 1 ? h("div", { className: "gx-node-strip" }, done.map(function (j) {
          var o = primaryOutput(j);
          var on = st.job && st.job.id === j.id;
          return h("button", {
            key: j.id, type: "button", className: cx("gx-node-thumb", on && "is-on"),
            title: on ? "Passed downstream" : "Use this one downstream (pins it)",
            onClick: function (e) { e.stopPropagation(); props.onData({ pick: j.id }); },
          }, o && o.kind === "image" ? h("img", { src: fileUrl(o.path), alt: "" })
            : h(Icon, { name: o ? (o.kind === "model" ? "3d" : o.kind) : "type", size: 13 }));
        })) : null;
        var own = tool && !tool.noPrompt ? h("textarea", {
          className: "gx-node-ta gx-node-ta-sm", rows: 2, value: data.prompt || "",
          placeholder: (props.links.text || []).length ? "Extra prompt, added after the wired text…" : (tool.placeholder || "Prompt…"),
          onChange: function (e) { props.onData({ prompt: e.target.value }, "prompt"); },
        }) : null;
        var params = Object.assign(defaultsFor(tool || {}), data.params || {});
        var pills = [];
        if (tool) {
          if (params.aspect) pills.push(params.aspect);
          if (params.duration) pills.push(params.duration + "s");
          if (Number(params.count) > 1) pills.push("×" + params.count);
          if (node.type === "llm") {
            var preset = (tool.fields[0].options || []).find(function (o) { return o[0] === params.preset; });
            if (preset) pills.push(preset[1]);
          }
          if (params.resolution) pills.push(params.resolution + "p");
        }
        body = h(React.Fragment, null, media, strip, own,
          pills.length ? h("div", { className: "gx-node-foot" }, pills.map(function (p) { return h("span", { key: p, className: "gx-pill" }, p); })) : null);
      }

      return h("div", {
        className: cx("gx-node", "gx-node-" + node.type, props.selected && "is-sel", st && "is-" + st.kind),
        "data-node-id": node.id,
        style: { left: node.x + "px", top: node.y + "px", width: w + "px", "--note": node.type === "note" ? NOTE_COLORS[data.color] || NOTE_COLORS.yellow : null },
        onPointerDown: function (e) { props.onDown(e, node); },
        onContextMenu: function (e) { props.onMenu(e, node); },
      }, head, ins, body);
    }
    var MemoNode = React.memo(CanvasNode);

    // ── canvas: settings panel ───────────────────────────────────────────────
    function Inspector(props) {
      var node = props.node, tool = props.tool, data = (node && node.data) || {};
      if (props.multi) {
        return h("aside", { className: "gx-cv-insp gx-cv-ui" },
          h("div", { className: "gx-insp-title" }, props.multi + " nodes selected"),
          h("p", { className: "gx-dim" }, "Drag any of them to move the group. Ctrl+D duplicates, Delete removes."),
          props.multiRunnable ? h("button", { className: "gx-go", onClick: props.onRunSelected }, h(Icon, { name: "play", size: 15, fill: true }), h("span", null, "Run selected")) : null,
          h("button", { className: "gx-btn gx-btn-danger", onClick: props.onDelete }, h(Icon, { name: "trash", size: 14 }), "Delete"));
      }
      if (!node) return null;
      var runnable = node.type === "gen" || node.type === "llm";
      var st = props.state;
      var busy = st && (st.kind === "running" || st.kind === "waiting" || st.kind === "starting");
      var content = [];
      if (node.type === "prompt") {
        content.push(h("div", { key: "t", className: "gx-insp-title" }, h(Icon, { name: "type", size: 15 }), "Prompt"));
        content.push(h("p", { key: "d", className: "gx-dim gx-insp-blurb" }, "Text that flows into every node it is wired to. Several prompts on one input are joined top to bottom."));
        content.push(h("div", { key: "p", className: "gx-prompt" }, h("textarea", {
          className: "gx-textarea", rows: 12, value: data.text || "", readOnly: props.improving, placeholder: "Describe the subject, the scene, the sound…",
          onChange: function (e) { props.onData({ text: e.target.value }, "text"); },
        })));
        content.push(h("button", {
          key: "i", className: "gx-btn gx-insp-improve", disabled: props.improving || !String(data.text || "").trim(),
          title: "Your LLM rewrites the text in the format the model it feeds works best with. Ctrl+Z undoes it.",
          onClick: function () { props.onImprove(node); },
        }, h(Icon, { name: props.improving ? "refresh" : "wand", size: 14, className: props.improving ? "gx-spin" : "" }),
          props.improving ? "Improving…" : props.improveFor ? "Improve for " + props.improveFor : "Improve"));
      } else if (node.type === "ref") {
        content.push(h("div", { key: "t", className: "gx-insp-title" }, h(Icon, { name: data.kind === "video" ? "video" : data.kind === "audio" ? "audio" : "image", size: 15 }), "Reference"));
        content.push(h("p", { key: "d", className: "gx-dim gx-insp-blurb" }, data.path ? (data.name || baseName(data.path)) : "Empty. Drop a file on the node or browse."));
        content.push(h("div", { key: "b", className: "gx-insp-row" },
          h("button", { className: "gx-btn", onClick: function () { props.onBrowse(node); } }, h(Icon, { name: "upload", size: 14 }), data.path ? "Replace" : "Browse"),
          data.path ? h("a", { className: "gx-btn", href: fileUrl(data.path, true) }, h(Icon, { name: "download", size: 14 }), "Download") : null));
      } else if (node.type === "note") {
        content.push(h("div", { key: "t", className: "gx-insp-title" }, h(Icon, { name: "note", size: 15 }), "Note"));
        content.push(h("p", { key: "d", className: "gx-dim gx-insp-blurb" }, "Notes are for you; they never run."));
      } else if (runnable) {
        if (node.type === "gen") {
          content.push(h("div", { key: "m", className: "gx-field" },
            h("label", { className: "gx-label" }, "Model"),
            h("div", { className: "gx-select" }, h("select", {
              value: data.tool || "", onChange: function (e) { props.onTool(e.target.value); },
            },
              data.tool ? null : h("option", { value: "" }, "Pick a model…"),
              props.categories.map(function (c) {
                return h("optgroup", { key: c.id, label: c.label }, props.tools.filter(function (t) { return t.cat === c.id && !t.canvasOnly; }).map(function (t) {
                  return h("option", { key: t.id, value: t.id }, t.label);
                }));
              })))));
        } else content.push(h("div", { key: "t", className: "gx-insp-title" }, h(Icon, { name: "chat", size: 15 }), "LLM Assistant"));
        if (tool) {
          content.push(h("p", { key: "b", className: "gx-dim gx-insp-blurb" }, tool.blurb));
          if (props.ports.length) {
            content.push(h("div", { key: "i", className: "gx-insp-ins" },
              h("div", { className: "gx-label" }, "Inputs"),
              props.ports.map(function (p) {
                var links = props.links[p.port] || [];
                return h("div", { key: p.port, className: "gx-insp-in" },
                  h("i", { style: { background: KIND_COLOR[p.want] } }),
                  h("span", null, p.label),
                  h("span", { className: cx("gx-dim", !links.length && p.required && "is-req") }, links.length ? links.map(function (l) { return l.label + (l.note ? " (" + l.note + ")" : ""); }).join(", ") : p.required ? "required: wire something in" : "—"));
              })));
          }
          if (!tool.noPrompt) {
            content.push(h("div", { key: "p", className: "gx-prompt" },
              h("div", { className: "gx-prompt-head" }, h("span", { className: "gx-label" }, (props.links.text || []).length ? "Extra prompt" : (tool.promptLabel || "Prompt"))),
              h("textarea", {
                className: "gx-textarea", rows: 5, value: data.prompt || "",
                placeholder: (props.links.text || []).length ? "Added after the wired text (optional)" : tool.placeholder,
                onChange: function (e) { props.onData({ prompt: e.target.value }, "prompt"); },
              })));
          }
          var params = Object.assign(defaultsFor(tool), data.params || {});
          content.push(h("div", { key: "f", className: "gx-fields" }, (tool.fields || []).filter(function (f) {
            // ACE-Step lyrics wired from another node: hide the field, the wire fills it.
            return !(tool.textInputs || []).some(function (t) { return t.param === f.key && (props.links[t.port] || []).length; });
          }).map(function (f) {
            return h(Field, {
              key: f.key, field: f, value: params[f.key],
              onChange: function (v) { var p = Object.assign({}, data.params || {}); p[f.key] = v; props.onData({ params: p }, "param:" + f.key); },
            });
          })));
        }
        content.push(h("div", { key: "go", className: "gx-insp-go" },
          h("button", {
            className: cx("gx-go", !tool && "is-off"), disabled: !tool,
            onClick: function () { busy ? props.onStop(node) : props.onRun(node); },
          }, h(Icon, { name: busy ? "stop" : "play", size: 15, fill: true }), h("span", null, busy ? "Stop" : "Run node"),
            tool && tool.eta ? h("span", { className: "gx-go-eta" }, "~" + fmtSecs(tool.eta)) : null)));
        var jobs = props.jobs || [];
        if (jobs.length) {
          content.push(h("div", { key: "r", className: "gx-insp-results" },
            h("div", { className: "gx-label" }, "Results", h("span", { className: "gx-dim" }, " · the highlighted one goes downstream")),
            jobs.slice(0, 24).map(function (j) {
              var o = primaryOutput(j);
              var on = st && st.job && st.job.id === j.id;
              return h("div", { key: j.id, className: cx("gx-insp-job", on && "is-on", "is-" + j.status) },
                h("button", {
                  className: "gx-insp-job-main", disabled: j.status !== "done",
                  title: j.status === "done" ? "Use this result downstream" : j.error || j.status,
                  onClick: function () { props.onData({ pick: j.id }); },
                },
                  h("span", { className: "gx-insp-thumb" }, o && o.kind === "image" ? h("img", { src: fileUrl(o.path), alt: "" })
                    : h(Icon, { name: ACTIVE[j.status] ? "refresh" : j.status === "done" ? (o ? (o.kind === "model" ? "3d" : o.kind) : "type") : "alert", size: 14, className: ACTIVE[j.status] ? "gx-spin" : "" })),
                  h("span", { className: "gx-insp-job-txt" },
                    h("span", null, j.status === "done" ? (j.text ? j.text.slice(0, 60) : (o ? o.name : "Done")) : ACTIVE[j.status] ? "Running…" : (j.error || j.status)),
                    h("span", { className: "gx-dim" }, fmtAgo(j.createdAt), on && node.data.pick === j.id ? " · pinned" : on ? " · newest" : ""))),
                j.status === "done" ? h("button", { className: "gx-icon-btn", title: "Open", onClick: function () { props.onOpen(j); } }, h(Icon, { name: "expand", size: 13 })) : null);
            }),
            data.pick ? h("button", { className: "gx-linkbtn", onClick: function () { props.onData({ pick: null }); } }, "Unpin: always pass the newest result") : null));
        }
      }
      return h("aside", { className: "gx-cv-insp gx-cv-ui", onPointerDown: function (e) { e.stopPropagation(); } },
        content,
        h("div", { className: "gx-insp-foot" },
          h("button", { className: "gx-btn", onClick: props.onDuplicate }, h(Icon, { name: "copy", size: 14 }), "Duplicate"),
          h("button", { className: "gx-btn gx-btn-danger", onClick: props.onDelete }, h(Icon, { name: "trash", size: 14 }), "Delete")));
    }

    // ── canvas: minimap ──────────────────────────────────────────────────────
    function Minimap(props) {
      var W = 176, H = 112;
      var nodes = props.nodes, vp = props.vp, bw = props.boardW, bh = props.boardH;
      var view = { x0: -vp.x / vp.zoom, y0: -vp.y / vp.zoom, x1: (bw - vp.x) / vp.zoom, y1: (bh - vp.y) / vp.zoom };
      var b = nodes.length ? bboxOf(nodes, props.sizes) : { x0: view.x0, y0: view.y0, x1: view.x1, y1: view.y1 };
      b = { x0: Math.min(b.x0, view.x0), y0: Math.min(b.y0, view.y0), x1: Math.max(b.x1, view.x1), y1: Math.max(b.y1, view.y1) };
      var pad = 40, s = Math.min(W / (b.x1 - b.x0 + pad * 2), H / (b.y1 - b.y0 + pad * 2));
      var ox = (W - (b.x1 - b.x0) * s) / 2 - b.x0 * s, oy = (H - (b.y1 - b.y0) * s) / 2 - b.y0 * s;
      function jump(e) {
        var r = e.currentTarget.getBoundingClientRect();
        var wx = (e.clientX - r.left - ox) / s, wy = (e.clientY - r.top - oy) / s;
        props.onJump(wx, wy);
      }
      return h("svg", {
        className: "gx-cv-mini", width: W, height: H,
        onPointerDown: function (e) {
          e.stopPropagation();
          var el = e.currentTarget;
          jump(e);
          function mv(ev) { jump({ currentTarget: el, clientX: ev.clientX, clientY: ev.clientY }); }
          function up() { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); }
          window.addEventListener("pointermove", mv);
          window.addEventListener("pointerup", up);
        },
      },
        nodes.map(function (n) {
          var sz = (props.sizes && props.sizes[n.id]) || { w: NODE_W[n.type] || 280, h: EST_H[n.type] || 200 };
          var k = n.type === "note" ? null : outputKind(n, props.toolMap[n.data && n.data.tool]);
          return h("rect", {
            key: n.id, x: n.x * s + ox, y: n.y * s + oy, width: Math.max(2, sz.w * s), height: Math.max(2, sz.h * s), rx: 2,
            fill: n.type === "note" ? (NOTE_COLORS[n.data.color] || NOTE_COLORS.yellow) : KIND_COLOR[k] || "#888", opacity: 0.55,
          });
        }),
        h("rect", { className: "gx-cv-mini-view", x: view.x0 * s + ox, y: view.y0 * s + oy, width: (view.x1 - view.x0) * s, height: (view.y1 - view.y0) * s, rx: 3 }));
    }

    // ── canvas: assets drawer ────────────────────────────────────────────────
    function Assets(props) {
      var _k = useState("all"), kind = _k[0], setKind = _k[1];
      var items = [];
      props.jobs.forEach(function (j) {
        if (j.status !== "done") return;
        (j.outputs || []).forEach(function (o) {
          if (o.kind !== "image" && o.kind !== "video" && o.kind !== "audio") return;
          if (kind !== "all" && o.kind !== kind) return;
          if (items.length < 90 && !items.some(function (x) { return x.path === o.path; })) items.push({ path: o.path, kind: o.kind, label: j.label, prompt: j.prompt });
        });
      });
      return h("div", { className: "gx-cv-assets gx-cv-ui", onPointerDown: function (e) { e.stopPropagation(); } },
        h("div", { className: "gx-cv-assets-head" },
          h("span", null, "Assets"),
          h("button", { className: "gx-icon-btn", title: "Close", onClick: props.onClose }, h(Icon, { name: "x", size: 13 }))),
        h("div", { className: "gx-cv-assets-kinds" }, [["all", "All"], ["image", "Images"], ["video", "Videos"], ["audio", "Audio"]].map(function (k) {
          return h("button", { key: k[0], className: cx("gx-filter", kind === k[0] && "is-on"), onClick: function () { setKind(k[0]); } }, k[1]);
        })),
        h("p", { className: "gx-dim gx-cv-assets-tip" }, "Drag onto the board or onto a reference node. Click to add."),
        items.length === 0 ? h("div", { className: "gx-cv-assets-empty gx-dim" }, "Nothing yet. Results from the Studio and the canvas land here.")
          : h("div", { className: "gx-cv-assets-grid" }, items.map(function (it) {
            return h("button", {
              key: it.path, type: "button", className: "gx-cv-asset", draggable: true, title: it.label + (it.prompt ? " · " + it.prompt : ""),
              onDragStart: function (e) { e.dataTransfer.setData("application/x-generative-path", it.path); e.dataTransfer.effectAllowed = "copy"; },
              onClick: function () { props.onAdd(it.path); },
            }, it.kind === "image" ? h("img", { src: fileUrl(it.path), alt: "", loading: "lazy", draggable: false })
              : it.kind === "video" ? h("video", { src: fileUrl(it.path), muted: true, preload: "metadata" })
              : h(Icon, { name: "audio", size: 20 }),
              it.kind !== "image" ? h("span", { className: "gx-cv-asset-k" }, h(Icon, { name: it.kind, size: 11 })) : null);
          })));
    }

    // ── canvas: board ────────────────────────────────────────────────────────
    // ── canvas: Ask bar (your LLM builds or changes the board) ────────────────
    var ASK_EXAMPLES = [
      "A 6 s video of a red fox at dawn, with sound, then upscale it",
      "A song about the sea, with lyrics and an album cover",
      "Cut out my product photo and turn it into a 3D model",
      "A 30-second voiceover about coffee, read by a British voice",
    ];
    function stopEv(e) { e.stopPropagation(); }
    function AskBar(props) {
      var _t = useState(""), text = _t[0], setText = _t[1];
      var _k = useState(0), setTick = _k[1];
      var busy = props.busy;
      useEffect(function () {
        if (!busy) return;
        var id = setInterval(function () { setTick(function (v) { return v + 1; }); }, 1000);
        return function () { clearInterval(id); };
      }, [!!busy]);
      function submit(run) {
        var v = text.trim();
        if (!v || busy) return;
        props.onAsk(v, run).then(function (ok) { if (ok) setText(""); });
      }
      var secs = busy ? Math.max(0, Math.round((Date.now() - busy.t0) / 1000)) : 0;
      var empty = !text.trim();
      return h("div", { className: cx("gx-ask gx-cv-ui", props.big && "is-big", busy && "is-busy"), onPointerDown: stopEv, onDoubleClick: stopEv },
        props.reply ? h("div", { className: cx("gx-ask-reply", props.reply.kind === "warn" && "is-warn"), role: "status" },
          h("span", null, props.reply.text),
          h("button", { type: "button", className: "gx-ask-x", title: "Dismiss", onClick: props.onDismiss }, h(Icon, { name: "x", size: 12 }))) : null,
        h("div", { className: "gx-ask-row" },
          h(Icon, { name: "sparkles", size: 16, className: cx("gx-ask-ic", busy && "gx-pulse") }),
          h(props.big ? "textarea" : "input", {
            className: "gx-ask-in", value: text, rows: props.big ? 2 : undefined, disabled: !!busy, spellCheck: false,
            placeholder: busy ? (busy.run ? "Your LLM is building the flow, then it runs…" : "Your LLM is building the flow…") : props.placeholder,
            "aria-label": "Describe a flow for your LLM to build",
            onChange: function (e) { setText(e.target.value); },
            onKeyDown: function (e) {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(e.ctrlKey || e.metaKey); }
              else if (e.key === "Escape") e.currentTarget.blur();
            },
          }),
          busy
            ? [h("span", { key: "t", className: "gx-ask-time" }, secs + "s"),
              h("button", { key: "c", type: "button", className: "gx-btn gx-ask-btn", onClick: props.onCancel }, "Cancel")]
            : [h(LlmPicker, { key: "m", className: "gx-ask-model" }),
              h("button", { key: "b", type: "button", className: "gx-btn gx-ask-btn", disabled: empty, title: "Build the flow (Enter)", onClick: function () { submit(false); } }, "Build"),
              h("button", { key: "r", type: "button", className: "gx-ask-go", disabled: empty, title: "Build the flow, then run it (Ctrl+Enter)", onClick: function () { submit(true); } },
                h(Icon, { name: "play", size: 12, fill: true }), "Build & run")]),
        props.big && !busy && empty ? h("div", { className: "gx-ask-ex" }, ASK_EXAMPLES.map(function (ex) {
          return h("button", { key: ex, type: "button", className: "gx-ask-chip", onClick: function () { setText(ex); } }, ex);
        })) : null);
    }

    /** Builder notes ("n1a2b3c4d5e6 (Krea 2 Turbo): no prompt…") without the node ids. */
    function plainNote(text) {
      return String(text).replace(/\bn[0-9a-f]{8,} \(([^)]*)\)/g, "$1").replace(/\bn[0-9a-f]{8,}\b/g, "a node");
    }

    function CanvasBoard(props) {
      var toolMap = props.toolMap, canvasId = props.canvasId, catalog = props.catalog;
      var _doc = useState(null), doc = _doc[0], setDocState = _doc[1];
      var _vp = useState({ x: 0, y: 0, zoom: 1 }), vp = _vp[0], setVpState = _vp[1];
      var _sel = useState({ nodes: {}, edge: null }), sel = _sel[0], setSelState = _sel[1];
      var _mode = useState("select"), mode = _mode[0], setMode = _mode[1];
      var _menu = useState(null), menu = _menu[0], setMenu = _menu[1];
      var _cm = useState(null), ctxMenu = _cm[0], setCtxMenu = _cm[1];
      var _w = useState(null), wire = _w[0], setWire = _w[1];
      var _mq = useState(null), marquee = _mq[0], setMarquee = _mq[1];
      var _fl = useState({}), flow = _fl[0], setFlow = _fl[1];
      var _ss = useState("saved"), saveState = _ss[0], setSaveState = _ss[1];
      var _as = useState(false), assetsOpen = _as[0], setAssetsOpen = _as[1];
      var _mm = useState(true), miniOpen = _mm[0], setMiniOpen = _mm[1];
      var _sp = useState(false), spaceDown = _sp[0], setSpaceDown = _sp[1];
      var _bs = useState({ w: 800, h: 600 }), boardSize = _bs[0], setBoardSize = _bs[1];
      var _hv = useState(0), setHistVer = _hv[1];
      var _nm = useState(null), nameDraft = _nm[0], setNameDraft = _nm[1];
      var boardRef = useRef(null), docRef = useRef(null), vpRef = useRef(vp), selRef = useRef(sel), spaceRef = useRef(false);
      var past = useRef([]), future = useRef([]), mergeRef = useRef(null);
      var saveTimer = useRef(null), dirty = useRef(false), fileRef = useRef(null), fileTarget = useRef(null);
      var sizes = useRef({}), fitted = useRef(false), handlers = useRef({});
      var revRef = useRef(0), savingRef = useRef(false), reloadRef = useRef(null);
      var _ask = useState(null), asking = _ask[0], setAsking = _ask[1];
      var _rep = useState(null), askReply = _rep[0], setAskReply = _rep[1];
      var _imp = useState({}), improving = _imp[0], setImproving = _imp[1];
      var askingRef = useRef(false), askCtl = useRef(null);
      vpRef.current = vp;
      selRef.current = sel;
      var notify = props.notify;

      function setSel(v) { selRef.current = v; setSelState(v); }
      function setVp(v, silent) {
        vpRef.current = v;
        setVpState(v);
        if (!silent) {
          dirty.current = true;
          clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(flush, 1500);
        }
      }

      // ── persistence ──
      function flush(unloading) {
        clearTimeout(saveTimer.current);
        var d = docRef.current;
        if (!dirty.current || !d) return;
        dirty.current = false;
        var body = JSON.stringify({ base: revRef.current || undefined, canvas: { id: d.id, name: d.name, createdAt: d.createdAt, viewport: vpRef.current, nodes: d.nodes, edges: d.edges } });
        if (unloading) {
          try { fetch("/generative/api/canvas/save", { method: "POST", headers: { "content-type": "application/json" }, body: body, keepalive: body.length < 60000 }); } catch (e) { /* page going away */ }
          return;
        }
        setSaveState("saving");
        savingRef.current = true;
        fetch("/generative/api/canvas/save", { method: "POST", headers: { "content-type": "application/json" }, body: body })
          .then(function (res) {
            return res.json().then(function (data) {
              if (res.status === 409) { var c = new Error(data.error); c.conflict = true; throw c; }
              if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
              revRef.current = data.updatedAt || revRef.current;
            });
          })
          .then(function () { savingRef.current = false; if (!dirty.current) setSaveState("saved"); })
          .catch(function (e) {
            savingRef.current = false;
            if (e.conflict) {
              // Someone else (an assistant over MCP) changed the board: take theirs.
              dirty.current = false;
              setSaveState("saved");
              if (reloadRef.current) reloadRef.current("The canvas was changed by your assistant; your last edit was replaced");
              return;
            }
            dirty.current = true;
            setSaveState("error");
            notify("Canvas not saved: " + (e.message || e), "error");
          });
      }
      function scheduleSave() {
        dirty.current = true;
        setSaveState("dirty");
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(flush, 700);
      }
      function apply(next, opts) {
        opts = opts || {};
        var prev = docRef.current;
        if (!opts.noHistory && prev) {
          var key = opts.merge || null, t = Date.now();
          var m = mergeRef.current;
          if (!(key && m && m.key === key && t - m.t < 1500)) {
            past.current.push({ nodes: prev.nodes, edges: prev.edges });
            if (past.current.length > 120) past.current.shift();
          }
          mergeRef.current = key ? { key: key, t: t } : null;
          future.current = [];
        }
        docRef.current = next;
        setDocState(next);
        scheduleSave();
      }
      function restore(stackFrom, stackTo) {
        var s = stackFrom.current.pop();
        if (!s || !docRef.current) return;
        stackTo.current.push({ nodes: docRef.current.nodes, edges: docRef.current.edges });
        mergeRef.current = null;
        var next = Object.assign({}, docRef.current, s, {
          nodes: s.nodes.map(function (n) { return n.data && n.data.uploading ? Object.assign({}, n, { data: Object.assign({}, n.data, { uploading: false }) }) : n; }),
        });
        docRef.current = next;
        setDocState(next);
        scheduleSave();
        setHistVer(function (v) { return v + 1; });
        var live = {};
        next.nodes.forEach(function (n) { if (selRef.current.nodes[n.id]) live[n.id] = 1; });
        setSel({ nodes: live, edge: null });
      }
      function undo() { restore(past, future); }
      function redo() { restore(future, past); }

      useEffect(function () {
        var alive = true;
        api("canvas/get?id=" + encodeURIComponent(canvasId)).then(function (d) {
          if (!alive) return;
          var c = d.canvas;
          c.nodes = c.nodes || [];
          c.edges = c.edges || [];
          revRef.current = c.updatedAt || 0;
          docRef.current = c;
          setDocState(c);
          api("canvas/focus", { id: canvasId }).catch(function () {});
          var v = c.viewport || { x: 0, y: 0, zoom: 1 };
          if (v.x === 0 && v.y === 0 && v.zoom === 1) fitted.current = false;
          else { fitted.current = true; setVp(v, true); }
        }).catch(function (e) { if (alive) { notify(String(e.message || e), "error"); props.onClose(); } });
        api("flow/state?canvas=" + encodeURIComponent(canvasId)).then(function (d) { if (alive) setFlow(d.state || {}); }).catch(function () {});
        function onUnload() { flush(true); }
        window.addEventListener("beforeunload", onUnload);
        return function () { alive = false; window.removeEventListener("beforeunload", onUnload); flush(true); };
      }, [canvasId]);

      // Measure nodes after each render (minimap, marquee, fit) and fit a fresh board once.
      React.useLayoutEffect(function () {
        var el = boardRef.current;
        if (!el) return;
        var next = {};
        el.querySelectorAll("[data-node-id]").forEach(function (n) { next[n.getAttribute("data-node-id")] = { w: n.offsetWidth, h: n.offsetHeight }; });
        sizes.current = next;
        if (el.clientWidth !== boardSize.w || el.clientHeight !== boardSize.h) setBoardSize({ w: el.clientWidth, h: el.clientHeight });
        if (doc && !fitted.current) { fitted.current = true; fitView(); }
      });
      useEffect(function () {
        var el = boardRef.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        var ro = new ResizeObserver(function () { setBoardSize({ w: el.clientWidth, h: el.clientHeight }); });
        ro.observe(el);
        return function () { ro.disconnect(); };
      }, [doc != null]);

      /** Load the stored canvas over ours (an assistant changed it). The change can be undone. */
      function reloadDoc(reason) {
        return api("canvas/get?id=" + encodeURIComponent(canvasId)).then(function (d) {
          var c = d.canvas, prev = docRef.current;
          if (!c || !prev) return;
          if (c.updatedAt && revRef.current && c.updatedAt <= revRef.current) return;
          c.nodes = c.nodes || [];
          c.edges = c.edges || [];
          revRef.current = c.updatedAt || 0;
          past.current.push({ nodes: prev.nodes, edges: prev.edges });
          future.current = [];
          mergeRef.current = null;
          var had = {};
          prev.nodes.forEach(function (n) { had[n.id] = 1; });
          var fresh = c.nodes.filter(function (n) { return !had[n.id]; });
          var next = Object.assign({}, prev, { name: c.name, nodes: c.nodes, edges: c.edges, updatedAt: c.updatedAt });
          docRef.current = next;
          setDocState(next);
          var live = {};
          fresh.forEach(function (n) { live[n.id] = 1; });
          setSel({ nodes: live, edge: null });
          if (fresh.length) {
            // Bring new nodes into view when any landed off screen.
            var el = boardRef.current, v = vpRef.current;
            var off = fresh.some(function (n) {
              var sx = n.x * v.zoom + v.x, sy = n.y * v.zoom + v.y;
              return sx < 0 || sy < FIT_TOP - 10 || sx + (NODE_W[n.type] || 280) * v.zoom > el.clientWidth || sy + (NODE_H_GUESS[n.type] || 300) * v.zoom > el.clientHeight - FIT_BOTTOM;
            });
            if (!prev.nodes.length || off) setTimeout(fitView, 60);
          }
          notify(reason || (fresh.length ? "Your assistant added " + fresh.length + " node" + (fresh.length > 1 ? "s" : "") + " (Ctrl+Z undoes it)" : "Your assistant changed this canvas (Ctrl+Z undoes it)"));
        }).catch(function () {});
      }
      reloadRef.current = reloadDoc;

      // ── Ask: your LLM changes this board ──
      function whenSaved() {
        flush();
        return new Promise(function (resolve) {
          var t0 = Date.now();
          (function wait() { if (!savingRef.current || Date.now() - t0 > 8000) resolve(); else setTimeout(wait, 80); })();
        });
      }
      function askBoard(request, run) {
        if (askingRef.current) return Promise.resolve(false);
        askingRef.current = true;
        setAskReply(null);
        setAsking({ t0: Date.now(), run: run });
        var ctl = new AbortController();
        askCtl.current = ctl;
        return whenSaved().then(function () {
          return api("canvas/ask", { canvasId: canvasId, request: request, run: !!run, llmModel: chosenLlmModel() }, ctl.signal);
        }).then(function (r) {
          if (!r.changed) { setAskReply({ text: r.reply }); return true; }
          var notes = (r.warnings || []).concat(r.missing || []).map(plainNote);
          if (r.run && r.run !== "started") notes.push("Not run: " + plainNote(r.run));
          if (notes.length) setAskReply({ text: notes.slice(0, 4).join(" · "), kind: "warn" });
          return reloadDoc((r.say || "Done") + " (Ctrl+Z undoes it)").then(function () {
            if (r.run === "started") {
              api("flow/state?canvas=" + encodeURIComponent(canvasId)).then(function (d) { setFlow(d.state || {}); }).catch(function () {});
              props.refreshJobs();
            }
            return true;
          });
        }).catch(function (e) {
          if (e && e.name === "AbortError") { notify("Stopped asking your LLM."); return false; }
          notify(String((e && e.message) || e), "error");
          return false;
        }).finally(function () {
          askingRef.current = false;
          askCtl.current = null;
          setAsking(null);
        });
      }
      function cancelAsk() { if (askCtl.current) askCtl.current.abort(); }
      useEffect(function () { return function () { if (askCtl.current) askCtl.current.abort(); }; }, [canvasId]);

      // ── Improve: rewrite a prompt box for what it feeds ──
      function improveTarget(promptId) {
        var d = docRef.current, best = null;
        d.edges.forEach(function (e) {
          if (e.from !== promptId) return;
          var n = nodeById(e.to);
          if (!n || (n.type !== "gen" && n.type !== "llm")) return;
          var rank = n.type === "gen" ? (e.toPort === "text" ? 0 : 1) : 2;
          if (!best || rank < best.rank) best = { node: n, port: e.toPort, rank: rank };
        });
        return best;
      }
      function imagesInto(node) {
        var d = docRef.current, byNode = jobsByNode(props.jobs, canvasId), out = [];
        d.edges.filter(function (e) { return e.to === node.id && /^ref/.test(e.toPort); })
          .sort(function (a, b) { return a.toPort < b.toPort ? -1 : 1; })
          .forEach(function (e) {
            var src = nodeById(e.from);
            if (!src) return;
            if (src.type === "ref" && src.data.path && src.data.kind === "image") out.push({ path: src.data.path, name: src.data.name || "" });
            else if (src.type === "gen") {
              var j = resultJob(src, byNode[src.id]);
              var o = j && (j.outputs || []).find(function (x) { return kindOfPath(x.path) === "image"; });
              if (o) out.push({ path: o.path, name: "" });
            }
          });
        return out;
      }
      function improveLabel(promptId) {
        var t = improveTarget(promptId);
        if (!t) return null;
        if (t.port === "lyrics") return "lyrics";
        return nodeLabel(t.node, toolMap);
      }
      function improvePrompt(node) {
        var text = String((node.data && node.data.text) || "").trim();
        if (!text) return notify("Write an idea first; Improve rewrites it.", "error");
        if (improving[node.id]) return;
        var t = improveTarget(node.id);
        var tool = t ? toolMap[t.node.data.tool] : null;
        setImproving(function (m) { var n = Object.assign({}, m); n[node.id] = true; return n; });
        api("improve", {
          text: text, tool: tool ? tool.id : null, port: t ? t.port : null,
          params: t ? t.node.data.params || {} : {}, refs: t ? imagesInto(t.node) : [], llmModel: chosenLlmModel(),
        }).then(function (r) {
          var d = docRef.current;
          if (!nodeById(node.id) || !String(r.text || "").trim()) return;
          var lyrics = r.params && r.params.lyrics, lyricsTo = null, lyricsParam = null;
          if (lyrics && t && t.node.type === "gen") {
            var lw = d.edges.find(function (e) { return e.to === t.node.id && e.toPort === "lyrics"; });
            var ln = lw ? nodeById(lw.from) : null;
            if (ln && ln.type === "prompt" && ln.id !== node.id && !String(ln.data.text || "").trim()) lyricsTo = ln.id;
            else if (!lw && !String((t.node.data.params || {}).lyrics || "").trim()) lyricsParam = t.node.id;
          }
          var nodes = d.nodes.map(function (n) {
            if (n.id === node.id || n.id === lyricsTo) return Object.assign({}, n, { data: Object.assign({}, n.data, { text: n.id === node.id ? r.text : lyrics }) });
            if (n.id === lyricsParam) return Object.assign({}, n, { data: Object.assign({}, n.data, { params: Object.assign({}, n.data.params, { lyrics: lyrics }) }) });
            return n;
          });
          apply(Object.assign({}, d, { nodes: nodes }));
          notify((r.for ? "Rewritten for " + r.for : "Rewritten") + (lyricsTo || lyricsParam ? ", with lyrics" : "") + " (Ctrl+Z undoes it)");
        }).catch(function (e) { notify(String(e.message || e), "error"); })
          .finally(function () { setImproving(function (m) { var n = Object.assign({}, m); delete n[node.id]; return n; }); });
      }

      // Flow state: poll fast while a chain runs, and pull the job list along with it.
      // The same call carries the canvas revision, so outside edits show up within ~2 s.
      var flowBusy = Object.keys(flow).some(function (k) { return flow[k].state === "waiting" || flow[k].state === "running"; });
      useEffect(function () {
        var alive = true;
        var id = setInterval(function () {
          api("flow/state?canvas=" + encodeURIComponent(canvasId)).then(function (d) {
            if (!alive) return;
            setFlow(d.state || {});
            if (d.rev && revRef.current && d.rev > revRef.current && !dirty.current && !savingRef.current && !askingRef.current) reloadRef.current();
          }).catch(function () {});
          if (flowBusy) props.refreshJobs();
        }, flowBusy ? 1200 : 2000);
        return function () { alive = false; clearInterval(id); };
      }, [canvasId, flowBusy]);

      // ── geometry ──
      function toWorld(cx_, cy_) {
        var r = boardRef.current.getBoundingClientRect(), v = vpRef.current;
        return { x: (cx_ - r.left - v.x) / v.zoom, y: (cy_ - r.top - v.y) / v.zoom };
      }
      function centerWorld() {
        var el = boardRef.current, v = vpRef.current;
        return { x: (el.clientWidth / 2 - v.x) / v.zoom, y: (el.clientHeight / 2 - v.y) / v.zoom };
      }
      function fitView() {
        var d = docRef.current, el = boardRef.current;
        if (!d || !el) return;
        var W = el.clientWidth, H = el.clientHeight;
        if (!d.nodes.length) return setVp({ x: Math.round(W / 2 - 150), y: Math.round(H / 2 - 120), zoom: 1 });
        // Fit between the top bar and the Ask bar + toolbar at the bottom.
        var b = bboxOf(d.nodes, sizes.current), pad = 60, top = FIT_TOP, room = Math.max(120, H - FIT_TOP - FIT_BOTTOM);
        var z = clamp(Math.min((W - pad * 2) / Math.max(1, b.x1 - b.x0), room / Math.max(1, b.y1 - b.y0)), 0.2, 1.1);
        setVp({ zoom: z, x: Math.round((W - (b.x1 - b.x0) * z) / 2 - b.x0 * z), y: Math.round(top + (room - (b.y1 - b.y0) * z) / 2 - b.y0 * z) });
      }
      function zoomBy(f) {
        var el = boardRef.current, v = vpRef.current;
        var px = el.clientWidth / 2, py = el.clientHeight / 2, z = clamp(v.zoom * f, 0.15, 2.5);
        setVp({ zoom: z, x: px - (px - v.x) * z / v.zoom, y: py - (py - v.y) * z / v.zoom });
      }
      function zoomTo(z) { zoomBy(z / vpRef.current.zoom); }

      useEffect(function () {
        var el = boardRef.current;
        if (!el) return;
        function onWheel(e) {
          var t = e.target;
          if (t.closest && t.closest(".gx-cv-ui")) return;
          if (t.closest && t.closest("textarea, .gx-node-scroll") && !(e.ctrlKey || e.metaKey)) {
            var sc = t.closest("textarea, .gx-node-scroll");
            if (sc.scrollHeight > sc.clientHeight + 1) return;
          }
          e.preventDefault();
          var v = vpRef.current, unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
          if (e.ctrlKey || e.metaKey) {
            var r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
            var z = clamp(v.zoom * Math.exp(-e.deltaY * unit * 0.0024), 0.15, 2.5);
            setVp({ zoom: z, x: px - (px - v.x) * z / v.zoom, y: py - (py - v.y) * z / v.zoom });
          } else {
            var dx = e.deltaX * unit, dy = e.deltaY * unit;
            if (e.shiftKey && !dx) { dx = dy; dy = 0; }
            setVp({ zoom: v.zoom, x: v.x - dx, y: v.y - dy });
          }
        }
        el.addEventListener("wheel", onWheel, { passive: false });
        return function () { el.removeEventListener("wheel", onWheel); };
      }, [doc != null]);

      // ── pointer helpers ──
      function drag(e, onMove, onUp) {
        var sx = e.clientX, sy = e.clientY, moved = false;
        function mv(ev) {
          if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 3) return;
          moved = true;
          onMove(ev, ev.clientX - sx, ev.clientY - sy);
        }
        function up(ev) {
          window.removeEventListener("pointermove", mv);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
          if (onUp) onUp(ev, moved);
        }
        window.addEventListener("pointermove", mv);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
      }
      function startPan(e) {
        var v0 = vpRef.current, el = boardRef.current;
        el.classList.add("is-panning");
        drag(e, function (ev, dx, dy) { setVp({ x: v0.x + dx, y: v0.y + dy, zoom: v0.zoom }); },
          function () { el.classList.remove("is-panning"); });
      }
      function closeMenus() { setMenu(null); setCtxMenu(null); }

      function onBoardDown(e) {
        if (e.target.closest && e.target.closest("[data-node-id], .gx-cv-ui, .gx-cv-edge-hit")) return;
        closeMenus();
        if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
        if (e.button === 1 || (e.button === 0 && (mode === "pan" || spaceRef.current))) { e.preventDefault(); return startPan(e); }
        if (e.button !== 0) return;
        var w0 = toWorld(e.clientX, e.clientY);
        var base = e.shiftKey ? Object.assign({}, selRef.current.nodes) : {};
        if (!e.shiftKey) setSel({ nodes: {}, edge: null });
        drag(e, function (ev) {
          var w1 = toWorld(ev.clientX, ev.clientY);
          var box = { x0: Math.min(w0.x, w1.x), y0: Math.min(w0.y, w1.y), x1: Math.max(w0.x, w1.x), y1: Math.max(w0.y, w1.y) };
          setMarquee(box);
          var picked = Object.assign({}, base);
          docRef.current.nodes.forEach(function (n) {
            var s = sizes.current[n.id] || { w: NODE_W[n.type], h: EST_H[n.type] };
            if (n.x < box.x1 && n.x + s.w > box.x0 && n.y < box.y1 && n.y + s.h > box.y0) picked[n.id] = 1;
          });
          setSel({ nodes: picked, edge: null });
        }, function () { setMarquee(null); });
      }
      function onBoardDouble(e) {
        if (e.target.closest && e.target.closest("[data-node-id], .gx-cv-ui, .gx-cv-edge-hit")) return;
        openMenu(e.clientX, e.clientY, null);
      }
      function onBoardMenu(e) {
        if (e.target.closest && e.target.closest(".gx-cv-ui")) return;
        e.preventDefault();
        if (e.target.closest && e.target.closest("[data-node-id]")) return;
        openMenu(e.clientX, e.clientY, null);
      }

      function onNodeDown(e, node) {
        if (e.button === 1) { e.preventDefault(); e.stopPropagation(); return startPan(e); }
        if (e.button !== 0) return;
        if (e.target.closest("textarea, input, select, button, a, audio, .gx-port, .gx-node-scroll")) {
          e.stopPropagation();
          if (!selRef.current.nodes[node.id] || Object.keys(selRef.current.nodes).length > 1) {
            var only = {}; only[node.id] = 1; setSel({ nodes: only, edge: null });
          }
          return;
        }
        e.stopPropagation();
        closeMenus();
        if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
        if (mode === "pan" || spaceRef.current) return startPan(e);
        var cur = selRef.current.nodes, ids;
        if (e.shiftKey) {
          var t = Object.assign({}, cur);
          if (t[node.id]) delete t[node.id]; else t[node.id] = 1;
          setSel({ nodes: t, edge: null });
          if (!t[node.id]) return;
          ids = t;
        } else if (cur[node.id]) ids = cur;
        else { ids = {}; ids[node.id] = 1; setSel({ nodes: ids, edge: null }); }
        var start = {};
        docRef.current.nodes.forEach(function (n) { if (ids[n.id]) start[n.id] = { x: n.x, y: n.y }; });
        var snap = { nodes: docRef.current.nodes, edges: docRef.current.edges };
        var z = vpRef.current.zoom;
        drag(e, function (ev, dx, dy) {
          var ddx = dx / z, ddy = dy / z, d = docRef.current;
          apply(Object.assign({}, d, {
            nodes: d.nodes.map(function (n) { return start[n.id] ? Object.assign({}, n, { x: Math.round(start[n.id].x + ddx), y: Math.round(start[n.id].y + ddy) }) : n; }),
          }), { noHistory: true });
        }, function (ev, moved) {
          if (!moved) return;
          past.current.push(snap);
          future.current = [];
          mergeRef.current = null;
          setHistVer(function (v) { return v + 1; });
        });
      }
      function onNodeMenu(e, node) {
        e.preventDefault();
        e.stopPropagation();
        if (!selRef.current.nodes[node.id]) { var only = {}; only[node.id] = 1; setSel({ nodes: only, edge: null }); }
        var r = boardRef.current.getBoundingClientRect();
        setMenu(null);
        setCtxMenu({ x: e.clientX - r.left, y: e.clientY - r.top, node: node.id });
      }

      // ── wiring ──
      function nodeById(id) { return docRef.current.nodes.find(function (n) { return n.id === id; }); }
      function kindOfNode(n) { return outputKind(n, toolMap[n && n.data && n.data.tool]); }
      function portsOf(n) { return inputPorts(n, toolMap[n && n.data && n.data.tool]); }

      /** The input of `node` a `kind` output should go into: an exact match first, then a free slot. */
      function pickPort(node, kind, edges) {
        var ports = portsOf(node).filter(function (p) { return canFeed(kind, p.want); });
        if (!ports.length) return null;
        function free(p) { return p.multi || !edges.some(function (x) { return x.to === node.id && x.toPort === p.port; }); }
        return (ports.find(function (p) { return p.want === kind && free(p); }) || ports.find(free) || ports[0]).port;
      }
      function edgesWith(edges, fromId, toId, toPort) {
        var dst = nodeById(toId);
        var port = portsOf(dst).find(function (p) { return p.port === toPort; });
        var out = edges.filter(function (x) { return !(x.to === toId && x.toPort === toPort && (!port || !port.multi || x.from === fromId)); });
        out.push({ id: uid("e"), from: fromId, fromPort: "out", to: toId, toPort: toPort });
        return out;
      }
      function connect(fromId, toId, toPort) {
        var d = docRef.current;
        if (fromId === toId) return;
        var src = nodeById(fromId), dst = nodeById(toId);
        if (!src || !dst) return;
        var kind = kindOfNode(src);
        var port = portsOf(dst).find(function (p) { return p.port === toPort; });
        if (!port) return;
        if (!canFeed(kind, port.want)) return notify(nodeLabel(src, toolMap) + " gives " + KIND_NAME[kind] + "; " + port.label + " takes " + KIND_NAME[port.want] + ".", "error");
        if (wouldLoop(d.edges, fromId, toId)) return notify("That wire would make a loop.", "error");
        apply(Object.assign({}, d, { edges: edgesWith(d.edges, fromId, toId, toPort) }));
      }
      function connectAny(fromId, toId) {
        if (fromId === toId) return;
        var src = nodeById(fromId), dst = nodeById(toId);
        if (!src || !dst) return;
        var kind = kindOfNode(src);
        var port = pickPort(dst, kind, docRef.current.edges);
        if (!port) return notify(nodeLabel(dst, toolMap) + " has no input for " + KIND_NAME[kind] + ".", "error");
        connect(fromId, toId, port);
      }
      function startWire(e, spec) {
        var p = toWorld(e.clientX, e.clientY);
        setWire(Object.assign({}, spec, { x: p.x, y: p.y }));
        function mv(ev) {
          var q = toWorld(ev.clientX, ev.clientY);
          setWire(function (w) { return w && Object.assign({}, w, { x: q.x, y: q.y }); });
        }
        function up(ev) {
          window.removeEventListener("pointermove", mv);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
          setWire(null);
          if (ev.type === "pointercancel") return;
          var el = document.elementFromPoint(ev.clientX, ev.clientY);
          if (!el) return;
          var port = el.closest("[data-port]");
          var nodeEl = el.closest("[data-node-id]");
          var onBoard = boardRef.current && boardRef.current.contains(el) && !el.closest(".gx-cv-ui");
          if (spec.from) {
            if (port && port.getAttribute("data-side") === "in") return connect(spec.from.node, port.getAttribute("data-node"), port.getAttribute("data-port"));
            if (nodeEl) return connectAny(spec.from.node, nodeEl.getAttribute("data-node-id"));
            if (onBoard) openMenu(ev.clientX, ev.clientY, { from: spec.from });
          } else if (spec.to) {
            if (port && port.getAttribute("data-side") === "out") return connect(port.getAttribute("data-node"), spec.to.node, spec.to.port);
            if (nodeEl) return connect(nodeEl.getAttribute("data-node-id"), spec.to.node, spec.to.port);
            if (onBoard) openMenu(ev.clientX, ev.clientY, { to: spec.to });
          }
        }
        window.addEventListener("pointermove", mv);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
      }
      function onOutDown(e, node) {
        e.stopPropagation();
        e.preventDefault();
        if (e.button !== 0) return;
        closeMenus();
        var kind = kindOfNode(node);
        if (kind) startWire(e, { from: { node: node.id, kind: kind } });
      }
      function onInDown(e, node, port) {
        e.stopPropagation();
        e.preventDefault();
        if (e.button !== 0) return;
        closeMenus();
        var d = docRef.current;
        var existing = d.edges.filter(function (x) { return x.to === node.id && x.toPort === port.port; });
        if (existing.length) {
          // Pick the wire up from this end and carry it to a new input (or drop it to delete).
          var ed = existing[existing.length - 1];
          var src = nodeById(ed.from);
          apply(Object.assign({}, d, { edges: d.edges.filter(function (x) { return x.id !== ed.id; }) }));
          return startWire(e, { from: { node: ed.from, kind: kindOfNode(src) } });
        }
        startWire(e, { to: { node: node.id, port: port.port, want: port.want } });
      }

      // ── node edits ──
      function patchNode(id, fields, merge) {
        var d = docRef.current;
        var next = Object.assign({}, d, { nodes: d.nodes.map(function (n) { return n.id === id ? Object.assign({}, n, { data: Object.assign({}, n.data, fields) }) : n; }) });
        if ("kind" in fields || "tool" in fields) next = pruneEdges(next, toolMap);
        apply(next, { merge: merge ? id + ":" + merge : null });
      }
      function setTool(id, toolId) {
        var n = nodeById(id);
        if (!n || n.data.tool === toolId) return;
        patchNode(id, { tool: toolId, params: {}, pick: null });
      }
      function addNode(node, link) {
        var d = docRef.current, edges = d.edges;
        var nodes = d.nodes.concat([node]);
        docRef.current = Object.assign({}, d, { nodes: nodes });
        if (link && link.from) {
          var port = pickPort(node, link.from.kind, edges);
          if (port) edges = edgesWith(edges, link.from.node, node.id, port);
        }
        if (link && link.to) edges = edgesWith(edges, node.id, link.to.node, link.to.port);
        docRef.current = d;
        apply(Object.assign({}, d, { nodes: nodes, edges: edges }));
        var only = {};
        only[node.id] = 1;
        setSel({ nodes: only, edge: null });
        return node;
      }
      function deleteSelection() {
        var s = selRef.current, d = docRef.current;
        if (!d) return;
        if (s.edge) {
          apply(Object.assign({}, d, { edges: d.edges.filter(function (x) { return x.id !== s.edge; }) }));
          return setSel({ nodes: {}, edge: null });
        }
        var ids = s.nodes;
        if (!Object.keys(ids).length) return;
        apply(Object.assign({}, d, {
          nodes: d.nodes.filter(function (n) { return !ids[n.id]; }),
          edges: d.edges.filter(function (x) { return !ids[x.from] && !ids[x.to]; }),
        }));
        setSel({ nodes: {}, edge: null });
      }
      function copySelection() {
        var ids = selRef.current.nodes, d = docRef.current;
        var nodes = d.nodes.filter(function (n) { return ids[n.id]; });
        if (!nodes.length) return false;
        CLIP = { nodes: JSON.parse(JSON.stringify(nodes)), edges: d.edges.filter(function (x) { return ids[x.from] && ids[x.to]; }) };
        return true;
      }
      function pasteClip(at) {
        if (!CLIP || !CLIP.nodes.length) return;
        var map = {}, b = bboxOf(CLIP.nodes);
        var ox = at ? at.x - b.x0 : 40, oy = at ? at.y - b.y0 : 40;
        var nodes = CLIP.nodes.map(function (n) {
          var id = uid("n");
          map[n.id] = id;
          return { id: id, type: n.type, x: Math.round(n.x + ox), y: Math.round(n.y + oy), data: Object.assign({}, n.data, { pick: null, uploading: false }) };
        });
        var edges = CLIP.edges.map(function (x) { return { id: uid("e"), from: map[x.from], fromPort: "out", to: map[x.to], toPort: x.toPort }; });
        if (!at) CLIP = { nodes: CLIP.nodes.map(function (n) { return Object.assign({}, n, { x: n.x + 40, y: n.y + 40 }); }), edges: CLIP.edges };
        var d = docRef.current;
        apply(Object.assign({}, d, { nodes: d.nodes.concat(nodes), edges: d.edges.concat(edges) }));
        var s = {};
        nodes.forEach(function (n) { s[n.id] = 1; });
        setSel({ nodes: s, edge: null });
      }
      function duplicateSelection() { if (copySelection()) pasteClip(); }

      // ── files ──
      function setRefFile(id, file) {
        patchNode(id, { path: file.path, kind: file.kind === "file" ? "image" : file.kind, name: file.name || baseName(file.path), uploading: false });
      }
      function uploadInto(id, file) {
        var d = docRef.current;
        docRef.current = Object.assign({}, d, { nodes: d.nodes.map(function (n) { return n.id === id ? Object.assign({}, n, { data: Object.assign({}, n.data, { uploading: true }) }) : n; }) });
        setDocState(docRef.current);
        uploadFile(file).then(function (r) {
          if (r.kind !== "image" && r.kind !== "video" && r.kind !== "audio") throw new Error("Use an image, a video or an audio file");
          setRefFile(id, { path: r.path, kind: r.kind, name: file.name });
        }).catch(function (e) {
          notify(String(e.message || e), "error");
          if (nodeById(id)) patchNode(id, { uploading: false });
        });
      }
      function kindOfFile(file) {
        var t = String(file.type || "");
        return t.indexOf("video/") === 0 ? "video" : t.indexOf("audio/") === 0 ? "audio" : "image";
      }
      function addFiles(files, at) {
        files.slice(0, 12).forEach(function (f, i) {
          var n = addNode(makeNode("ref", at.x + i * 28, at.y + i * 28, { kind: kindOfFile(f), name: f.name || "" }));
          uploadInto(n.id, f);
        });
      }
      function browse(node) {
        fileTarget.current = node.id;
        if (fileRef.current) {
          fileRef.current.accept = node.data.kind === "video" ? "video/*" : node.data.kind === "audio" ? "audio/*,video/*" : "image/*,video/*,audio/*";
          fileRef.current.click();
        }
      }
      function onDragOver(e) {
        var types = Array.prototype.slice.call(e.dataTransfer.types || []);
        if (types.indexOf("Files") !== -1 || types.indexOf("application/x-generative-path") !== -1) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }
      }
      function onDrop(e) {
        var path = e.dataTransfer.getData("application/x-generative-path");
        var files = Array.prototype.slice.call(e.dataTransfer.files || []);
        if (!path && !files.length) return;
        e.preventDefault();
        var w = toWorld(e.clientX, e.clientY);
        var target = e.target.closest && e.target.closest("[data-node-id]");
        var tnode = target ? nodeById(target.getAttribute("data-node-id")) : null;
        if (path) {
          var k = kindOfPath(path);
          if (tnode && tnode.type === "ref") return setRefFile(tnode.id, { path: path, kind: k });
          if (tnode && (tnode.type === "gen" || tnode.type === "llm")) {
            var n = makeNode("ref", tnode.x - 290, tnode.y, { path: path, kind: k, name: baseName(path) });
            var port = pickPort(tnode, k, docRef.current.edges);
            return addNode(n, port ? { to: { node: tnode.id, port: port } } : null);
          }
          return addNode(makeNode("ref", w.x - 20, w.y - 20, { path: path, kind: k, name: baseName(path) }));
        }
        if (tnode && tnode.type === "ref") return uploadInto(tnode.id, files[0]);
        addFiles(files, { x: w.x - 20, y: w.y - 20 });
      }

      // ── run ──
      function runNodes(targets) {
        var d = docRef.current;
        if (!d) return;
        flush();
        api("flow/run", { canvasId: canvasId, graph: { nodes: d.nodes, edges: d.edges }, targets: targets || [], llmModel: chosenLlmModel() })
          .then(function (r) { setFlow(Object.assign({}, flow, r.state)); props.refreshJobs(); })
          .catch(function (e) { notify(String(e.message || e), "error"); });
      }
      function stopNode(node) {
        var list = props.jobs.filter(function (j) { return j.canvasId === canvasId && j.nodeId === node.id && ACTIVE[j.status]; });
        if (!list.length) return stopAll();
        Promise.all(list.map(function (j) { return api("cancel", { id: j.id }); }))
          .then(function () { props.refreshJobs(); })
          .catch(function (e) { notify(String(e.message || e), "error"); });
      }
      function stopAll() {
        api("flow/stop", { canvasId: canvasId })
          .then(function (r) { setFlow(r.state || {}); props.refreshJobs(); })
          .catch(function (e) { notify(String(e.message || e), "error"); });
      }
      function runSelected() {
        var ids = Object.keys(selRef.current.nodes).filter(function (id) { var n = nodeById(id); return n && (n.type === "gen" || n.type === "llm"); });
        runNodes(ids.length ? ids : []);
      }

      // ── menus ──
      function openMenu(clientX, clientY, link) {
        var r = boardRef.current.getBoundingClientRect();
        var w = toWorld(clientX, clientY);
        var x = clamp(clientX - r.left, 8, Math.max(8, r.width - 282)), y = clamp(clientY - r.top, 8, Math.max(8, r.height - 430));
        setCtxMenu(null);
        setMenu({ x: x, y: y, wx: w.x, wy: w.y, link: link });
      }
      function menuGroups(link) {
        var want = link && link.to ? link.to.want : null, fromKind = link && link.from ? link.from.kind : null;
        var tools = catalog.tools;
        function takes(type, tool) { return inputPorts({ type: type }, tool).some(function (p) { return canFeed(fromKind, p.want); }); }
        function fits(type, tool, out) {
          if (!link) return true;
          if (want) return canFeed(out, want);
          return takes(type, tool);
        }
        var groups = [];
        var basics = [];
        if (!link || want === "text") basics.push({ key: "prompt", label: "Prompt", sub: "Text that feeds models", icon: "type", color: KIND_COLOR.text, type: "prompt" });
        if (!link || (want && want !== "text")) basics.push({ key: "ref", label: want ? "Reference · " + want : "Reference", sub: "Upload an image, video or audio file", icon: "upload", color: KIND_COLOR[want || "image"], type: "ref", extra: { kind: want || "image" } });
        if (!link) basics.push({ key: "note", label: "Note", sub: "A sticky note for the board", icon: "note", type: "note" });
        if (basics.length) groups.push({ label: "Basics", items: basics });
        var llm = toolMap.llm;
        if (llm && fits("llm", llm, "text")) groups.push({ label: "Text", items: [{ key: "llm", label: llm.label, sub: "Prompts, lyrics, scripts, descriptions", icon: "chat", color: KIND_COLOR.text, type: "llm", badge: llm.badge }] });
        catalog.categories.forEach(function (c) {
          var items = tools.filter(function (t) { return t.cat === c.id && !t.canvasOnly && fits("gen", t, t.output); }).map(function (t) {
            return { key: t.id, label: t.label, sub: t.blurb, icon: c.id, color: KIND_COLOR[t.output], badge: t.badge, type: "gen", extra: { tool: t.id } };
          });
          if (items.length) groups.push({ label: c.label, items: items });
        });
        return groups;
      }
      function pickMenu(item) {
        var m = menu;
        setMenu(null);
        if (!m) return;
        var w = NODE_W[item.type] || 280, x = m.wx - 24, y = m.wy - 20;
        if (m.link && m.link.from) { x = m.wx + 24; y = m.wy - HEAD_H - INS_TOP - PORT_H / 2; }
        if (m.link && m.link.to) { x = m.wx - w - 24; y = m.wy - HEAD_H / 2; }
        var node = makeNode(item.type, x, y, item.extra);
        addNode(node, m.link);
        if (item.type === "ref") setTimeout(function () { browse(node); }, 30);
      }

      // ── keyboard ──
      handlers.current = {
        undo: undo, redo: redo, del: deleteSelection, copy: copySelection, paste: pasteClip, dup: duplicateSelection,
        fit: fitView, zoom: zoomBy, run: runSelected, files: addFiles, center: centerWorld,
        all: function () { var s = {}; docRef.current.nodes.forEach(function (n) { s[n.id] = 1; }); setSel({ nodes: s, edge: null }); },
        esc: function () { closeMenus(); setSel({ nodes: {}, edge: null }); },
      };
      useEffect(function () {
        function typing(t) { return t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable); }
        function blocked() { return !boardRef.current || !boardRef.current.isConnected || !boardRef.current.offsetWidth || document.querySelector(".gx-viewer"); }
        function down(e) {
          if (blocked() || typing(e.target)) return;
          var k = e.key, mod = e.ctrlKey || e.metaKey, H = handlers.current;
          if (k === " ") { e.preventDefault(); if (!spaceRef.current) { spaceRef.current = true; setSpaceDown(true); } return; }
          if (mod && (k === "z" || k === "Z")) { e.preventDefault(); return e.shiftKey ? H.redo() : H.undo(); }
          if (mod && (k === "y" || k === "Y")) { e.preventDefault(); return H.redo(); }
          if (mod && (k === "a" || k === "A")) { e.preventDefault(); return H.all(); }
          if (mod && (k === "c" || k === "C")) { if (H.copy()) e.preventDefault(); return; }
          if (mod && (k === "d" || k === "D")) { e.preventDefault(); return H.dup(); }
          if (mod && k === "Enter") { e.preventDefault(); return H.run(); }
          if (k === "Delete" || k === "Backspace") { e.preventDefault(); return H.del(); }
          if (k === "Escape") return H.esc();
          if (mod || e.altKey) return;
          if (k === "v" || k === "V") setMode("select");
          else if (k === "h" || k === "H") setMode("pan");
          else if (k === "f" || k === "F") H.fit();
          else if (k === "+" || k === "=") H.zoom(1.2);
          else if (k === "-" || k === "_") H.zoom(1 / 1.2);
        }
        function up(e) { if (e.key === " ") { spaceRef.current = false; setSpaceDown(false); } }
        function paste(e) {
          if (blocked() || typing(e.target)) return;
          var files = Array.prototype.slice.call((e.clipboardData && e.clipboardData.files) || []);
          var H = handlers.current;
          if (files.length) { e.preventDefault(); var c = H.center(); return H.files(files, { x: c.x - 120, y: c.y - 100 }); }
          if (CLIP) { e.preventDefault(); H.paste(); }
        }
        function blur() { spaceRef.current = false; setSpaceDown(false); }
        window.addEventListener("keydown", down);
        window.addEventListener("keyup", up);
        window.addEventListener("paste", paste);
        window.addEventListener("blur", blur);
        return function () {
          window.removeEventListener("keydown", down);
          window.removeEventListener("keyup", up);
          window.removeEventListener("paste", paste);
          window.removeEventListener("blur", blur);
        };
      }, []);

      if (!doc) return h("div", { className: "gx-cv gx-center" }, h(Icon, { name: "sparkles", size: 26, className: "gx-pulse" }));

      // ── derived ──
      var byNode = jobsByNode(props.jobs, canvasId);
      var nodeMap = {};
      doc.nodes.forEach(function (n) { nodeMap[n.id] = n; });
      var states = {}, portsById = {}, links = {};
      doc.nodes.forEach(function (n) {
        var t = toolMap[n.data && n.data.tool];
        portsById[n.id] = inputPorts(n, t);
        if (n.type === "gen" || n.type === "llm") states[n.id] = nodeState(n, byNode[n.id], flow);
        links[n.id] = {};
      });
      doc.edges.forEach(function (ed) {
        var a = nodeMap[ed.from], b = nodeMap[ed.to];
        if (!a || !b) return;
        var port = portsById[b.id].find(function (p) { return p.port === ed.toPort; });
        if (!port) return;
        (links[b.id][ed.toPort] = links[b.id][ed.toPort] || []).push({ label: nodeLabel(a, toolMap), note: feedNote(kindOfNode(a), port.want) });
      });
      var runningCount = Object.keys(states).filter(function (id) { var k = states[id].kind; return k === "running" || k === "waiting" || k === "starting"; }).length;
      var selIds = Object.keys(sel.nodes).filter(function (id) { return nodeMap[id]; });
      var selNode = selIds.length === 1 ? nodeMap[selIds[0]] : null;
      var wiring = wire ? { from: wire.from || null, to: wire.to || null } : null;

      var edgeEls = [], tags = [];
      doc.edges.forEach(function (ed) {
        var a = nodeMap[ed.from], b = nodeMap[ed.to];
        if (!a || !b) return;
        var idx = portsById[b.id].findIndex(function (p) { return p.port === ed.toPort; });
        if (idx < 0) return;
        var p1 = portPos(a, "out"), p2 = portPos(b, "in", idx);
        var kind = kindOfNode(a), color = KIND_COLOR[kind] || KIND_COLOR.file;
        var st = states[b.id];
        var live = st && (st.kind === "running" || st.kind === "starting");
        var pathD = wirePath(p1, p2);
        edgeEls.push(h("g", { key: ed.id, className: cx("gx-cv-edge", sel.edge === ed.id && "is-sel", live && "is-live") },
          h("path", {
            d: pathD, className: "gx-cv-edge-hit",
            onPointerDown: function (e) { e.stopPropagation(); if (e.button !== 0) return; closeMenus(); setSel({ nodes: {}, edge: ed.id }); },
            onDoubleClick: function (e) { e.stopPropagation(); var d = docRef.current; apply(Object.assign({}, d, { edges: d.edges.filter(function (x) { return x.id !== ed.id; }) })); },
          }),
          h("path", { d: pathD, className: "gx-cv-edge-line", style: { stroke: color, color: color } })));
        var note = feedNote(kind, portsById[b.id][idx].want);
        if (note || sel.edge === ed.id) {
          tags.push(h("div", {
            key: ed.id, className: cx("gx-cv-tag", sel.edge === ed.id && "is-sel"), style: { left: (p1.x + p2.x) / 2 + "px", top: (p1.y + p2.y) / 2 + "px" },
          }, note || "wire", sel.edge === ed.id ? h("button", {
            type: "button", title: "Remove wire (Delete)", className: "gx-cv-tag-x",
            onPointerDown: function (e) { e.stopPropagation(); },
            onClick: function (e) { e.stopPropagation(); deleteSelection(); },
          }, h(Icon, { name: "x", size: 10, stroke: 2.6 })) : null));
        }
      });
      var tempWire = null;
      if (wire) {
        if (wire.from) {
          var fn = nodeMap[wire.from.node];
          if (fn) tempWire = h("path", { d: wirePath(portPos(fn, "out"), { x: wire.x, y: wire.y }), className: "gx-cv-wire", style: { stroke: KIND_COLOR[wire.from.kind] } });
        } else if (wire.to) {
          var tn = nodeMap[wire.to.node];
          var ti = tn ? portsById[tn.id].findIndex(function (p) { return p.port === wire.to.port; }) : -1;
          if (tn && ti >= 0) tempWire = h("path", { d: wirePath({ x: wire.x, y: wire.y }, portPos(tn, "in", ti)), className: "gx-cv-wire", style: { stroke: KIND_COLOR[wire.to.want] } });
        }
      }

      var ctxNode = ctxMenu ? nodeMap[ctxMenu.node] : null;
      var ctxRunnable = ctxNode && (ctxNode.type === "gen" || ctxNode.type === "llm");
      var selRunnable = selIds.filter(function (id) { var n = nodeMap[id]; return n.type === "gen" || n.type === "llm"; }).length;
      var saveLabel = saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved" : saveState === "dirty" ? "Edited" : "Saved";

      return h("div", { className: "gx-cv" },
        h("div", {
          ref: boardRef,
          className: cx("gx-cv-board", mode === "pan" && "is-pan", spaceDown && "is-space", wire && "is-wiring"),
          style: { backgroundSize: 22 * vp.zoom + "px " + 22 * vp.zoom + "px", backgroundPosition: vp.x + "px " + vp.y + "px" },
          onPointerDown: onBoardDown, onDoubleClick: onBoardDouble, onContextMenu: onBoardMenu, onDragOver: onDragOver, onDrop: onDrop,
        },
          h("div", { className: "gx-cv-world", style: { transform: "translate(" + vp.x + "px," + vp.y + "px) scale(" + vp.zoom + ")" } },
            h("svg", { className: "gx-cv-edges" }, edgeEls, tempWire),
            tags,
            doc.nodes.map(function (n) {
              return h(MemoNode, {
                key: n.id, node: n, tool: toolMap[n.data && n.data.tool], state: states[n.id], selected: !!sel.nodes[n.id],
                ports: portsById[n.id], links: links[n.id], outKind: n.type === "note" ? null : kindOfNode(n), wiring: wiring,
                jobs: byNode[n.id], now: states[n.id] && states[n.id].kind === "running" ? props.now : 0,
                onDown: onNodeDown, onMenu: onNodeMenu, onOutDown: onOutDown, onInDown: onInDown,
                onData: function (fields, merge) { patchNode(n.id, fields, merge); },
                improving: !!improving[n.id], onImprove: improvePrompt,
                onRun: function (node) { runNodes([node.id]); }, onStop: stopNode, onBrowse: browse,
                onOpen: function (job) { props.onOpen(job.id); },
              });
            }),
            marquee ? h("div", { className: "gx-cv-marquee", style: { left: marquee.x0 + "px", top: marquee.y0 + "px", width: marquee.x1 - marquee.x0 + "px", height: marquee.y1 - marquee.y0 + "px" } }) : null),

          doc.nodes.length === 0 ? h("div", { className: "gx-cv-hint" },
            h("div", { className: "gx-cv-hint-art" }, h(Icon, { name: "flow", size: 26 })),
            h("h3", null, "Build a flow"),
            h("p", { className: "gx-dim" }, "Describe it in the bar below and your LLM builds it. Or double-click anywhere to add a node, drop images, videos and audio here, and drag from a node's right dot to another node's input to wire them."),
            h("div", { className: "gx-cv-hint-row gx-cv-ui" },
              h("button", { className: "gx-btn", onClick: function () { var c = centerWorld(); addNode(makeNode("prompt", c.x - 300, c.y - 90)); } }, h(Icon, { name: "type", size: 14 }), "Prompt"),
              h("button", { className: "gx-btn", onClick: function () { var c = centerWorld(); var n = addNode(makeNode("ref", c.x - 300, c.y - 90)); setTimeout(function () { browse(n); }, 30); } }, h(Icon, { name: "upload", size: 14 }), "Reference"),
              h("button", { className: "gx-btn", onClick: function () { var r = boardRef.current.getBoundingClientRect(); openMenu(r.left + r.width / 2 - 135, r.top + r.height / 2 - 60, null); } }, h(Icon, { name: "sparkles", size: 14 }), "Model…"))) : null,

          h("div", { className: "gx-cv-top" },
            h("button", { className: "gx-cv-chip gx-cv-ui", title: "All canvases", onClick: function () { flush(); props.onClose(); } }, h(Icon, { name: "back", size: 14 }), "Canvases"),
            h("input", {
              className: "gx-cv-name gx-cv-ui", value: nameDraft != null ? nameDraft : doc.name, spellCheck: false, "aria-label": "Canvas name",
              onFocus: function () { setNameDraft(doc.name); },
              onChange: function (e) { setNameDraft(e.target.value); },
              onBlur: function () {
                var v = (nameDraft || "").trim() || "Untitled canvas";
                setNameDraft(null);
                if (v !== doc.name) apply(Object.assign({}, docRef.current, { name: v }), { noHistory: true });
              },
              onKeyDown: function (e) { if (e.key === "Enter" || e.key === "Escape") { if (e.key === "Escape") setNameDraft(doc.name); e.currentTarget.blur(); } },
            }),
            h("span", { className: cx("gx-cv-save", "is-" + saveState) }, saveLabel),
            h("span", { className: "gx-cv-spacer" }),
            runningCount ? h("span", { className: "gx-running gx-cv-chip gx-cv-ui" }, h("i", { className: "gx-dot" }), runningCount + " running") : null,
            runningCount ? h("button", { className: "gx-cv-chip gx-cv-ui", onClick: stopAll, title: "Stop every node on this canvas" }, h(Icon, { name: "stop", size: 13 }), "Stop") : null,
            h("button", {
              className: "gx-cv-run gx-cv-ui", onClick: function () { runNodes(selRunnable ? selIds : []); },
              title: selRunnable ? "Run the selected nodes, plus any input that has no result yet (Ctrl+Enter)" : "Run every model on the board in order (Ctrl+Enter)",
            }, h(Icon, { name: "play", size: 13, fill: true }), selRunnable ? "Run selected" : "Run all")),

          h("div", { className: "gx-cv-tools gx-cv-ui", onPointerDown: function (e) { e.stopPropagation(); }, onDoubleClick: function (e) { e.stopPropagation(); } },
            h("button", { className: cx("gx-cv-tool", mode === "select" && "is-on"), title: "Select (V)", onClick: function () { setMode("select"); } }, h(Icon, { name: "pointer", size: 15 })),
            h("button", { className: cx("gx-cv-tool", mode === "pan" && "is-on"), title: "Pan (H) · or hold Space, or drag with the middle button", onClick: function () { setMode("pan"); } }, h(Icon, { name: "hand", size: 15 })),
            h("span", { className: "gx-cv-sep" }),
            h("button", { className: "gx-cv-tool", title: "Add a node (double-click the board)", onClick: function (e) { var r = e.currentTarget.getBoundingClientRect(); openMenu(r.left - 100, r.top - 440, null); } }, h(Icon, { name: "plus", size: 15 }), "Add"),
            h("button", { className: "gx-cv-tool", title: "Prompt node", onClick: function () { var c = centerWorld(); addNode(makeNode("prompt", c.x - 140, c.y - 90)); } }, h(Icon, { name: "type", size: 15 })),
            h("button", { className: "gx-cv-tool", title: "Reference node (upload)", onClick: function () { var c = centerWorld(); var n = addNode(makeNode("ref", c.x - 120, c.y - 100)); setTimeout(function () { browse(n); }, 30); } }, h(Icon, { name: "upload", size: 15 })),
            toolMap.llm ? h("button", { className: "gx-cv-tool", title: "LLM Assistant node", onClick: function () { var c = centerWorld(); addNode(makeNode("llm", c.x - 150, c.y - 120)); } }, h(Icon, { name: "chat", size: 15 })) : null,
            h("button", { className: "gx-cv-tool", title: "Sticky note", onClick: function () { var c = centerWorld(); addNode(makeNode("note", c.x - 110, c.y - 60)); } }, h(Icon, { name: "note", size: 15 })),
            h("span", { className: "gx-cv-sep" }),
            h("button", { className: "gx-cv-tool", title: "Undo (Ctrl+Z)", disabled: !past.current.length, onClick: undo }, h(Icon, { name: "undo", size: 15 })),
            h("button", { className: "gx-cv-tool", title: "Redo (Ctrl+Shift+Z)", disabled: !future.current.length, onClick: redo }, h(Icon, { name: "redo", size: 15 })),
            h("span", { className: "gx-cv-sep" }),
            h("button", { className: cx("gx-cv-tool", assetsOpen && "is-on"), title: "Assets: your results, to drag in", onClick: function () { setAssetsOpen(!assetsOpen); } }, h(Icon, { name: "grid", size: 15 }), "Assets")),

          h(AskBar, {
            busy: asking, reply: askReply, onAsk: askBoard, onCancel: cancelAsk, onDismiss: function () { setAskReply(null); },
            placeholder: doc.nodes.length ? "Ask your LLM to change this flow…" : "Describe a flow and your LLM builds it…",
          }),

          h("div", { className: "gx-cv-zoom gx-cv-ui", onPointerDown: function (e) { e.stopPropagation(); }, onDoubleClick: function (e) { e.stopPropagation(); } },
            miniOpen ? h(Minimap, {
              nodes: doc.nodes, sizes: sizes.current, vp: vp, boardW: boardSize.w, boardH: boardSize.h, toolMap: toolMap,
              onJump: function (wx, wy) { var v = vpRef.current; setVp({ zoom: v.zoom, x: boardSize.w / 2 - wx * v.zoom, y: boardSize.h / 2 - wy * v.zoom }); },
            }) : null,
            h("div", { className: "gx-cv-zoombar" },
              h("button", { className: cx("gx-cv-tool", miniOpen && "is-on"), title: "Minimap", onClick: function () { setMiniOpen(!miniOpen); } }, h(Icon, { name: "map", size: 14 })),
              h("button", { className: "gx-cv-tool", title: "Zoom out (−)", onClick: function () { zoomBy(1 / 1.2); } }, h(Icon, { name: "minus", size: 14 })),
              h("button", { className: "gx-cv-tool gx-cv-pct", title: "Back to 100%", onClick: function () { zoomTo(1); } }, Math.round(vp.zoom * 100) + "%"),
              h("button", { className: "gx-cv-tool", title: "Zoom in (+)", onClick: function () { zoomBy(1.2); } }, h(Icon, { name: "plus", size: 14 })),
              h("button", { className: "gx-cv-tool", title: "Fit everything (F)", onClick: fitView }, h(Icon, { name: "fit", size: 14 })))),

          assetsOpen ? h(Assets, {
            jobs: props.jobs, onClose: function () { setAssetsOpen(false); },
            onAdd: function (path) { var c = centerWorld(); addNode(makeNode("ref", c.x - 120, c.y - 110, { path: path, kind: kindOfPath(path), name: baseName(path) })); },
          }) : null,

          menu ? h(AddMenu, {
            x: menu.x, y: menu.y, groups: menuGroups(menu.link), onPick: pickMenu, onClose: function () { setMenu(null); },
            title: menu.link && menu.link.from ? "Send " + KIND_NAME[menu.link.from.kind] + " to…" : menu.link && menu.link.to ? "Feed " + KIND_NAME[menu.link.to.want] + " from…" : null,
          }) : null,

          ctxMenu && ctxNode ? h("div", {
            className: "gx-cv-ctx gx-cv-ui", style: { left: ctxMenu.x + "px", top: ctxMenu.y + "px" },
            onPointerDown: function (e) { e.stopPropagation(); }, onContextMenu: function (e) { e.preventDefault(); },
          },
            ctxRunnable ? h("button", { onClick: function () { setCtxMenu(null); runNodes([ctxNode.id]); } }, h(Icon, { name: "play", size: 13 }), "Run node") : null,
            ctxRunnable && states[ctxNode.id] && states[ctxNode.id].job ? h("button", { onClick: function () { setCtxMenu(null); props.onOpen(states[ctxNode.id].job.id); } }, h(Icon, { name: "expand", size: 13 }), "Open result") : null,
            h("button", { onClick: function () { setCtxMenu(null); duplicateSelection(); } }, h(Icon, { name: "copy", size: 13 }), "Duplicate", h("kbd", null, "Ctrl D")),
            h("button", { onClick: function () { setCtxMenu(null); var d = docRef.current; apply(Object.assign({}, d, { edges: d.edges.filter(function (x) { return x.from !== ctxNode.id && x.to !== ctxNode.id; }) })); } }, h(Icon, { name: "x", size: 13 }), "Disconnect"),
            h("button", { className: "is-danger", onClick: function () { setCtxMenu(null); deleteSelection(); } }, h(Icon, { name: "trash", size: 13 }), "Delete", h("kbd", null, "Del"))) : null,

          h("input", {
            ref: fileRef, type: "file", hidden: true,
            onChange: function (e) {
              var f = e.target.files && e.target.files[0];
              e.target.value = "";
              if (f && fileTarget.current && nodeById(fileTarget.current)) uploadInto(fileTarget.current, f);
            },
          })),

        selNode || selIds.length > 1 ? h(Inspector, {
          node: selNode, tool: selNode ? toolMap[selNode.data && selNode.data.tool] : null,
          multi: selIds.length > 1 ? selIds.length : 0, multiRunnable: selRunnable,
          tools: catalog.tools, categories: catalog.categories,
          ports: selNode ? portsById[selNode.id] : [], links: selNode ? links[selNode.id] : {},
          state: selNode ? states[selNode.id] : null, jobs: selNode ? byNode[selNode.id] : [],
          onData: function (fields, merge) { if (selNode) patchNode(selNode.id, fields, merge); },
          improving: selNode ? !!improving[selNode.id] : false, onImprove: improvePrompt,
          improveFor: selNode && selNode.type === "prompt" ? improveLabel(selNode.id) : null,
          onTool: function (id) { if (selNode) setTool(selNode.id, id); },
          onRun: function (node) { runNodes([node.id]); }, onStop: stopNode, onRunSelected: runSelected,
          onBrowse: browse, onOpen: function (job) { props.onOpen(job.id); },
          onDelete: deleteSelection, onDuplicate: duplicateSelection,
        }) : null);
    }

    // ── canvas: home (boards + templates) ────────────────────────────────────
    function TemplatePreview(props) {
      var tpl = props.tpl, toolMap = props.toolMap;
      if (!tpl.nodes.length) return h("div", { className: "gx-ch-prev" });
      var b = bboxOf(tpl.nodes), W = 260, H = 104, pad = 30;
      var s = Math.min(W / (b.x1 - b.x0 + pad * 2), H / (b.y1 - b.y0 + pad * 2));
      var ox = (W - (b.x1 - b.x0) * s) / 2 - b.x0 * s, oy = (H - (b.y1 - b.y0) * s) / 2 - b.y0 * s;
      var byId = {};
      tpl.nodes.forEach(function (n) { byId[n.id] = n; });
      return h("svg", { className: "gx-ch-prev", viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "xMidYMid meet" },
        tpl.edges.map(function (e, i) {
          var a = byId[e.from], c = byId[e.to];
          if (!a || !c) return null;
          var p1 = { x: (a.x + (NODE_W[a.type] || 280)) * s + ox, y: (a.y + 20) * s + oy }, p2 = { x: c.x * s + ox, y: (c.y + 55) * s + oy };
          return h("path", { key: i, d: wirePath(p1, p2), fill: "none", stroke: KIND_COLOR[outputKind(a, toolMap[a.data && a.data.tool])] || "#888", strokeWidth: 1.6, opacity: 0.8 });
        }),
        tpl.nodes.map(function (n) {
          var k = n.type === "note" ? null : outputKind(n, toolMap[n.data && n.data.tool]);
          return h("rect", {
            key: n.id, x: n.x * s + ox, y: n.y * s + oy, width: (NODE_W[n.type] || 280) * s, height: (EST_H[n.type] || 200) * s * 0.7, rx: 4,
            fill: n.type === "note" ? "rgba(245,215,110,.25)" : "rgba(127,127,140,.16)", stroke: n.type === "note" ? "rgba(245,215,110,.5)" : KIND_COLOR[k] || "#888", strokeWidth: 1.2,
          });
        }));
    }

    function CanvasHome(props) {
      var _l = useState(null), list = _l[0], setList = _l[1];
      var _d = useState(null), confirmDel = _d[0], setConfirmDel = _d[1];
      var _b = useState(false), busy = _b[0], setBusy = _b[1];
      var _a = useState(null), asking = _a[0], setAsking = _a[1];
      var _r = useState(null), reply = _r[0], setReply = _r[1];
      var askCtl = useRef(null);
      var toolMap = props.toolMap;
      useEffect(function () { return function () { if (askCtl.current) askCtl.current.abort(); }; }, []);
      function askNew(request, run) {
        if (asking) return Promise.resolve(false);
        setReply(null);
        setAsking({ t0: Date.now(), run: run });
        var ctl = new AbortController();
        askCtl.current = ctl;
        return api("canvas/ask", { request: request, run: !!run, llmModel: chosenLlmModel() }, ctl.signal).then(function (r) {
          if (!r.changed) { setReply({ text: r.reply }); return false; }
          props.notify((r.say || "Built “" + r.name + "”") + (r.run === "started" ? " It is running." : ""));
          props.onOpen(r.canvasId);
          return true;
        }).catch(function (e) {
          if (!(e && e.name === "AbortError")) props.notify(String((e && e.message) || e), "error");
          return false;
        }).finally(function () { askCtl.current = null; setAsking(null); });
      }
      function load() { api("canvas/list").then(function (d) { setList(d.canvases || []); }).catch(function (e) { setList([]); props.notify(String(e.message || e), "error"); }); }
      useEffect(load, []);
      function create(tpl) {
        if (busy) return;
        setBusy(true);
        var doc = makeCanvas(tpl);
        api("canvas/save", { canvas: doc }).then(function () { props.onOpen(doc.id); })
          .catch(function (e) { props.notify(String(e.message || e), "error"); })
          .finally(function () { setBusy(false); });
      }
      function remove(id) {
        if (confirmDel !== id) {
          setConfirmDel(id);
          setTimeout(function () { setConfirmDel(function (c) { return c === id ? null : c; }); }, 3000);
          return;
        }
        setConfirmDel(null);
        api("canvas/delete", { id: id }).then(load).catch(function (e) { props.notify(String(e.message || e), "error"); });
      }
      var templates = props.templates || [];
      return h("div", { className: "gx-ch" },
        h("div", { className: "gx-ch-head" },
          h("h2", null, "Canvas"),
          h("p", null, "Wire prompts, references and models into one flow. A node starts once everything it reads from has finished; independent branches queue together, and the chain keeps running on the dsh machine if you close the page."),
          h(AskBar, {
            big: true, busy: asking, reply: reply, onAsk: askNew,
            onCancel: function () { if (askCtl.current) askCtl.current.abort(); }, onDismiss: function () { setReply(null); },
            placeholder: "Describe a flow and your LLM builds it on a new canvas…",
          })),
        h("div", { className: "gx-ch-sec" }, "Your canvases"),
        h("div", { className: "gx-ch-grid" },
          h("button", { className: "gx-ch-card gx-ch-new", onClick: function () { create(null); }, disabled: busy },
            h("span", { className: "gx-ch-plus" }, h(Icon, { name: "plus", size: 20 })), h("span", null, "New blank canvas")),
          (list || []).map(function (c) {
            return h("div", { key: c.id, className: "gx-ch-card gx-ch-board", role: "button", tabIndex: 0,
              onClick: function () { props.onOpen(c.id); },
              onKeyDown: function (e) { if (e.key === "Enter") props.onOpen(c.id); },
            },
              h("div", { className: "gx-ch-board-ic" }, h(Icon, { name: "flow", size: 20 })),
              h("div", { className: "gx-ch-name" }, c.name || "Untitled canvas"),
              h("div", { className: "gx-dim" }, c.nodeCount + " node" + (c.nodeCount === 1 ? "" : "s") + " · edited " + fmtAgo(c.updatedAt || c.createdAt)),
              h("button", {
                className: cx("gx-ch-del", confirmDel === c.id && "is-confirm"), title: "Delete canvas",
                onClick: function (e) { e.stopPropagation(); remove(c.id); },
              }, confirmDel === c.id ? "Delete?" : h(Icon, { name: "trash", size: 13 })));
          }),
          list === null ? h("div", { className: "gx-ch-card gx-ch-loading" }, h(Icon, { name: "sparkles", size: 18, className: "gx-pulse" })) : null),
        templates.length ? h("div", { className: "gx-ch-sec" }, "Start from a template") : null,
        h("div", { className: "gx-ch-grid" }, templates.map(function (t) {
          return h("button", { key: t.id, className: "gx-ch-card gx-ch-tpl", onClick: function () { create(t); }, disabled: busy },
            h(TemplatePreview, { tpl: t, toolMap: toolMap }),
            h("div", { className: "gx-ch-name" }, t.name),
            h("div", { className: "gx-dim gx-ch-blurb" }, t.blurb));
        })));
    }

    function CanvasView(props) {
      var _id = useState(function () { try { return window.localStorage.getItem(CANVAS_KEY) || null; } catch (e) { return null; } });
      var openId = _id[0], setOpenIdState = _id[1];
      function setOpenId(id) {
        setOpenIdState(id);
        try { if (id) window.localStorage.setItem(CANVAS_KEY, id); else window.localStorage.removeItem(CANVAS_KEY); } catch (e) { /* storage off */ }
      }
      var toolMap = useMemo(function () {
        var m = {};
        props.catalog.tools.forEach(function (t) { m[t.id] = t; });
        return m;
      }, [props.catalog]);
      // When an assistant builds or edits another canvas over MCP, open it here.
      var seen = useRef(null);
      var openRef = useRef(openId);
      openRef.current = openId;
      var notify = props.notify;
      useEffect(function () {
        var alive = true;
        function tick() {
          api("canvas/focus").then(function (f) {
            if (!alive) return;
            if (seen.current === null) { seen.current = f.at || 0; return; }
            if (!f.at || f.at <= seen.current) return;
            seen.current = f.at;
            if (f.by === "assistant" && f.id && f.id !== openRef.current) {
              setOpenId(f.id);
              notify("Opened “" + (f.name || "canvas") + "”, built by your assistant");
            }
          }).catch(function () {});
        }
        tick();
        var id = setInterval(tick, 2500);
        return function () { alive = false; clearInterval(id); };
      }, []);
      if (!openId) return h(CanvasHome, { toolMap: toolMap, templates: props.catalog.templates, notify: props.notify, onOpen: setOpenId });
      return h(CanvasBoard, {
        key: openId, canvasId: openId, catalog: props.catalog, toolMap: toolMap, jobs: props.jobs, now: props.now,
        notify: props.notify, refreshJobs: props.refreshJobs, onOpen: props.onOpenJob, onClose: function () { setOpenId(null); },
      });
    }

    // ── page ─────────────────────────────────────────────────────────────────
    function GenerativePage(props) {
      var saved = useMemo(loadUi, []);
      var _c = useState(null), catalog = _c[0], setCatalog = _c[1];
      var _cat = useState(saved.cat || "image"), cat = _cat[0], setCat = _cat[1];
      var _tid = useState(saved.toolByCat || {}), toolByCat = _tid[0], setToolByCat = _tid[1];
      var _p = useState(saved.params || {}), paramsByTool = _p[0], setParamsByTool = _p[1];
      var _pr = useState(saved.prompt || ""), prompt = _pr[0], setPrompt = _pr[1];
      var _r = useState([]), refs = _r[0], setRefs = _r[1];
      var _j = useState([]), jobs = _j[0], setJobs = _j[1];
      var _st = useState(null), status = _st[0], setStatus = _st[1];
      var _f = useState("all"), filter = _f[0], setFilter = _f[1];
      var _q = useState(""), query = _q[0], setQuery = _q[1];
      var _v = useState(null), viewerId = _v[0], setViewerId = _v[1];
      var _t = useState(null), toast = _t[0], setToast = _t[1];
      var _b = useState(false), busy = _b[0], setBusy = _b[1];
      var _u = useState(false), uploading = _u[0], setUploading = _u[1];
      var _e = useState(false), enhancing = _e[0], setEnhancing = _e[1];
      var _n = useState(Date.now()), now = _n[0], setNow = _n[1];
      var _err = useState(null), loadErr = _err[0], setLoadErr = _err[1];
      var _view = useState(saved.view === "canvas" ? "canvas" : "studio"), view = _view[0], setView = _view[1];
      var promptRef = useRef(null);
      var toastTimer = useRef(null);

      function notify(text, kind) {
        clearTimeout(toastTimer.current);
        setToast({ text: text, kind: kind || "info" });
        toastTimer.current = setTimeout(function () { setToast(null); }, kind === "error" ? 7000 : 3200);
      }

      useEffect(function () {
        api("catalog").then(setCatalog).catch(function (e) { setLoadErr(String(e.message || e)); });
      }, []);

      var tools = catalog ? catalog.tools : [];
      var catTools = tools.filter(function (t) { return t.cat === cat; });
      var tool = catTools.find(function (t) { return t.id === toolByCat[cat]; }) || catTools[0] || null;
      var params = tool ? Object.assign(defaultsFor(tool), paramsByTool[tool.id] || {}) : {};

      useEffect(function () {
        saveUi({ cat: cat, toolByCat: toolByCat, params: paramsByTool, prompt: prompt, view: view });
      }, [cat, toolByCat, paramsByTool, prompt, view]);

      function refreshJobs() {
        api("jobs").then(function (d) { setJobs(d.jobs || []); }).catch(function () {});
      }

      // Poll jobs fast while something runs, slowly otherwise.
      var anyActive = jobs.some(function (j) { return ACTIVE[j.status]; });
      useEffect(function () {
        var alive = true;
        function tick() {
          api("jobs").then(function (d) { if (alive) setJobs(d.jobs || []); }).catch(function () {});
        }
        tick();
        var id = setInterval(tick, anyActive ? 1200 : 6000);
        return function () { alive = false; clearInterval(id); };
      }, [anyActive]);
      useEffect(function () {
        var alive = true;
        function tick() { api("status").then(function (d) { if (alive) setStatus(d); }).catch(function () { if (alive) setStatus({ online: false }); }); }
        tick();
        var id = setInterval(tick, anyActive ? 4000 : 10000);
        return function () { alive = false; clearInterval(id); };
      }, [anyActive]);
      useEffect(function () {
        if (!anyActive) return;
        var id = setInterval(function () { setNow(Date.now()); }, 1000);
        return function () { clearInterval(id); };
      }, [anyActive]);

      // Trim refs when switching to a tool that takes fewer.
      useEffect(function () {
        if (!tool) return;
        var max = (tool.refs && tool.refs.max) || 0;
        var accept = tool.refs && tool.refs.accept;
        var wants = accept === "video" ? ["video"] : accept === "audio" ? ["audio", "video"] : ["image"];
        setRefs(function (cur) {
          var next = cur.filter(function (r) { return wants.indexOf(r.kind) !== -1; }).slice(0, max);
          return next.length === cur.length ? cur : next;
        });
      }, [tool && tool.id]);

      function pickTool(id) {
        var next = Object.assign({}, toolByCat);
        next[cat] = id;
        setToolByCat(next);
      }
      function setParam(key, value) {
        var next = Object.assign({}, paramsByTool);
        next[tool.id] = Object.assign({}, params);
        next[tool.id][key] = value;
        setParamsByTool(next);
      }

      function addFiles(files) {
        if (!tool || !files.length) return;
        var max = (tool.refs && tool.refs.max) || 0;
        var room = max - refs.length;
        if (room <= 0) return notify(max ? "This model takes " + max + " reference" + (max > 1 ? "s" : "") : "This model takes no references", "error");
        setUploading(true);
        var picked = files.slice(0, room);
        Promise.all(picked.map(uploadFile)).then(function (results) {
          setRefs(function (cur) { return cur.concat(results.map(function (r, i) { return { path: r.path, kind: r.kind, name: picked[i].name || "" }; })).slice(0, max); });
        }).catch(function (e) { notify(String(e.message || e), "error"); })
          .finally(function () { setUploading(false); });
      }
      function addPath(path) {
        var max = (tool && tool.refs && tool.refs.max) || 0;
        if (refs.length >= max) return notify(max ? "References are full" : "This model takes no references", "error");
        if (refs.some(function (r) { return r.path === path; })) return;
        setRefs(refs.concat([{ path: path, kind: kindOfPath(path) }]));
      }

      var missing = (status && status.missing) || {};
      var lacking = tool ? missing[tool.id] : null;
      var refsOk = !tool || refs.length >= ((tool.refs && tool.refs.min) || 0);
      var promptOk = !tool || tool.noPrompt || prompt.trim() !== "";
      var canGo = !!tool && refsOk && promptOk && !lacking && !busy && !uploading;

      function generate() {
        if (!canGo) {
          if (lacking) notify(tool.label + " needs model files your ComfyUI does not have: " + lacking.join(", "), "error");
          else if (!refsOk) notify(tool.refs.label + " needed", "error");
          else if (!promptOk && promptRef.current) promptRef.current.focus();
          return;
        }
        setBusy(true);
        api("run", { tool: tool.id, prompt: tool.noPrompt ? "" : prompt, params: params, refs: refs.map(function (r) { return r.path; }) })
          .then(function (d) {
            setJobs(function (cur) {
              var ids = {};
              d.jobs.forEach(function (j) { ids[j.id] = 1; });
              return d.jobs.concat(cur.filter(function (j) { return !ids[j.id]; }));
            });
            var failed = d.jobs.find(function (j) { return j.status === "error"; });
            if (failed) notify(failed.error, "error");
            setFilter("all");
          })
          .catch(function (e) { notify(String(e.message || e), "error"); })
          .finally(function () { setBusy(false); });
      }

      function enhance() {
        if (!tool || prompt.trim() === "" || enhancing) return;
        setEnhancing(true);
        api("enhance", { tool: tool.id, prompt: prompt, params: params, llmModel: chosenLlmModel(), refs: refs.map(function (r) { return { path: r.path, name: r.name || "" }; }) })
          .then(function (d) {
            setPrompt(d.prompt);
            if (d.params) {
              var next = Object.assign({}, paramsByTool);
              next[tool.id] = Object.assign({}, params, d.params);
              setParamsByTool(next);
            }
          })
          .catch(function (e) { notify(String(e.message || e), "error"); })
          .finally(function () { setEnhancing(false); });
      }

      function act(kind, job, a, b, c) {
        if (kind === "open") return setViewerId(job.id);
        if (kind === "cancel" || kind === "delete" || kind === "favorite") {
          if (kind === "favorite") setJobs(jobs.map(function (j) { return j.id === job.id ? Object.assign({}, j, { favorite: !j.favorite }) : j; }));
          if (kind === "delete") setJobs(jobs.filter(function (j) { return j.id !== job.id; }));
          return api(kind, { id: job.id }).catch(function (e) { notify(String(e.message || e), "error"); });
        }
        if (kind === "reuse") {
          var t = tools.find(function (x) { return x.id === job.tool; });
          if (!t || t.canvasOnly) return notify("Reuse works for Studio models; this one lives on the canvas.");
          setView("studio");
          setCat(t.cat);
          var tb = Object.assign({}, toolByCat); tb[t.cat] = t.id; setToolByCat(tb);
          var np = Object.assign({}, paramsByTool); np[t.id] = Object.assign({}, job.params, { seed: null }); setParamsByTool(np);
          setPrompt(job.prompt || "");
          setRefs((job.refs || []).map(function (p) { return { path: p, kind: kindOfPath(p) }; }));
          return notify("Settings loaded. The seed is random again.");
        }
        if (kind === "follow") {
          var target = tools.find(function (x) { return x.id === a; });
          if (!target) return;
          setViewerId(null);
          setView("studio");
          setCat(target.cat);
          var tb2 = Object.assign({}, toolByCat); tb2[target.cat] = target.id; setToolByCat(tb2);
          setRefs([{ path: b, kind: kindOfPath(b) }]);
          if (!c && target.cat === "video" && job.cat === "image") setPrompt(job.prompt || "");
          if (promptRef.current && !target.noPrompt) setTimeout(function () { promptRef.current && promptRef.current.focus(); }, 50);
          return notify(target.label + " · reference loaded");
        }
        if (kind === "extend") {
          // Extend = the clip's last frame becomes the first frame of a new Image→Video shot.
          notify("Grabbing the last frame…");
          return api("lastframe", { path: a })
            .then(function (d) { act("follow", job, "h3-i2v", d.path); notify("Last frame loaded: describe what happens next"); })
            .catch(function (e) { notify(String(e.message || e), "error"); });
        }
        if (kind === "copy" || kind === "chat") {
          var done = function () {
            if (kind === "chat") {
              notify("Path copied. Paste it into the new chat.");
              setViewerId(null);
              props.onNewChat && props.onNewChat();
            } else notify(b === "text" ? "Text copied" : "Path copied");
          };
          if (navigator.clipboard) navigator.clipboard.writeText(a).then(done, function () { notify(a); });
          else notify(a);
        }
      }

      var shown = jobs.filter(function (j) {
        if (filter === "fav" && !j.favorite) return false;
        if (filter !== "all" && filter !== "fav" && j.cat !== filter) return false;
        if (query && (j.prompt + " " + j.label).toLowerCase().indexOf(query.toLowerCase()) === -1) return false;
        return true;
      });
      var viewerJob = viewerId ? jobs.find(function (j) { return j.id === viewerId; }) : null;
      var activeCount = jobs.filter(function (j) { return ACTIVE[j.status]; }).length;

      function onPromptKey(e) {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); generate(); }
      }
      function onPaste(e) {
        var files = Array.prototype.slice.call((e.clipboardData && e.clipboardData.files) || []);
        if (files.length && tool && tool.refs && tool.refs.max) { e.preventDefault(); addFiles(files); }
      }

      var statusPill = !status ? h("span", { className: "gx-status" }, h("i", { className: "gx-dot" }), "Connecting…")
        : !status.online ? h("span", { className: "gx-status is-off", title: "ComfyUI at " + (status.comfy || "?") + " is not answering" }, h("i", { className: "gx-dot" }), "ComfyUI offline")
        : h("span", { className: cx("gx-status", (status.running || status.pending) && "is-busy"), title: status.gpu ? status.gpu.name : "" },
          h("i", { className: "gx-dot" }),
          status.running || status.pending ? "GPU busy · " + (status.running + status.pending) + " in queue" : "GPU ready",
          status.gpu && status.gpu.vramTotal ? h("span", { className: "gx-dim" }, " · " + Math.round((status.gpu.vramTotal - status.gpu.vramFree) / 1073741824 * 10) / 10 + "/" + Math.round(status.gpu.vramTotal / 1073741824) + " GB") : null);

      if (loadErr) return h("div", { className: "gx-root gx-center" }, h(Icon, { name: "alert", size: 28 }), h("p", null, "Generative couldn't load: ", loadErr));
      if (!catalog) return h("div", { className: "gx-root gx-center" }, h(Icon, { name: "sparkles", size: 28, className: "gx-pulse" }));

      return h("div", { className: "gx-root" },
        h("header", { className: "gx-top" },
          h("div", { className: "gx-brand" }, h("span", { className: "gx-brand-mark" }, h(Icon, { name: "sparkles", size: 16 })), "Generative"),
          h("div", { className: "gx-view", role: "tablist" },
            h("button", { role: "tab", "aria-selected": view === "studio", className: cx(view === "studio" && "is-on"), onClick: function () { setView("studio"); } }, h(Icon, { name: "sparkles", size: 14 }), "Studio"),
            h("button", { role: "tab", "aria-selected": view === "canvas", className: cx(view === "canvas" && "is-on"), onClick: function () { setView("canvas"); } }, h(Icon, { name: "flow", size: 14 }), "Canvas")),
          view === "studio" ? h("nav", { className: "gx-cats" }, catalog.categories.map(function (c) {
            return h("button", { key: c.id, className: cx("gx-cat", cat === c.id && "is-on"), onClick: function () { setCat(c.id); } },
              h(Icon, { name: c.id, size: 15 }), c.label);
          })) : h("span", { className: "gx-top-fill" }),
          statusPill),
        view === "canvas" ? h(CanvasView, {
          catalog: catalog, jobs: jobs, now: now, notify: notify, refreshJobs: refreshJobs,
          onOpenJob: function (id) { setViewerId(id); },
        }) : h("div", { className: "gx-body" },
          h("section", { className: "gx-compose" },
            h("div", { className: "gx-tools" }, catTools.map(function (t) {
              return h("button", { key: t.id, className: cx("gx-tool", tool && tool.id === t.id && "is-on", missing[t.id] && "is-missing"), onClick: function () { pickTool(t.id); } },
                h("div", { className: "gx-tool-top" }, h("span", { className: "gx-tool-name" }, t.label),
                  missing[t.id] ? h("span", { className: "gx-badge is-warn", title: "Model files missing on your ComfyUI" }, "Needs models") : t.badge ? h("span", { className: "gx-badge" }, t.badge) : null),
                h("div", { className: "gx-tool-blurb" }, t.blurb));
            })),
            tool ? h("div", { className: "gx-form" },
              lacking ? h("div", { className: "gx-missing", role: "note" },
                h("b", null, "Your ComfyUI is missing the model files for " + tool.label + "."),
                h("span", null, " Put these under ComfyUI/models/ (see “Download the models” in the README), then it unlocks within a minute:"),
                h("ul", null, lacking.map(function (f) { return h("li", { key: f }, h("code", null, f)); }))) : null,
              h(RefSlots, {
                spec: tool.refs, refs: refs, uploading: uploading, onFiles: addFiles, onAddPath: addPath,
                onRemove: function (i) { setRefs(refs.filter(function (_, k) { return k !== i; })); },
              }),
              tool.noPrompt ? null : h("div", { className: "gx-prompt" },
                h("div", { className: "gx-prompt-head" },
                  h("span", { className: "gx-label" }, tool.promptLabel || "Prompt"),
                  h("div", { className: "gx-prompt-tools" },
                    h(LlmPicker, { disabled: enhancing }),
                    h("button", {
                      type: "button", className: cx("gx-enhance", enhancing && "is-busy"), disabled: prompt.trim() === "" || enhancing,
                      onClick: enhance, title: "Rewrite in the format this model reads (looks at your references too)",
                    }, h(Icon, { name: "wand", size: 13, className: enhancing ? "gx-spin" : "" }), enhancing ? "Enhancing…" : "Enhance"))),
                h("textarea", {
                  ref: promptRef, className: "gx-textarea", rows: tool.cat === "audio" && (tool.id === "kokoro" || tool.id === "drama3") ? 7 : 5,
                  value: prompt, placeholder: tool.placeholder, onChange: function (e) { setPrompt(e.target.value); },
                  onKeyDown: onPromptKey, onPaste: onPaste,
                }),
                h("div", { className: "gx-prompt-foot" }, h("span", { className: "gx-dim" }, prompt.length + " chars"), h("span", { className: "gx-dim" }, "Ctrl ↵ to generate"))),
              h("div", { className: "gx-fields" }, (tool.fields || []).map(function (f) {
                return h(Field, { key: f.key, field: f, value: params[f.key], onChange: function (v) { setParam(f.key, v); } });
              })),
              h("div", { className: "gx-go-wrap" }, h("button", { className: cx("gx-go", !canGo && "is-off"), onClick: generate, disabled: busy, title: lacking ? "Model files missing on your ComfyUI" : !refsOk ? tool.refs.label + " needed" : !promptOk ? "Write a prompt first" : "" },
                h(Icon, { name: busy ? "refresh" : "sparkles", size: 18, className: busy ? "gx-spin" : "" }),
                h("span", null, busy ? "Sending…" : "Generate" + (Number(params.count) > 1 ? " ×" + params.count : "")),
                tool.eta ? h("span", { className: "gx-go-eta" }, tool.local ? h(Icon, { name: "cpu", size: 13 }) : null, "~" + fmtSecs(tool.eta)) : null))) : null),
          h("section", { className: "gx-gallery" },
            h("div", { className: "gx-gallery-bar" },
              h("div", { className: "gx-filters" },
                [["all", "All"], ["image", "Images"], ["video", "Videos"], ["audio", "Audio"], ["3d", "3D"]].concat(jobs.some(function (j) { return j.cat === "text"; }) ? [["text", "Text"]] : [], [["fav", "★ Favorites"]]).map(function (f) {
                  return h("button", { key: f[0], className: cx("gx-filter", filter === f[0] && "is-on"), onClick: function () { setFilter(f[0]); } }, f[1]);
                })),
              h("input", { className: "gx-search", placeholder: "Search prompts", value: query, onChange: function (e) { setQuery(e.target.value); } }),
              activeCount ? h("span", { className: "gx-running" }, h("i", { className: "gx-dot" }), activeCount + " generating") : null),
            shown.length === 0
              ? h("div", { className: "gx-empty" },
                h("div", { className: "gx-empty-art" }, ["image", "video", "audio", "3d"].map(function (k) { return h("span", { key: k }, h(Icon, { name: k, size: 22 })); })),
                h("h3", null, jobs.length ? "Nothing matches" : "Make something"),
                h("p", { className: "gx-dim" }, jobs.length ? "Try another filter." : "Pick a model on the left, write a prompt and hit Generate. Everything runs on your own GPU."))
              : h("div", { className: "gx-grid" }, shown.map(function (j) {
                return h(Card, { key: j.id, job: j, act: act, now: now });
              })))),
        viewerJob ? h(Viewer, { job: viewerJob, act: act, onClose: function () { setViewerId(null); } }) : null,
        toast ? h("div", { className: cx("gx-toast", toast.kind === "error" && "is-error", view === "canvas" && "is-canvas") }, toast.text) : null);
    }

    // ── registration ─────────────────────────────────────────────────────────
    var inject = ["slots", "locale", "uiWorkspace"];

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { en: { panel: "Generative" }, zh: { panel: "生成" } });
      }, "generative: dictionaries");
      var t = ctx.locale.bind(NS);
      ctx.slots.inject("main", function () {
        return ctx.slots.register({
          name: "main", key: PANEL_ID, locale: NS,
          inject: function () {
            return { onNewChat: function () { ctx.uiWorkspace.startSession(); } };
          },
        }, GenerativePage);
      });
      ctx.slots.inject("sidebar.panellist", function () {
        return ctx.slots.register({
          name: "sidebar.panellist", id: PANEL_ID, order: 11, locale: NS,
          label: function () { return t("panel"); },
        }, SidebarIcon);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    exports.name = "dsh-generative";
    return module.exports;
  },
});

// ── stylesheet (injected once) ──────────────────────────────────────────────
if (typeof document !== "undefined" && !document.getElementById("dsh-generative-style")) {
  var gxStyle = document.createElement("style");
  gxStyle.id = "dsh-generative-style";
  gxStyle.textContent = String.raw`
.gx-root{--gx-bg:var(--dsw-alias-bg-base,#0d0d10);--gx-l1:var(--dsw-alias-bg-layer-1,#151519);--gx-l2:var(--dsw-alias-bg-layer-2,#1d1d23);--gx-l3:var(--dsw-alias-bg-layer-3,#26262e);
  --gx-b1:var(--dsw-alias-border-l1,rgba(127,127,140,.16));--gx-b2:var(--dsw-alias-border-l2,rgba(127,127,140,.26));
  --gx-t1:var(--dsw-alias-label-primary,#ededf0);--gx-t2:var(--dsw-alias-label-secondary,#a5a5b0);--gx-t3:var(--dsw-alias-label-tertiary,#71717c);
  --gx-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,140,.1));--gx-err:var(--dsw-alias-state-error-primary,#f05252);--gx-ok:var(--dsw-alias-state-success-primary,#3ecf8e);--gx-warn:var(--dsw-alias-state-warn-primary,#f5a524);
  --gx-acc:#c8f542;--gx-acc2:#5ef0c8;--gx-acc-ink:#0b0f02;--gx-r:14px;--gx-line:color-mix(in srgb,var(--gx-acc) 72%,var(--gx-t1));
  position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--gx-bg);color:var(--gx-t1);font-size:13px;overflow:hidden}
.gx-root *{box-sizing:border-box}
.gx-root :is(button,a,input,select,textarea):focus-visible{outline:2px solid var(--gx-line);outline-offset:2px}
.gx-compose,.gx-grid,.gx-viewer-side{scrollbar-width:thin;scrollbar-color:var(--gx-l3) transparent}
.gx-compose::-webkit-scrollbar,.gx-grid::-webkit-scrollbar{width:8px}
.gx-compose::-webkit-scrollbar-thumb,.gx-grid::-webkit-scrollbar-thumb{background:var(--gx-l3);border-radius:8px;border:2px solid var(--gx-bg)}
.gx-center{align-items:center;justify-content:center;gap:10px;color:var(--gx-t2)}
.gx-dim{color:var(--gx-t3)}
.gx-top{display:flex;align-items:center;gap:16px;padding:12px 22px;border-bottom:1px solid var(--gx-b1);flex:none;background:linear-gradient(to bottom,color-mix(in srgb,var(--gx-acc) 4%,var(--gx-bg)),var(--gx-bg))}
.gx-brand{display:flex;align-items:center;gap:9px;font-weight:650;font-size:15px;letter-spacing:-.01em}
.gx-brand-mark{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:linear-gradient(135deg,var(--gx-acc),var(--gx-acc2));color:var(--gx-acc-ink)}
.gx-cats{display:flex;gap:4px;padding:4px;border-radius:12px;background:var(--gx-l1);border:1px solid var(--gx-b1);margin:0 auto}
.gx-cat{display:flex;align-items:center;gap:7px;padding:7px 16px;border:0;border-radius:9px;background:transparent;color:var(--gx-t2);font:inherit;font-weight:550;cursor:pointer;transition:all .15s}
.gx-cat:hover{color:var(--gx-t1);background:var(--gx-hover)}
.gx-cat.is-on{background:var(--gx-t1);color:var(--gx-bg);box-shadow:0 2px 8px -2px rgba(0,0,0,.35)}
.gx-status{display:flex;align-items:center;gap:7px;padding:6px 11px;border-radius:999px;background:var(--gx-l1);border:1px solid var(--gx-b1);color:var(--gx-t2);font-size:12px;white-space:nowrap}
.gx-dot{width:7px;height:7px;border-radius:50%;background:var(--gx-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gx-ok) 22%,transparent);flex:none}
.gx-status.is-busy .gx-dot,.gx-running .gx-dot{background:var(--gx-acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--gx-acc) 25%,transparent);animation:gx-pulse 1.4s ease-in-out infinite}
.gx-status.is-off .gx-dot{background:var(--gx-err);box-shadow:0 0 0 3px color-mix(in srgb,var(--gx-err) 22%,transparent)}
.gx-body{display:flex;flex:1;min-height:0}
.gx-compose{width:390px;flex:none;overflow-y:auto;padding:18px 18px 0;border-right:1px solid var(--gx-b1);display:flex;flex-direction:column;gap:16px;scrollbar-width:thin}
.gx-tools{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:8px}
.gx-tool{position:relative;display:flex;flex-direction:column;overflow:hidden;text-align:left;padding:11px 12px 12px;border-radius:12px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t1);font:inherit;cursor:pointer;transition:border-color .15s,background .15s,transform .15s}
.gx-tool:hover{border-color:var(--gx-b2);transform:translateY(-1px)}
.gx-tool.is-on{border-color:var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 8%,var(--gx-l1));box-shadow:0 0 0 1px var(--gx-line) inset}
.gx-tool-top{display:flex;flex-direction:column-reverse;align-items:flex-start;gap:7px;margin-bottom:5px}
.gx-tool-name{font-weight:640;font-size:13px;line-height:1.25;letter-spacing:-.005em}
.gx-tool-blurb{color:var(--gx-t3);font-size:11.5px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.gx-badge{font-size:9.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 6px;border-radius:5px;background:var(--gx-l3);color:var(--gx-t2);white-space:nowrap}
.gx-tool.is-on .gx-badge{background:var(--gx-acc);color:var(--gx-acc-ink)}
.gx-tool::after{content:"";position:absolute;right:-30px;top:-30px;width:80px;height:80px;border-radius:50%;background:radial-gradient(var(--gx-acc),transparent 70%);opacity:0;transition:opacity .2s;pointer-events:none}
.gx-tool.is-on::after{opacity:.22}
.gx-form{display:flex;flex-direction:column;gap:16px}
.gx-label{display:block;font-size:10.5px;font-weight:650;color:var(--gx-t3);margin-bottom:8px;letter-spacing:.07em;text-transform:uppercase}
.gx-label .gx-dim{text-transform:none;letter-spacing:0;font-weight:500}
.gx-ref-row{display:flex;gap:8px;flex-wrap:wrap}
.gx-ref{position:relative;width:84px;height:84px;border-radius:11px;overflow:hidden;background:var(--gx-l2);border:1px solid var(--gx-b1)}
.gx-ref img,.gx-ref video{width:100%;height:100%;object-fit:cover;display:block}
.gx-ref-audio{width:100%;height:100%;display:grid;place-items:center;border:0;background:linear-gradient(135deg,var(--gx-l2),var(--gx-l3,var(--gx-l2)));color:var(--gx-t2);cursor:pointer}
.gx-ref-audio:hover{color:var(--gx-t1,inherit)}
.gx-ref-n{position:absolute;left:5px;top:5px;min-width:18px;height:18px;padding:0 5px;border-radius:6px;background:rgba(0,0,0,.6);color:#fff;font-size:10.5px;font-weight:700;display:grid;place-items:center}
.gx-ref-x{position:absolute;right:5px;top:5px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;display:grid;place-items:center;cursor:pointer;opacity:0;transition:opacity .15s}
.gx-ref:hover .gx-ref-x{opacity:1}
.gx-ref-drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:84px;height:84px;border-radius:11px;border:1.5px dashed var(--gx-b2);background:transparent;color:var(--gx-t2);font:inherit;font-size:11.5px;line-height:1.4;text-align:center;cursor:pointer;transition:all .15s}
.gx-ref-drop.is-wide{width:100%;height:104px}
.gx-ref-drop:hover,.gx-ref-drop.is-drag{border-color:var(--gx-line);color:var(--gx-t1);background:color-mix(in srgb,var(--gx-acc) 6%,transparent)}
.gx-prompt{border:1px solid var(--gx-b1);border-radius:var(--gx-r);background:var(--gx-l1);padding:11px 12px 8px;transition:border-color .15s,box-shadow .15s}
.gx-prompt:focus-within{border-color:var(--gx-b2);box-shadow:0 0 0 3px color-mix(in srgb,var(--gx-acc) 14%,transparent)}
.gx-prompt-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.gx-prompt-tools{display:flex;align-items:center;gap:6px;min-width:0}
.gx-model{max-width:190px;min-width:0;height:26px;padding:0 6px;border-radius:7px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t2);font:inherit;font-size:11.5px;text-overflow:ellipsis}
.gx-model:hover:not(:disabled){color:var(--gx-t1);border-color:var(--gx-line)}
.gx-ask-model{max-width:150px;height:30px;border-radius:9px}
.gx-badge.is-warn,.gx-tool.is-on .gx-badge.is-warn{color:#f0b75a;background:color-mix(in srgb,#f0b75a 14%,transparent)}
.gx-tool.is-missing .gx-tool-name{opacity:.7}
.gx-missing{padding:10px 12px;border-radius:10px;border:1px solid color-mix(in srgb,#f0b75a 35%,transparent);background:color-mix(in srgb,#f0b75a 8%,transparent);color:var(--gx-t2);font-size:12px;line-height:1.45}
.gx-missing b{color:var(--gx-t1);font-weight:600}
.gx-missing ul{margin:6px 0 0;padding-left:18px}
.gx-missing code{font-size:11px;word-break:break-all}
.gx-prompt-head .gx-label{margin:0}
.gx-prompt-foot{display:flex;justify-content:space-between;font-size:11px;padding-top:4px}
.gx-textarea{width:100%;resize:vertical;border:0;outline:0;background:transparent;color:var(--gx-t1);font:inherit;font-size:13.5px;line-height:1.55;padding:8px 0 4px;min-height:70px}
.gx-textarea::placeholder{color:var(--gx-t3)}
.gx-lyrics{border:1px solid var(--gx-b1);border-radius:11px;background:var(--gx-l1);padding:9px 11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
.gx-enhance{display:flex;align-items:center;gap:5px;padding:4px 9px;border-radius:7px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t2);font:inherit;font-size:11.5px;font-weight:550;cursor:pointer}
.gx-enhance:hover:not(:disabled){color:var(--gx-t1);border-color:var(--gx-line)}
.gx-enhance:disabled{opacity:.45;cursor:default}
.gx-fields{display:flex;flex-direction:column;gap:14px}
.gx-aspects{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.gx-aspect{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;height:50px;border-radius:9px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t2);font:inherit;font-size:11px;cursor:pointer}
.gx-aspect-box{border:1.5px solid currentColor;border-radius:2.5px;display:block}
.gx-aspect:hover{color:var(--gx-t1);border-color:var(--gx-b2)}
.gx-aspect.is-on{color:var(--gx-t1);border-color:var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 9%,var(--gx-l1))}
.gx-seg{display:flex;gap:3px;padding:3px;border-radius:10px;background:var(--gx-l1);border:1px solid var(--gx-b1)}
.gx-seg button{flex:1;padding:6px 8px;border:0;border-radius:7px;background:transparent;color:var(--gx-t2);font:inherit;font-size:12px;font-weight:550;cursor:pointer;white-space:nowrap}
.gx-seg button:hover{color:var(--gx-t1)}
.gx-seg button.is-on{background:var(--gx-l3);color:var(--gx-t1);box-shadow:0 1px 2px rgba(0,0,0,.25)}
.gx-select{position:relative}
.gx-select select{width:100%;appearance:none;padding:8px 30px 8px 11px;border-radius:10px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t1);font:inherit;cursor:pointer}
.gx-select::after{content:"";position:absolute;right:13px;top:50%;width:6px;height:6px;border-right:1.5px solid var(--gx-t2);border-bottom:1.5px solid var(--gx-t2);transform:translateY(-70%) rotate(45deg);pointer-events:none}
.gx-slider{display:flex;align-items:center;gap:12px}
.gx-slider input{flex:1;appearance:none;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--gx-acc) var(--gx-fill),var(--gx-l3) var(--gx-fill));outline:0}
.gx-slider input::-webkit-slider-thumb{appearance:none;width:16px;height:16px;border-radius:50%;background:#fff;border:0;box-shadow:0 1px 4px rgba(0,0,0,.4);cursor:pointer}
.gx-slider input::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:#fff;border:0;box-shadow:0 1px 4px rgba(0,0,0,.4);cursor:pointer}
.gx-slider-val{min-width:46px;text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.gx-seed{display:flex;gap:6px}
.gx-seed input{flex:1;padding:8px 11px;border-radius:10px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t1);font:inherit;font-variant-numeric:tabular-nums;outline:0}
.gx-seed input:focus{border-color:var(--gx-b2)}
.gx-icon-btn{display:inline-grid;place-items:center;width:30px;height:30px;flex:none;border-radius:8px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t2);cursor:pointer;text-decoration:none;transition:all .12s}
.gx-icon-btn:hover{color:var(--gx-t1);background:var(--gx-l3)}
.gx-icon-btn.is-fav{color:#ffc53d}
.gx-go-wrap{position:sticky;bottom:0;z-index:2;margin-top:-4px;padding:12px 0 18px;background:linear-gradient(to bottom,transparent,var(--gx-bg) 14px)}
.gx-go{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;padding:14px 18px;margin-top:2px;border:0;border-radius:14px;background:linear-gradient(135deg,var(--gx-acc),var(--gx-acc2));color:var(--gx-acc-ink);font:inherit;font-size:14.5px;font-weight:700;cursor:pointer;box-shadow:0 8px 28px -8px color-mix(in srgb,var(--gx-acc) 60%,transparent);transition:transform .12s,filter .12s,opacity .12s}
.gx-go:hover{transform:translateY(-1px);filter:brightness(1.05)}
.gx-go:active{transform:translateY(0)}
.gx-go.is-off{background:var(--gx-l3);color:var(--gx-t3);box-shadow:none;transform:none;filter:none}
.gx-go-eta{display:flex;align-items:center;gap:4px;margin-left:auto;font-size:11.5px;font-weight:600;opacity:.65}
.gx-gallery{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0}
.gx-gallery-bar{display:flex;align-items:center;gap:10px;padding:14px 20px;flex:none;flex-wrap:wrap}
.gx-filters{display:flex;gap:4px;flex-wrap:wrap}
.gx-filter{padding:6px 12px;border-radius:999px;border:1px solid var(--gx-b1);background:transparent;color:var(--gx-t2);font:inherit;font-size:12px;font-weight:550;cursor:pointer}
.gx-filter:hover{color:var(--gx-t1);border-color:var(--gx-b2)}
.gx-filter.is-on{background:var(--gx-l3);color:var(--gx-t1);border-color:var(--gx-b2)}
.gx-search{margin-left:auto;width:200px;padding:7px 12px;border-radius:999px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t1);font:inherit;font-size:12px;outline:0}
.gx-search:focus{border-color:var(--gx-b2)}
.gx-running{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--gx-t2)}
.gx-grid{flex:1;overflow-y:auto;padding:2px 20px 28px;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;align-content:start;scrollbar-width:thin}
.gx-card{position:relative;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;background:var(--gx-l1);border:1px solid var(--gx-b1);transition:border-color .15s,transform .15s,box-shadow .15s;animation:gx-in .3s ease both}
.gx-card:hover{border-color:var(--gx-b2);transform:translateY(-2px);box-shadow:0 16px 36px -16px rgba(0,0,0,.55)}
.gx-card.is-error{border-color:color-mix(in srgb,var(--gx-err) 35%,var(--gx-b1))}
.gx-card-media{position:relative;aspect-ratio:1/1;background:var(--gx-l2);cursor:zoom-in;overflow:hidden}
.gx-card.is-active .gx-card-media{cursor:default}
.gx-card-audio .gx-card-media{cursor:pointer}
.gx-card-media>img,.gx-card-media>video{width:100%;height:100%;object-fit:cover;display:block;transition:transform .4s}
.gx-card:hover .gx-card-media>img{transform:scale(1.03)}
.gx-media-empty{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--gx-t3);font-size:11.5px;padding:10px;text-align:center;word-break:break-all}
.gx-chip-tool{position:absolute;left:8px;top:8px;padding:3px 8px;border-radius:7px;background:rgba(0,0,0,.55);backdrop-filter:blur(6px);color:#fff;font-size:10.5px;font-weight:600;opacity:0;transition:opacity .15s;pointer-events:none}
.gx-card:hover .gx-chip-tool,.gx-card.is-active .gx-chip-tool{opacity:1}
.gx-count{position:absolute;left:8px;top:8px;transition:opacity .15s;padding:3px 7px;border-radius:7px;background:rgba(0,0,0,.55);color:#fff;font-size:10.5px;font-weight:600}
.gx-fav-dot{position:absolute;right:8px;top:8px;width:22px;height:22px;border-radius:50%;background:rgba(0,0,0,.5);color:#ffc53d;display:grid;place-items:center}
.gx-card-foot{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:flex-end;gap:8px;padding:34px 10px 10px;background:linear-gradient(to top,rgba(0,0,0,.82),rgba(0,0,0,.4) 55%,transparent);opacity:0;transform:translateY(6px);transition:opacity .18s,transform .18s;pointer-events:none}
.gx-card:hover .gx-card-foot,.gx-card:focus-within .gx-card-foot,.gx-card.is-active .gx-card-foot,.gx-card.is-error .gx-card-foot{opacity:1;transform:none;pointer-events:auto}
.gx-card:hover .gx-count{opacity:0}
.gx-card-audio .gx-card-foot{top:0;bottom:auto;align-items:flex-start;padding:10px 10px 34px;background:linear-gradient(to bottom,rgba(0,0,0,.72),transparent)}
.gx-card-audio .gx-chip-tool{display:none}
.gx-card-foot .gx-dim{color:rgba(255,255,255,.7)}
.gx-card-foot .gx-icon-btn{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.14);color:#fff;backdrop-filter:blur(8px)}
.gx-card-foot .gx-icon-btn:hover{background:rgba(255,255,255,.3)}
.gx-card-foot .gx-icon-btn.is-fav{color:#ffc53d}
.gx-card-prompt{flex:1;min-width:0;font-size:12px;font-weight:500;color:#fff;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.gx-card-actions{display:flex;gap:4px;flex:none}
.gx-card-actions .gx-icon-btn{width:26px;height:26px;border-radius:7px}
.gx-card-fail{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;text-align:center;color:var(--gx-err);font-size:11.5px;line-height:1.4;overflow:hidden}
.gx-card-fail span{color:var(--gx-t2);display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.gx-progress{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden}
.gx-progress-glow{position:absolute;inset:-40%;background:conic-gradient(from 0deg,transparent,color-mix(in srgb,var(--gx-acc) 30%,transparent),transparent 40%,color-mix(in srgb,var(--gx-acc2) 25%,transparent),transparent 75%);animation:gx-rot 4s linear infinite;filter:blur(30px);opacity:.7}
.gx-progress-body{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:78%;text-align:center;transform:translateY(-14px)}
.gx-progress-ring{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:var(--gx-l1);color:var(--gx-acc);box-shadow:0 0 0 1px var(--gx-b2);animation:gx-pulse 1.8s ease-in-out infinite}
.gx-progress-label{font-size:12px;font-weight:600;color:var(--gx-t1);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-progress-time{font-size:11px;color:var(--gx-t2);font-variant-numeric:tabular-nums;min-height:14px}
.gx-bar{width:100%;height:5px;border-radius:5px;background:color-mix(in srgb,var(--gx-t1) 12%,transparent);overflow:hidden}
.gx-bar-thin{height:2px;opacity:.6}
.gx-bar-fill{height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--gx-acc),var(--gx-acc2));transition:width .6s ease}
.gx-bar-fill.is-indet{width:35%!important;animation:gx-indet 1.3s ease-in-out infinite}
.gx-audio{position:relative;height:100%;display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:14px;background:radial-gradient(120% 100% at 0% 0%,hsl(var(--gx-hue) 70% 45% / .55),transparent 60%),radial-gradient(120% 100% at 100% 100%,hsl(calc(var(--gx-hue) + 70) 70% 45% / .5),transparent 60%),var(--gx-l2)}
.gx-wave{flex:1;display:flex;align-items:center;gap:3px;padding:6px 2px}
.gx-wave span{flex:1;border-radius:3px;background:rgba(255,255,255,.75)}
.gx-audio audio{width:100%;height:32px}
.gx-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:40px;text-align:center}
.gx-empty h3{margin:10px 0 0;font-size:17px}
.gx-empty p{margin:0;max-width:340px;line-height:1.5}
.gx-empty-art{display:flex;gap:10px}
.gx-empty-art span{display:grid;place-items:center;width:52px;height:52px;border-radius:15px;background:var(--gx-l1);border:1px solid var(--gx-b1);color:var(--gx-t2);animation:gx-float 3s ease-in-out infinite}
.gx-empty-art span:nth-child(2){animation-delay:.25s}.gx-empty-art span:nth-child(3){animation-delay:.5s}.gx-empty-art span:nth-child(4){animation-delay:.75s}
.gx-viewer{position:absolute;inset:0;z-index:50;display:grid;place-items:center;padding:24px;background:rgba(5,5,8,.72);backdrop-filter:blur(8px);animation:gx-fade .15s ease both}
.gx-viewer-box{display:flex;width:min(1280px,100%);height:min(820px,100%);border-radius:18px;overflow:hidden;background:var(--gx-l1);border:1px solid var(--gx-b2);box-shadow:0 30px 80px -20px rgba(0,0,0,.7)}
.gx-viewer-stage{position:relative;flex:1;min-width:0;display:grid;place-items:center;background:#08080a}
.gx-viewer-stage>img,.gx-viewer-stage>video{max-width:100%;max-height:100%;object-fit:contain;display:block}
.gx-viewer-audio,.gx-viewer-file{display:flex;flex-direction:column;align-items:center;gap:18px;color:#c9c9d2}
.gx-viewer-audio audio{width:min(460px,80vw)}
.gx-viewer-close{position:absolute;right:12px;top:12px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;display:grid;place-items:center;cursor:pointer}
.gx-viewer-close:hover{background:rgba(255,255,255,.22)}
.gx-viewer-side{width:340px;flex:none;display:flex;flex-direction:column;gap:16px;padding:20px;overflow-y:auto;border-left:1px solid var(--gx-b1)}
.gx-viewer-tool{display:flex;align-items:center;gap:7px;font-weight:620;flex-wrap:wrap}
.gx-viewer-prompt{font-size:13.5px;line-height:1.55;white-space:pre-wrap;color:var(--gx-t1);max-height:240px;overflow-y:auto}
.gx-viewer-lyrics{margin:0;font-size:12px;line-height:1.5;white-space:pre-wrap;color:var(--gx-t2);max-height:180px;overflow-y:auto;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.gx-viewer-params{display:flex;flex-wrap:wrap;gap:5px}
.gx-pill{padding:3px 8px;border-radius:7px;background:var(--gx-l2);border:1px solid var(--gx-b1);font-size:11px;color:var(--gx-t2)}
.gx-pill b{color:var(--gx-t3);font-weight:550}
.gx-file{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.gx-file-main{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:6px 9px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--gx-t2);font:inherit;font-size:12px;cursor:pointer;text-align:left}
.gx-file-main span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-file-main:hover{background:var(--gx-hover);color:var(--gx-t1)}
.gx-file.is-on .gx-file-main{border-color:var(--gx-b2);color:var(--gx-t1);background:var(--gx-l2)}
.gx-follow-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.gx-follow{display:flex;align-items:center;gap:7px;padding:9px 10px;border-radius:10px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t1);font:inherit;font-size:12px;font-weight:550;cursor:pointer;text-align:left}
.gx-follow:hover{border-color:var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 8%,var(--gx-l2))}
.gx-viewer-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:6px}
.gx-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 11px;border-radius:9px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t1);font:inherit;font-size:12px;font-weight:550;cursor:pointer;text-decoration:none}
.gx-btn:hover{background:var(--gx-l3)}
.gx-btn.is-fav{color:#ffc53d}
.gx-btn-danger:hover{color:var(--gx-err);border-color:color-mix(in srgb,var(--gx-err) 40%,transparent)}
.gx-toast.is-canvas{top:112px;bottom:auto}
.gx-toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;max-width:min(560px,90%);padding:10px 16px;border-radius:12px;background:var(--dsw-alias-toast-bg,#2a2a31);color:var(--dsw-alias-toast-label,#fff);font-size:12.5px;line-height:1.45;box-shadow:0 10px 30px -10px rgba(0,0,0,.6);animation:gx-up .2s ease both;word-break:break-word}
.gx-toast.is-error{background:color-mix(in srgb,var(--gx-err) 85%,#000);color:#fff}
.gx-spin{animation:gx-rot 1s linear infinite}
.gx-pulse{animation:gx-pulse 1.4s ease-in-out infinite}
@keyframes gx-rot{to{transform:rotate(360deg)}}
@keyframes gx-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.6;transform:scale(.94)}}
@keyframes gx-indet{0%{transform:translateX(-110%)}100%{transform:translateX(300%)}}
@keyframes gx-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes gx-fade{from{opacity:0}to{opacity:1}}
@keyframes gx-up{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}
@keyframes gx-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
.gx-view{display:flex;gap:3px;padding:3px;border-radius:11px;background:var(--gx-l1);border:1px solid var(--gx-b1);flex:none}
.gx-view button{display:flex;align-items:center;gap:6px;padding:5px 12px;border:0;border-radius:8px;background:transparent;color:var(--gx-t2);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;transition:all .15s}
.gx-view button:hover{color:var(--gx-t1)}
.gx-view button.is-on{background:var(--gx-l3);color:var(--gx-t1);box-shadow:0 1px 2px rgba(0,0,0,.25)}
.gx-top-fill{flex:1}
.gx-ref-slot{font-size:10px;line-height:1.2;color:var(--gx-t2)}
.gx-textcard{height:100%;display:flex;flex-direction:column;gap:8px;padding:14px;background:linear-gradient(160deg,color-mix(in srgb,var(--gx-acc) 9%,var(--gx-l2)),var(--gx-l2));color:var(--gx-acc)}
.gx-textcard p{margin:0;flex:1;overflow:hidden;color:var(--gx-t1);font-size:12px;line-height:1.5;white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:10;-webkit-box-orient:vertical}
.gx-card-text .gx-card-media{cursor:zoom-in}
.gx-viewer-text{max-width:min(720px,90%);max-height:90%;overflow:auto;padding:28px;color:#e6e6ea;font-size:14px;line-height:1.65;white-space:pre-wrap}

/* canvas home */
.gx-ch{flex:1;overflow-y:auto;padding:26px 30px 44px;scrollbar-width:thin;scrollbar-color:var(--gx-l3) transparent}
.gx-ch-head h2{margin:0 0 6px;font-size:21px;letter-spacing:-.015em}
.gx-ch-head p{margin:0;color:var(--gx-t2);max-width:680px;line-height:1.55}
.gx-ch-sec{margin:28px 0 12px;font-size:10.5px;font-weight:650;color:var(--gx-t3);letter-spacing:.07em;text-transform:uppercase}
.gx-ch-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.gx-ch-card{position:relative;display:flex;flex-direction:column;gap:6px;text-align:left;padding:14px;border-radius:14px;border:1px solid var(--gx-b1);background:var(--gx-l1);color:var(--gx-t1);font:inherit;cursor:pointer;transition:border-color .15s,transform .15s,box-shadow .15s}
.gx-ch-card:hover{border-color:var(--gx-b2);transform:translateY(-1px);box-shadow:0 14px 30px -18px rgba(0,0,0,.6)}
.gx-ch-card:disabled{opacity:.6;cursor:progress}
.gx-ch-new{align-items:center;justify-content:center;gap:10px;min-height:118px;border-style:dashed;border-color:var(--gx-b2);background:transparent;color:var(--gx-t2);font-weight:600}
.gx-ch-new:hover{color:var(--gx-t1);border-color:var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 5%,transparent)}
.gx-ch-plus{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,var(--gx-acc),var(--gx-acc2));color:var(--gx-acc-ink)}
.gx-ch-board{min-height:118px}
.gx-ch-board-ic{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:var(--gx-l2);color:var(--gx-acc);margin-bottom:4px}
.gx-ch-name{font-weight:640;font-size:13.5px;letter-spacing:-.005em}
.gx-ch-blurb{font-size:12px;line-height:1.45}
.gx-ch-del{position:absolute;right:10px;top:10px;height:28px;min-width:28px;padding:0 7px;display:grid;place-items:center;border-radius:8px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t2);font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;opacity:0;transition:opacity .15s}
.gx-ch-board:hover .gx-ch-del,.gx-ch-board:focus-within .gx-ch-del,.gx-ch-del.is-confirm{opacity:1}
.gx-ch-del:hover,.gx-ch-del.is-confirm{color:#fff;background:var(--gx-err);border-color:var(--gx-err)}
.gx-ch-loading{align-items:center;justify-content:center;min-height:118px;color:var(--gx-t3);cursor:default}
.gx-ch-prev{width:100%;height:104px;display:block;border-radius:10px;margin-bottom:6px;background-color:var(--gx-bg);background-image:radial-gradient(circle,color-mix(in srgb,var(--gx-t1) 12%,transparent) 1px,transparent 1.2px);background-size:12px 12px}

/* board */
.gx-cv{flex:1;display:flex;min-height:0;position:relative}
.gx-cv-board{position:relative;flex:1;min-width:0;overflow:hidden;background-color:var(--gx-bg);background-image:radial-gradient(circle,color-mix(in srgb,var(--gx-t1) 14%,transparent) 1px,transparent 1.3px);touch-action:none;user-select:none;-webkit-user-select:none;outline:0}
.gx-cv-board.is-pan,.gx-cv-board.is-space,.gx-cv-board.is-pan .gx-node-head,.gx-cv-board.is-space .gx-node-head{cursor:grab}
.gx-cv-board.is-panning,.gx-cv-board.is-panning *{cursor:grabbing!important}
.gx-cv-world{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}
.gx-cv-edges{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none}
.gx-cv-edge-hit{fill:none;stroke:transparent;stroke-width:16;pointer-events:stroke;cursor:pointer}
.gx-cv-edge-line{fill:none;stroke-width:2.2;opacity:.78;pointer-events:none;transition:opacity .15s,stroke-width .15s}
.gx-cv-edge:hover .gx-cv-edge-line{opacity:1;stroke-width:3}
.gx-cv-edge.is-sel .gx-cv-edge-line{opacity:1;stroke-width:3.4;filter:drop-shadow(0 0 5px currentColor)}
.gx-cv-edge.is-live .gx-cv-edge-line{opacity:1;stroke-dasharray:8 6;animation:gx-dash .6s linear infinite}
.gx-cv-wire{fill:none;stroke-width:2.4;stroke-dasharray:6 5;opacity:.95}
.gx-cv-tag{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:var(--gx-l2);border:1px solid var(--gx-b2);font-size:10.5px;font-weight:550;color:var(--gx-t2);white-space:nowrap;pointer-events:none}
.gx-cv-tag.is-sel{pointer-events:auto;color:var(--gx-t1);border-color:var(--gx-line)}
.gx-cv-tag-x{display:grid;place-items:center;width:16px;height:16px;border:0;border-radius:50%;background:var(--gx-err);color:#fff;cursor:pointer;padding:0}
.gx-cv-marquee{position:absolute;border:1px solid var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 9%,transparent);border-radius:4px;pointer-events:none}

/* nodes */
.gx-node{position:absolute;display:flex;flex-direction:column;border-radius:14px;background:var(--gx-l1);box-shadow:0 0 0 1px var(--gx-b2),0 12px 30px -16px rgba(0,0,0,.65);color:var(--gx-t1);font-size:12.5px;transition:box-shadow .15s}
.gx-node:hover{box-shadow:0 0 0 1px color-mix(in srgb,var(--gx-t1) 28%,transparent),0 14px 34px -16px rgba(0,0,0,.7)}
.gx-node.is-sel{box-shadow:0 0 0 2px var(--gx-line),0 16px 40px -16px rgba(0,0,0,.75)}
.gx-node.is-running,.gx-node.is-starting{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--gx-acc) 65%,transparent),0 0 28px -6px color-mix(in srgb,var(--gx-acc) 35%,transparent)}
.gx-node.is-sel.is-running,.gx-node.is-sel.is-starting{box-shadow:0 0 0 2px var(--gx-line),0 0 30px -6px color-mix(in srgb,var(--gx-acc) 45%,transparent)}
.gx-node.is-error{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--gx-err) 55%,transparent),0 12px 30px -16px rgba(0,0,0,.65)}
.gx-node-head{position:relative;height:40px;flex:none;display:flex;align-items:center;gap:7px;padding:0 10px 0 12px;border-bottom:1px solid var(--gx-b1);cursor:grab;font-weight:620}
.gx-node-ic{display:grid;place-items:center;width:22px;height:22px;border-radius:7px;background:var(--gx-l2);flex:none}
.gx-node-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:-.005em}
.gx-nchip{flex:none;padding:2px 7px;border-radius:6px;font-size:10px;font-weight:700;letter-spacing:.02em;background:var(--gx-l3);color:var(--gx-t2)}
.gx-nchip.is-run{background:color-mix(in srgb,var(--gx-acc) 22%,var(--gx-l2));color:var(--gx-acc)}
.gx-nchip.is-wait{background:var(--gx-l3);color:var(--gx-t2)}
.gx-nchip.is-err{background:color-mix(in srgb,var(--gx-err) 22%,var(--gx-l2));color:var(--gx-err)}
.gx-nchip.is-ok{background:color-mix(in srgb,var(--gx-ok) 18%,var(--gx-l2));color:var(--gx-ok)}
.gx-node-run{display:grid;place-items:center;width:26px;height:26px;flex:none;border:0;border-radius:8px;background:linear-gradient(135deg,var(--gx-acc),var(--gx-acc2));color:var(--gx-acc-ink);cursor:pointer;transition:transform .12s,filter .12s}
.gx-node-run:hover{transform:scale(1.06);filter:brightness(1.06)}
.gx-node-run.is-busy{background:var(--gx-l3);color:var(--gx-t1)}
.gx-node-mini{display:grid;place-items:center;width:24px;height:24px;flex:none;border-radius:7px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t2);cursor:pointer}
.gx-node-mini:hover{color:var(--gx-t1)}
.gx-ask{display:flex;flex-direction:column;gap:6px}
.gx-cv-board .gx-ask{position:absolute;left:50%;bottom:66px;z-index:11;transform:translateX(-50%);width:min(640px,calc(100% - 420px));min-width:min(340px,calc(100% - 24px))}
.gx-ask-row{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-radius:14px;background:color-mix(in srgb,var(--gx-l1) 94%,transparent);backdrop-filter:blur(12px);box-shadow:0 0 0 1px var(--gx-b2),0 12px 32px -14px rgba(0,0,0,.6);transition:box-shadow .2s}
.gx-ask-row:focus-within{box-shadow:0 0 0 1px color-mix(in srgb,var(--gx-acc) 55%,var(--gx-b2)),0 12px 32px -14px rgba(0,0,0,.6)}
.gx-ask.is-busy .gx-ask-row{box-shadow:0 0 0 1px color-mix(in srgb,var(--gx-acc) 45%,transparent),0 0 26px -6px color-mix(in srgb,var(--gx-acc) 45%,transparent)}
.gx-ask-ic{flex:none;color:var(--gx-acc)}
.gx-ask-in{flex:1;min-width:0;height:34px;padding:0;border:0;background:transparent;color:var(--gx-t1);font:inherit;font-size:13px;outline:0;resize:none}
textarea.gx-ask-in{height:auto;min-height:46px;padding:5px 0;line-height:1.5}
.gx-ask-in::placeholder{color:var(--gx-t3)}
/* the bar's own ring (:focus-within) shows focus; no second outline inside it */
.gx-root .gx-ask-in:focus,.gx-root .gx-ask-in:focus-visible{outline:0;box-shadow:none}
.gx-ask-btn{height:32px;flex:none}
.gx-ask-go{display:flex;align-items:center;gap:6px;flex:none;height:32px;padding:0 13px;border:0;border-radius:10px;background:linear-gradient(135deg,var(--gx-acc),var(--gx-acc2));color:var(--gx-acc-ink);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}
.gx-ask-go:disabled,.gx-ask-btn:disabled{opacity:.4;cursor:default}
.gx-ask-time{flex:none;min-width:28px;text-align:right;font-size:12px;color:var(--gx-t3);font-variant-numeric:tabular-nums}
.gx-ask-reply{display:flex;align-items:flex-start;gap:8px;max-height:150px;overflow:auto;padding:9px 8px 9px 12px;border-radius:12px;background:color-mix(in srgb,var(--gx-l2) 96%,transparent);backdrop-filter:blur(12px);box-shadow:0 0 0 1px var(--gx-b2);font-size:12.5px;line-height:1.5;color:var(--gx-t1)}
.gx-ask-reply span{flex:1;min-width:0;white-space:pre-wrap}
.gx-ask-reply.is-warn{box-shadow:0 0 0 1px color-mix(in srgb,var(--gx-warn) 50%,var(--gx-b2))}
.gx-ask-x{flex:none;display:grid;place-items:center;width:22px;height:22px;border:0;border-radius:7px;background:transparent;color:var(--gx-t3);cursor:pointer}
.gx-ask-x:hover{background:var(--gx-hover);color:var(--gx-t1)}
.gx-ask.is-big{max-width:760px;margin-top:18px}
.gx-ask.is-big .gx-ask-row{align-items:flex-end;padding:10px 10px 10px 14px;border-radius:16px}
.gx-ask.is-big .gx-ask-ic{align-self:flex-start;margin-top:8px}
.gx-ask-ex{display:flex;flex-wrap:wrap;gap:6px;padding:2px 2px 0}
.gx-ask-chip{height:28px;padding:0 11px;border-radius:999px;border:1px solid var(--gx-b1);background:transparent;color:var(--gx-t2);font:inherit;font-size:12px;cursor:pointer}
.gx-ask-chip:hover{background:var(--gx-hover);color:var(--gx-t1)}
.gx-node-improve{color:var(--gx-acc)}
.gx-node-improve:disabled{cursor:default}
.gx-node-ta.is-busy,.gx-textarea[readonly]{opacity:.6}
.gx-insp-improve{align-self:flex-start;margin-top:-2px}
.gx-port{position:absolute;width:14px;height:14px;border-radius:50%;background:var(--gx-l1);border:2.5px solid var(--k);cursor:crosshair;z-index:3;transition:transform .12s,opacity .12s,box-shadow .12s}
.gx-port-out{right:-7px;top:13px}
.gx-port-in{left:-7px;top:6px}
.gx-port.is-on{background:var(--k)}
.gx-port:hover{transform:scale(1.3)}
.gx-cv-board.is-wiring .gx-port.is-ok{transform:scale(1.35);box-shadow:0 0 0 4px color-mix(in srgb,var(--k) 30%,transparent)}
.gx-cv-board.is-wiring .gx-port.is-no{opacity:.2}
.gx-cv-board.is-wiring .gx-node{cursor:crosshair}
.gx-node-ins{padding:6px 0 4px;flex:none}
.gx-ni{position:relative;height:26px;display:flex;align-items:center;gap:8px;padding:0 12px 0 16px;font-size:11.5px}
.gx-ni-label{flex:none;color:var(--gx-t1);font-weight:550}
.gx-ni-src{flex:1;min-width:0;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gx-t2);font-size:11px}
.gx-ni-src.is-req{color:var(--gx-warn)}
.gx-node-media{position:relative;margin:6px 10px 8px;border-radius:10px;overflow:hidden;background:#08080a;display:flex;align-items:center;justify-content:center;min-height:60px}
.gx-node-media img,.gx-node-media video{display:block;width:100%;height:auto;max-height:340px;object-fit:contain}
.gx-node-ref .gx-node-media{margin-top:10px}
.gx-node-errbar{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:5px;padding:5px 8px;background:color-mix(in srgb,var(--gx-err) 85%,#000);color:#fff;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gx-node-prog{position:relative;margin:6px 10px 8px;border-radius:10px;overflow:hidden;background:var(--gx-l2);aspect-ratio:16/10}
.gx-node-prog .gx-progress-body{transform:none}
.gx-node-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;margin:6px 10px 8px;padding:18px 12px;min-height:110px;border-radius:10px;border:1px dashed var(--gx-b2);color:var(--gx-t2);font-size:11.5px;text-align:center;line-height:1.4}
.gx-node-empty.is-wait{border-style:solid;border-color:color-mix(in srgb,var(--gx-acc) 35%,var(--gx-b1));color:var(--gx-acc);background:color-mix(in srgb,var(--gx-acc) 5%,transparent)}
.gx-node-empty.is-err{border-color:color-mix(in srgb,var(--gx-err) 45%,transparent);color:var(--gx-err)}
.gx-node-err{color:var(--gx-t2);word-break:break-word;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;user-select:text}
.gx-node-text{margin:6px 10px 8px;padding:10px 11px;max-height:190px;overflow-y:auto;border-radius:10px;background:var(--gx-l2);font-size:12px;line-height:1.55;white-space:pre-wrap;user-select:text;scrollbar-width:thin}
.gx-node-audio{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;padding:16px 10px;background:linear-gradient(135deg,color-mix(in srgb,#f5a524 25%,var(--gx-l2)),var(--gx-l2));color:#f5a524}
.gx-node-audio audio{width:100%;height:30px}
.gx-node-strip{display:flex;gap:5px;padding:0 10px 8px;flex-wrap:wrap}
.gx-node-thumb{display:grid;place-items:center;width:34px;height:34px;padding:0;border-radius:8px;overflow:hidden;border:1.5px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t2);cursor:pointer}
.gx-node-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.gx-node-thumb.is-on{border-color:var(--gx-line);box-shadow:0 0 0 2px color-mix(in srgb,var(--gx-acc) 30%,transparent)}
.gx-node-ta{display:block;width:calc(100% - 20px);margin:8px 10px 10px;resize:vertical;border:1px solid var(--gx-b1);border-radius:10px;background:var(--gx-l2);color:var(--gx-t1);font:inherit;font-size:12.5px;line-height:1.5;padding:8px 10px;outline:0;user-select:text;scrollbar-width:thin}
.gx-node-ta:focus{border-color:var(--gx-b2);box-shadow:0 0 0 3px color-mix(in srgb,var(--gx-acc) 12%,transparent)}
.gx-node-ta::placeholder{color:var(--gx-t3)}
.gx-node-ta-sm{margin-top:0;min-height:44px}
.gx-node-foot{display:flex;flex-wrap:wrap;gap:4px;padding:0 10px 10px}
.gx-node-foot .gx-pill{font-size:10.5px}
.gx-node-drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;width:calc(100% - 20px);min-height:130px;margin:10px;padding:14px;border-radius:10px;border:1.5px dashed var(--gx-b2);background:transparent;color:var(--gx-t1);font:inherit;font-size:12px;text-align:center;line-height:1.4;cursor:pointer}
.gx-node-drop .gx-dim{font-size:11px}
.gx-node-drop:hover{border-color:var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 5%,transparent)}
.gx-node-cap{padding:0 12px 10px;color:var(--gx-t3);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-node-note{background:color-mix(in srgb,var(--note) 22%,var(--gx-l1));box-shadow:0 0 0 1px color-mix(in srgb,var(--note) 45%,transparent),0 12px 30px -16px rgba(0,0,0,.6)}
.gx-node-note.is-sel{box-shadow:0 0 0 2px var(--note),0 16px 40px -16px rgba(0,0,0,.7)}
.gx-node-note .gx-node-head{height:34px;border-bottom-color:color-mix(in srgb,var(--note) 30%,transparent)}
.gx-node-note .gx-node-ic{background:transparent;color:var(--note)}
.gx-note-ta{background:transparent;border-color:transparent;font-size:13px}
.gx-note-ta:focus{border-color:color-mix(in srgb,var(--note) 45%,transparent);box-shadow:none}
.gx-note-colors{display:flex;gap:4px}
.gx-note-dot{width:12px;height:12px;padding:0;border-radius:50%;border:1.5px solid transparent;cursor:pointer;opacity:.6}
.gx-note-dot.is-on,.gx-note-dot:hover{opacity:1;border-color:var(--gx-t1)}

/* overlays */
.gx-cv-ui{pointer-events:auto}
.gx-cv-top{position:absolute;left:12px;right:12px;top:12px;z-index:10;display:flex;align-items:center;gap:8px;pointer-events:none}
.gx-cv-chip{display:flex;align-items:center;gap:6px;height:34px;padding:0 12px;border-radius:10px;border:1px solid var(--gx-b2);background:color-mix(in srgb,var(--gx-l1) 90%,transparent);backdrop-filter:blur(10px);color:var(--gx-t1);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
.gx-cv-chip:hover{background:var(--gx-l2)}
.gx-cv-name{height:34px;width:240px;max-width:32vw;padding:0 11px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--gx-t1);font:inherit;font-size:14px;font-weight:650;letter-spacing:-.01em;outline:0;text-overflow:ellipsis}
.gx-cv-name:hover{border-color:var(--gx-b1);background:color-mix(in srgb,var(--gx-l1) 80%,transparent)}
.gx-cv-name:focus{border-color:var(--gx-b2);background:var(--gx-l1)}
.gx-cv-save{font-size:11.5px;color:var(--gx-t3);white-space:nowrap}
.gx-cv-save.is-error{color:var(--gx-err)}
.gx-cv-spacer{flex:1}
.gx-cv-run{display:flex;align-items:center;gap:7px;height:34px;padding:0 16px;border:0;border-radius:10px;background:linear-gradient(135deg,var(--gx-acc),var(--gx-acc2));color:var(--gx-acc-ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px -10px color-mix(in srgb,var(--gx-acc) 70%,transparent);transition:transform .12s,filter .12s}
.gx-cv-run:hover{transform:translateY(-1px);filter:brightness(1.05)}
.gx-cv-tools{position:absolute;left:50%;bottom:14px;z-index:10;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:5px;border-radius:14px;background:color-mix(in srgb,var(--gx-l1) 92%,transparent);backdrop-filter:blur(12px);box-shadow:0 0 0 1px var(--gx-b2),0 14px 34px -14px rgba(0,0,0,.65)}
.gx-cv-tool{display:flex;align-items:center;justify-content:center;gap:6px;height:32px;min-width:32px;padding:0 9px;border:0;border-radius:9px;background:transparent;color:var(--gx-t2);font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}
.gx-cv-tool:hover:not(:disabled){background:var(--gx-hover);color:var(--gx-t1)}
.gx-cv-tool.is-on{background:var(--gx-l3);color:var(--gx-t1)}
.gx-cv-tool:disabled{opacity:.35;cursor:default}
.gx-cv-sep{width:1px;height:20px;margin:0 4px;background:var(--gx-b2)}
.gx-cv-zoom{position:absolute;left:14px;bottom:14px;z-index:10;display:flex;flex-direction:column;align-items:flex-start;gap:8px}
.gx-cv-zoombar{display:flex;align-items:center;gap:1px;padding:3px;border-radius:12px;background:color-mix(in srgb,var(--gx-l1) 92%,transparent);backdrop-filter:blur(12px);box-shadow:0 0 0 1px var(--gx-b2)}
.gx-cv-zoombar .gx-cv-tool{height:28px;min-width:28px;padding:0 6px}
.gx-cv-pct{min-width:48px!important;font-variant-numeric:tabular-nums}
.gx-cv-mini{display:block;border-radius:12px;background:color-mix(in srgb,var(--gx-l1) 92%,transparent);backdrop-filter:blur(12px);box-shadow:0 0 0 1px var(--gx-b2);cursor:pointer}
.gx-cv-mini-view{fill:color-mix(in srgb,var(--gx-acc) 10%,transparent);stroke:var(--gx-acc);stroke-width:1.2}
.gx-cv-hint{position:absolute;left:50%;top:50%;transform:translate(-50%,-55%);display:flex;flex-direction:column;align-items:center;gap:8px;max-width:420px;text-align:center;pointer-events:none}
.gx-cv-hint h3{margin:6px 0 0;font-size:17px}
.gx-cv-hint p{margin:0;line-height:1.55}
.gx-cv-hint-art{display:grid;place-items:center;width:56px;height:56px;border-radius:17px;background:var(--gx-l1);border:1px solid var(--gx-b1);color:var(--gx-acc);animation:gx-float 3s ease-in-out infinite}
.gx-cv-hint-row{display:flex;gap:6px;margin-top:8px}
.gx-cv-menu{position:absolute;z-index:30;width:274px;max-height:420px;display:flex;flex-direction:column;border-radius:14px;background:var(--gx-l1);box-shadow:0 0 0 1px var(--gx-b2),0 24px 56px -18px rgba(0,0,0,.75);overflow:hidden;animation:gx-fade .12s ease both}
.gx-cv-menu-title{padding:10px 12px 0;font-size:11px;font-weight:650;color:var(--gx-acc)}
.gx-cv-menu-search{margin:8px 8px 4px;padding:8px 10px;border-radius:9px;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t1);font:inherit;font-size:12.5px;outline:0}
.gx-cv-menu-search:focus{border-color:var(--gx-b2)}
.gx-cv-menu-list{overflow-y:auto;padding:2px 6px 8px;scrollbar-width:thin}
.gx-cv-menu-group{padding:8px 8px 4px;font-size:10px;font-weight:650;letter-spacing:.07em;text-transform:uppercase;color:var(--gx-t3)}
.gx-cv-menu-item{display:flex;align-items:center;gap:9px;width:100%;padding:6px 8px;border:0;border-radius:9px;background:transparent;color:var(--gx-t1);font:inherit;text-align:left;cursor:pointer}
.gx-cv-menu-item.is-hi{background:var(--gx-hover)}
.gx-cv-menu-ic{display:grid;place-items:center;width:28px;height:28px;flex:none;border-radius:8px;background:var(--gx-l2)}
.gx-cv-menu-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.gx-cv-menu-txt span:first-child{font-size:12.5px;font-weight:600}
.gx-cv-menu-txt .gx-dim{font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-cv-menu-empty{padding:16px;text-align:center;color:var(--gx-t3);font-size:12px}
.gx-cv-ctx{position:absolute;z-index:30;min-width:180px;padding:5px;border-radius:12px;background:var(--gx-l1);box-shadow:0 0 0 1px var(--gx-b2),0 20px 44px -16px rgba(0,0,0,.75);animation:gx-fade .1s ease both}
.gx-cv-ctx button{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:8px;background:transparent;color:var(--gx-t1);font:inherit;font-size:12.5px;text-align:left;cursor:pointer}
.gx-cv-ctx button:hover{background:var(--gx-hover)}
.gx-cv-ctx button.is-danger:hover{color:var(--gx-err)}
.gx-cv-ctx kbd{margin-left:auto;font:inherit;font-size:10.5px;color:var(--gx-t3)}
.gx-cv-assets{position:absolute;left:12px;top:58px;bottom:66px;z-index:12;width:264px;display:flex;flex-direction:column;border-radius:14px;background:color-mix(in srgb,var(--gx-l1) 96%,transparent);backdrop-filter:blur(12px);box-shadow:0 0 0 1px var(--gx-b2),0 20px 44px -18px rgba(0,0,0,.7);overflow:hidden;animation:gx-fade .12s ease both}
.gx-cv-assets-head{display:flex;align-items:center;justify-content:space-between;padding:10px 10px 6px 14px;font-weight:650}
.gx-cv-assets-head .gx-icon-btn{width:26px;height:26px}
.gx-cv-assets-kinds{display:flex;gap:4px;padding:0 10px;flex-wrap:wrap}
.gx-cv-assets-kinds .gx-filter{padding:4px 9px;font-size:11px}
.gx-cv-assets-tip{margin:8px 14px 6px;font-size:11px;line-height:1.4}
.gx-cv-assets-empty{padding:20px 16px;font-size:12px;line-height:1.5;text-align:center}
.gx-cv-assets-grid{flex:1;overflow-y:auto;display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;padding:4px 10px 12px;align-content:start;scrollbar-width:thin}
.gx-cv-asset{position:relative;aspect-ratio:1/1;padding:0;border-radius:8px;overflow:hidden;border:1px solid var(--gx-b1);background:var(--gx-l2);color:var(--gx-t2);cursor:grab;display:grid;place-items:center}
.gx-cv-asset:hover{border-color:var(--gx-line)}
.gx-cv-asset img,.gx-cv-asset video{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
.gx-cv-asset-k{position:absolute;right:3px;bottom:3px;display:grid;place-items:center;width:16px;height:16px;border-radius:5px;background:rgba(0,0,0,.65);color:#fff}

/* settings panel */
.gx-cv-insp{width:340px;flex:none;display:flex;flex-direction:column;gap:14px;padding:16px 16px 18px;border-left:1px solid var(--gx-b1);background:var(--gx-bg);overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--gx-l3) transparent}
.gx-insp-title{display:flex;align-items:center;gap:8px;font-weight:650;font-size:14px}
.gx-insp-blurb{margin:-6px 0 0;font-size:12px;line-height:1.45}
.gx-insp-row{display:flex;gap:6px;flex-wrap:wrap}
.gx-insp-ins{display:flex;flex-direction:column;gap:5px}
.gx-insp-ins .gx-label{margin-bottom:3px}
.gx-insp-in{display:flex;align-items:center;gap:8px;font-size:12px}
.gx-insp-in i{width:8px;height:8px;border-radius:50%;flex:none}
.gx-insp-in span:nth-child(2){font-weight:550;flex:none}
.gx-insp-in .gx-dim{flex:1;min-width:0;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px}
.gx-insp-in .is-req{color:var(--gx-warn)}
.gx-insp-go .gx-go{padding:12px 16px;font-size:14px}
.gx-insp-results{display:flex;flex-direction:column;gap:4px}
.gx-insp-job{display:flex;align-items:center;gap:6px}
.gx-insp-job-main{flex:1;min-width:0;display:flex;align-items:center;gap:9px;padding:5px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--gx-t1);font:inherit;text-align:left;cursor:pointer}
.gx-insp-job-main:hover:not(:disabled){background:var(--gx-hover)}
.gx-insp-job-main:disabled{cursor:default}
.gx-insp-job.is-on .gx-insp-job-main{border-color:var(--gx-line);background:color-mix(in srgb,var(--gx-acc) 7%,transparent)}
.gx-insp-job.is-error .gx-insp-job-main,.gx-insp-job.is-cancelled .gx-insp-job-main{color:var(--gx-t2)}
.gx-insp-thumb{display:grid;place-items:center;width:38px;height:38px;flex:none;border-radius:8px;overflow:hidden;background:var(--gx-l2);color:var(--gx-t2)}
.gx-insp-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.gx-insp-job.is-error .gx-insp-thumb{color:var(--gx-err)}
.gx-insp-job-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:12px}
.gx-insp-job-txt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-insp-job-txt .gx-dim{font-size:11px}
.gx-insp-job .gx-icon-btn{width:28px;height:28px}
.gx-linkbtn{align-self:flex-start;padding:4px 0;border:0;background:transparent;color:var(--gx-t2);font:inherit;font-size:11.5px;text-decoration:underline;cursor:pointer}
.gx-linkbtn:hover{color:var(--gx-t1)}
.gx-insp-foot{display:flex;gap:6px;margin-top:auto;padding-top:8px}
@keyframes gx-dash{to{stroke-dashoffset:-14}}
@media (max-width:980px){.gx-cv-insp{position:absolute;right:0;top:0;bottom:0;z-index:20;box-shadow:-20px 0 40px -20px rgba(0,0,0,.6)}.gx-view button{padding:5px 9px}}
@media (max-width:980px){.gx-body{flex-direction:column;overflow-y:auto}.gx-compose{width:100%;border-right:0;border-bottom:1px solid var(--gx-b1);overflow:visible}.gx-gallery{min-height:70vh}.gx-grid{overflow:visible}.gx-viewer-box{flex-direction:column}.gx-viewer-side{width:100%;border-left:0;border-top:1px solid var(--gx-b1);max-height:45%}.gx-top{flex-wrap:wrap}.gx-cats{margin:0}}
@media (max-width:560px){.gx-tools{grid-template-columns:1fr}.gx-search{width:100%;margin-left:0}.gx-grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));padding:2px 12px 20px}.gx-compose{padding:14px}.gx-cat{padding:7px 10px}}
@media (hover:none){.gx-card-foot{opacity:1;transform:none;pointer-events:auto}.gx-ref-x{opacity:1}}
@media (prefers-reduced-motion:reduce){.gx-root *{animation:none!important;transition:none!important}}
`;
  document.head.appendChild(gxStyle);
}
