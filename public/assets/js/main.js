/* ============================================================
   ORP v3.0 — Shared JS
   GPU-optimized: all scroll-driven DOM writes batched into a
   single requestAnimationFrame callback per frame. The scroll
   event only captures the latest scroll position (a cheap
   read); the rAF callback does all writes, running at most
   once per display refresh cycle regardless of scroll speed.

   PATCH LOG (v3.0.1):
     MEDIUM-1— resize listener now carries { passive: true } flag.
     MEDIUM-2— document.documentElement.scrollHeight read moved out
               of _flushScrollWrites() into a ResizeObserver cache
               (_scrollMax). Zero layout reads inside the rAF callback.
     LOW-1   — display:none/block panel toggles replaced with the
               hidden attribute. Avoids full paint+layout recalc on
               toggle; semantically equivalent; aria-expanded still set.
     LOW-2   — IntersectionObserver: added rootMargin:"0px 0px -80px 0px"
               (trigger 80px early, eliminates flash-of-invisible on fast
               scroll); added observer.unobserve() after first reveal to
               free observer bookkeeping for elements that won't re-hide.

  PATCH LOG (v3.3.0 — Simplistic inline logo):
    LOGO-1  — initLogoMark(): keeps the inline 3-triangle SVG in each
              page's HTML as-is. The previous version wiped .logo-mark
              and injected the full #orp-logo-mark sigil from
              icons.svg, which broke the header logo. No fetch, no
              DOM replacement, no icons.svg dependency.
    LOGO-2  — _logoHoverBind(): hover + click class toggles on .logo.
    LOGO-3  — _logoSHSBridge(): SHS state -> shs-* classes on
              .logo-mark[data-shs-live] elements.
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {

  /* ── Cache DOM references once ───────────────────────── */
  const progressEl  = document.querySelector(".scroll-progress");
  const topBtn      = document.getElementById("scroll-top-btn");
  const navElement  = document.getElementById("main-nav");

  /* ── Shared scroll state (read on event, write on rAF) ── */
  let _scrollY        = window.scrollY;
  let _rafPending     = false;
  let _lastNavScrollY = window.scrollY;
  const SCROLL_THRESHOLD = 8;

  /* PATCH MEDIUM-2: cache scrollMax via ResizeObserver */
  let _scrollMax = document.documentElement.scrollHeight - window.innerHeight;
  const _scrollMaxObs = new ResizeObserver(() => {
    _scrollMax = document.documentElement.scrollHeight - window.innerHeight;
  });
  _scrollMaxObs.observe(document.documentElement);

  /* ── Single scroll listener — passive, zero DOM writes ── */
  window.addEventListener("scroll", () => {
    _scrollY = window.scrollY;
    if (!_rafPending) {
      _rafPending = true;
      requestAnimationFrame(_flushScrollWrites);
    }
  }, { passive: true });

  /* ── rAF: all DOM writes happen here, once per frame ─── */
  function _flushScrollWrites() {
    _rafPending = false;

    if (progressEl && _scrollMax > 0) {
      progressEl.style.transform = `scaleX(${_scrollY / _scrollMax})`;
    }

    if (topBtn) {
      topBtn.classList.toggle("visible", _scrollY > 400);
    }

    if (navElement) {
      if (window.innerWidth <= 640) {
        const delta = _scrollY - _lastNavScrollY;
        if (_scrollY <= 0) {
          navElement.classList.remove("nav-hidden");
          _lastNavScrollY = _scrollY;
        } else if (Math.abs(delta) > SCROLL_THRESHOLD) {
          navElement.classList.toggle("nav-hidden", delta > 0);
          _lastNavScrollY = _scrollY;
        }
      } else {
        navElement.classList.remove("nav-hidden");
      }
    }
  }

  /* ── Scroll to top ───────────────────────────────────── */
  if (topBtn) {
    topBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ── Active nav link helper ─────────────────────────────── */
  const currentPage =
    window.location.pathname.split("/").pop() || "index.html";

  function _markActiveLink(link) {
    const href = link.getAttribute("href").split("/").pop();
    if (href === currentPage || (currentPage === "" && href === "index.html")) {
      link.classList.add("active");
    }
  }

  document.querySelectorAll(".nav-links a").forEach(_markActiveLink);

  /* ── Mobile hamburger navigation ─────────────────────── */
  const hamburgerBtn = document.getElementById("hamburger-btn");
  const mobileNav    = document.getElementById("mobile-nav");

  if (hamburgerBtn && mobileNav) {

    const toggleMenu = () => {
      const isActive = mobileNav.classList.toggle("active");
      hamburgerBtn.classList.toggle("active", isActive);
      hamburgerBtn.setAttribute("aria-expanded", isActive ? "true" : "false");
      document.body.style.overflow = isActive ? "hidden" : "";
      navElement?.classList.toggle("menu-open", isActive);
    };

    hamburgerBtn.addEventListener("click", toggleMenu);

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && mobileNav.classList.contains("active")) {
        toggleMenu();
        hamburgerBtn.focus();
      }
    });

    mobileNav.querySelectorAll("a").forEach(link => {
      _markActiveLink(link);
      link.addEventListener("click", () => {
        mobileNav.classList.remove("active");
        navElement?.classList.remove("menu-open");
        hamburgerBtn.classList.remove("active");
        hamburgerBtn.setAttribute("aria-expanded", "false");
        document.body.style.overflow = "";
      });
    });

    let _resizeRaf = false;
    const _onResize = () => {
      if (!_resizeRaf) {
        _resizeRaf = true;
        requestAnimationFrame(() => {
          _resizeRaf = false;
          if (window.innerWidth > 640) {
            mobileNav.classList.remove("active");
            navElement?.classList.remove("menu-open");
            hamburgerBtn.classList.remove("active");
            hamburgerBtn.setAttribute("aria-expanded", "false");
            document.body.style.overflow = "";
          }
        });
      }
    };
    window.addEventListener("resize", _onResize, { passive: true });
  }

  /* ── Author image fallback ───────────────────────────── */
  const authorImg       = document.getElementById("author-img");
  const avatarContainer = document.getElementById("avatar-container");

  if (authorImg && avatarContainer) {
    let retried = false;
    const onLoad = () => avatarContainer.classList.remove("img-error");
    const onError = () => {
      avatarContainer.classList.add("img-error");
      // One retry, for a dropped connection or a temporary server error
      if (retried) return;
      retried = true;
      setTimeout(() => { authorImg.src = "avatars/avatar.webp?retry=1"; }, 1500);
    };
    authorImg.addEventListener("load", onLoad);
    authorImg.addEventListener("error", onError);
    // naturalWidth is also 0 while still downloading, so check `complete` first
    if (authorImg.complete) {
      if (authorImg.naturalWidth === 0) onError();
      else onLoad();
    }
  }

  /* ── Telemetry console toggle ────────────────────────── */
  const consoleToggleBtn = document.getElementById("console-toggle-btn");

  if (consoleToggleBtn) {
    const extendedContainer = document.getElementById("extended-telemetry-container");
    const btnText           = document.getElementById("telemetry-btn-text");

    consoleToggleBtn.addEventListener("click", () => {
      if (!extendedContainer || !btnText) return;

      const isHidden = extendedContainer.hasAttribute("hidden");
      if (isHidden) {
        extendedContainer.removeAttribute("hidden");
      } else {
        extendedContainer.setAttribute("hidden", "");
      }
      consoleToggleBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
      btnText.textContent = isHidden
        ? "[ COLLAPSE SYSTEM ARTIFACTS - ]"
        : "[ EXPAND SYSTEM ARTIFACTS + ]";
      btnText.style.color = isHidden ? "var(--accent-orange)" : "var(--muted)";
    });
  }

  /* ── Variant matrix toggle ───────────────────────────── */
  const variantToggleBtn = document.getElementById("variant-toggle-btn");

  if (variantToggleBtn) {
    const panel   = document.getElementById("variant-matrix-panel");
    const btnSpan = variantToggleBtn.querySelector("span");

    variantToggleBtn.addEventListener("click", () => {
      if (!panel || !btnSpan) return;

      const isHidden = panel.hasAttribute("hidden");
      if (isHidden) {
        panel.removeAttribute("hidden");
      } else {
        panel.setAttribute("hidden", "");
      }
      variantToggleBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
      btnSpan.textContent = isHidden
        ? "[SYSTEM // CLOSE VARIANT MATRIX]"
        : "[SYSTEM // EXECUTE VARIANT MATRIX]";
    });
  }

  /* ── Intersection Observer reveal ───────────────────── */
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05, rootMargin: "0px 0px -80px 0px" });

  document.querySelectorAll(
    "section, header, .pipeline-card, .doc-card, .principle, .quick-access-card, .release-card, .cfg-card, .cfg-danger"
  ).forEach(el => {
    el.classList.add("reveal");
    observer.observe(el);
  });


  /* ════════════════════════════════════════════════════════════
     LOGO-1 / LOGO-2 / LOGO-3
     initLogoMark — inline logo interactivity + SHS (no injection)
     ════════════════════════════════════════════════════════════

     HOW IT WORKS:
       1. The header logo is the simple inline 3-triangle SVG in each
          page's HTML — rendered as-is, never replaced.
       2. Bind hover/click on the parent .logo anchor.
       3. Wire SHS state to logo shs-* classes.

     WHY THIS IS STABLE:
       • No network load and no DOM replacement: the mark works on
         file:// and under strict CSPs by construction.
       • Idempotent: safe to call repeatedly; only classes are set.

  /* ── LOGO-1: Inline logo (no injection) ────────────────── */

  /* The nav logo is the SIMPLE inline 3-triangle SVG already present
     in each page's HTML. It must NOT be replaced by the full
     #orp-logo-mark sigil from icons.svg (wings/orbit/glitch layers)
     — at 34px that renders as a muddy blob and broke the header.
     This function only tags the existing marks for the SHS bridge
     and leaves their children untouched. */
  function _injectLogoUses() {
    document.querySelectorAll(".logo-mark").forEach(container => {
      container.dataset.shsLive = "true"; /* LOGO-3 SHS bridge hook */
    });
  }

  /* Keep the inline simplistic logo exactly as authored in the HTML.
     Only interactivity (hover/click) and the SHS class bridge are
     wired up — no network load, no DOM replacement. Works on
     file:// and under strict CSPs by construction. */
  function initLogoMark() {
    const containers = document.querySelectorAll(".logo-mark");
    if (containers.length === 0) return;
    _injectLogoUses();
    _logoHoverBind();
    _logoSHSBridge();
  }

  /* ── LOGO-2: Hover + click interactivity ────────────────── */
  /* Targets the .logo anchor (parent of .logo-mark).
     Applies class sequences to .logo-mark children for CSS-driven
     animation sequences without any style.* writes in JS.

     Classes applied:
       .logo-mark--active   — hover state (orbit faster, wing shimmer up)
       .logo-mark--pulse    — brief glow pulse on mouseenter
       .logo-mark--clicked  — one-shot activation flash on click
                              (self-removes after CSS animation ends)
  */
  function _logoHoverBind() {
    document.querySelectorAll(".logo").forEach(logoAnchor => {
      const mark = logoAnchor.querySelector(".logo-mark");
      if (!mark) return;

      /* Hover: active state */
      logoAnchor.addEventListener("mouseenter", () => {
        mark.classList.add("logo-mark--active", "logo-mark--pulse");
      });
      logoAnchor.addEventListener("mouseleave", () => {
        mark.classList.remove("logo-mark--active", "logo-mark--pulse");
      });

      /* Focus (keyboard nav): same as hover */
      logoAnchor.addEventListener("focusin", () => {
        mark.classList.add("logo-mark--active");
      });
      logoAnchor.addEventListener("focusout", () => {
        mark.classList.remove("logo-mark--active");
      });

      /* Click: one-shot flash — class removes itself when animationend fires */
      logoAnchor.addEventListener("click", (e) => {
        /* Don't hijack navigation — just add the class */
        mark.classList.add("logo-mark--clicked");

        /* Self-cleaning: remove after the CSS animation completes.
           animationend fires on the SVG child if the animation is on
           a child element; listening on the container is safer. */
        const onEnd = () => {
          mark.classList.remove("logo-mark--clicked");
          mark.removeEventListener("animationend", onEnd);
        };
        mark.addEventListener("animationend", onEnd);

        /* Fallback cleanup: if animationend never fires (e.g. reduced-motion)
           remove the class after a generous timeout */
        setTimeout(() => mark.classList.remove("logo-mark--clicked"), 1200);
      });
    });
  }


  /* ── LOGO-3: SHS state bridge ───────────────────────────────
     Maps SHS state strings to shs-* classes on .logo-mark elements
     that carry data-shs-live="true" (set in LOGO-1 step 4).

     Priority order:
       1. ORP_SYNC 'orp-settings-update' event (cross-tab sync)
       2. MutationObserver on #cc-tab-shs pill (local page)
       3. Fallback: poll once from ORP_SYNC.load('ness_pressure')
  ────────────────────────────────────────────────────────────── */
  function _logoSHSBridge() {
    const SHS_CLASSES = ["shs-green", "shs-yellow", "shs-orange", "shs-red", "shs-black"];

    /* Apply a SHS state string to all live logo marks */
    function _applyLogoSHS(shs) {
      const state = (shs || "GREEN").trim().toUpperCase();
      const cls   = state === "BLACK" || state === "DEAD" ? "shs-black"
                  : state === "RED"                       ? "shs-red"
                  : state === "ORANGE" || state === "AMBER" ? "shs-orange"
                  : state === "YELLOW"                    ? "shs-yellow"
                  :                                         "shs-green";

      document.querySelectorAll('.logo-mark[data-shs-live="true"]').forEach(mark => {
        mark.classList.remove(...SHS_CLASSES);
        mark.classList.add(cls);
      });
    }

    /* 1. ORP_SYNC event bus (fires on every save/remove call) */
    window.addEventListener("orp-settings-update", (e) => {
      if (!e.detail) return;
      if (e.detail.key === "ness_pressure" && e.detail.value) {
        _applyLogoSHS(e.detail.value);
      }
      if (e.detail.key === "shs_override" && e.detail.value) {
        _applyLogoSHS(e.detail.value);
      }
    });

    /* 2. MutationObserver on #cc-tab-shs pill */
    function _watchPill(pill) {
      _applyLogoSHS(pill.textContent.trim());
      new MutationObserver(() => {
        _applyLogoSHS(pill.textContent.trim());
      }).observe(pill, { childList: true, characterData: true, subtree: true });
    }

    const pill = document.getElementById("cc-tab-shs");
    if (pill) {
      _watchPill(pill);
    } else {
      /* Wait for pill to appear (runtime-overlay.js may boot later) */
      const _waitObs = new MutationObserver((_, obs) => {
        const p = document.getElementById("cc-tab-shs");
        if (p) { obs.disconnect(); _watchPill(p); }
      });
      _waitObs.observe(document.body, { childList: true, subtree: true });
    }

    /* 3. Restore persisted SHS state at boot if ORP_SYNC is present */
    if (typeof window.ORP_SYNC !== "undefined") {
      const persisted = ORP_SYNC.load("ness_pressure", ORP_SYNC.default("ness_pressure"));
      if (persisted) _applyLogoSHS(persisted);

      /* Also apply any override */
      const override = ORP_SYNC.load("shs_override", null);
      if (override) _applyLogoSHS(override);
    }
  }


  /* ════════════════════════════════════════════════════════════
     TELEMETRY HUD — index.html live metrics
     ════════════════════════════════════════════════════════════
     Drives the [SHS] / [DRIFT] / [CRA] / [LAS] values in the
     mini-telemetry-card on index.html dynamically from ORP_SYNC.

     Elements targeted by ID:
       #hud-shs-val   — SHS state string + colour class
       #hud-drift-val — drift level label + colour class
       #hud-cra-val   — CRA validity + colour class
       #hud-las-val   — LAS level + colour class

     Colour class vocabulary (maps to .orp-compact-scope rules):
       text-success  — green  (#3fb950)
       text-orange   — orange (#ff8833)
       text-red      — red    (#ff3333)
       (no class)    — default --text colour

     Update triggers:
       1. Boot: reads current ORP_SYNC persisted values.
       2. orp-settings-update event: live sync across tabs/pages.
       3. MutationObserver on #cc-tab-shs: local SHS pill changes.

     Graceful degradation: if ORP_SYNC is absent the values stay
     at their HTML defaults (GREEN / LOW / VALID / L3).
  ──────────────────────────────────────────────────────────── */
  (function initTelemetryHUD() {

    /* ── Element refs (all nullable — only on index.html) ── */
    const elSHS   = document.getElementById("hud-shs-val");
    const elDrift = document.getElementById("hud-drift-val");
    const elCRA   = document.getElementById("hud-cra-val");
    const elLAS   = document.getElementById("hud-las-val");

    /* If none of the HUD elements exist, this isn't index.html — bail */
    if (!elSHS && !elDrift && !elCRA && !elLAS) return;

    /* ── Colour class helpers ─────────────────────────────── */
    const TEXT_CLASSES = ["text-success", "text-orange", "text-red"];

    function _setVal(el, text, cls) {
      if (!el) return;
      el.textContent = text;
      el.classList.remove(...TEXT_CLASSES);
      if (cls) el.classList.add(cls);
    }

    /* ── SHS → display map ────────────────────────────────── */
    /* Maps SHS state string to { label, cls } for the HUD cell */
    function _shsDisplay(shs) {
      const s = (shs || "GREEN").toUpperCase();
      if (s === "GREEN")                   return { label: "GREEN",  cls: "text-success" };
      if (s === "YELLOW")                  return { label: "YELLOW", cls: "text-orange"  };
      if (s === "ORANGE" || s === "AMBER") return { label: "ORANGE", cls: "text-orange"  };
      if (s === "RED")                     return { label: "RED",    cls: "text-red"     };
      if (s === "BLACK" || s === "DEAD")   return { label: "BLACK",  cls: "text-red"     };
      return { label: s, cls: "" };
    }

    /* ── Drift intensity → label map ─────────────────────── */
    /* Maps numeric 0–1 drift value to a display label + colour */
    function _driftDisplay(intensity) {
      const v = parseFloat(intensity) || 0;
      if (v <= 0.15) return { label: "LOW",      cls: "text-success" };
      if (v <= 0.40) return { label: "LOW",      cls: "text-red"     };  // low but warning colour
      if (v <= 0.65) return { label: "MODERATE", cls: "text-orange"  };
      if (v <= 0.85) return { label: "HIGH",     cls: "text-orange"  };
      return              { label: "CRITICAL",   cls: "text-red"     };
    }

    /* ── CRA (Contextual Reasoning Accuracy) display ──────── */
    /* Derived from drift + SHS — no independent ORP_SYNC key exists yet.
       Green SHS / low drift → VALID; degraded states → DEGRADED / FAIL */
    function _craDisplay(shs, intensity) {
      const s = (shs || "GREEN").toUpperCase();
      const v = parseFloat(intensity) || 0;
      if (s === "GREEN"  && v <= 0.25) return { label: "VALID",    cls: "text-success" };
      if (s === "YELLOW" || v <= 0.55) return { label: "VALID",    cls: "text-success" };
      if (s === "ORANGE" || v <= 0.75) return { label: "DEGRADED", cls: "text-orange"  };
      return                            { label: "FAIL",     cls: "text-red"     };
    }

    /* ── LAS (Layer Activation State) display ─────────────── */
    /* Maps ness_entropy cumulative score → LAS tier label.
       ORP_SYNC key: ness_entropy (default 0).
       L1 = stable, L4 = maximum coherence pressure */
    function _lasDisplay(entropy) {
      const e = parseFloat(entropy) || 0;
      if (e <= 10)  return { label: "L1", cls: "text-success" };
      if (e <= 30)  return { label: "L2", cls: "text-success" };
      if (e <= 60)  return { label: "L3", cls: "text-orange"  };
      return               { label: "L4", cls: "text-red"     };
    }

    /* ── Apply a full snapshot of all four values ─────────── */
    function _applyAll(shs, intensity, entropy) {
      const shsD   = _shsDisplay(shs);
      const driftD = _driftDisplay(intensity);
      const craD   = _craDisplay(shs, intensity);
      const lasD   = _lasDisplay(entropy);

      _setVal(elSHS,   shsD.label,   shsD.cls);
      _setVal(elDrift, driftD.label, driftD.cls);
      _setVal(elCRA,   craD.label,   craD.cls);
      _setVal(elLAS,   lasD.label,   lasD.cls);
    }

    /* ── State cache (avoids unnecessary DOM writes) ──────── */
    let _shs      = "GREEN";
    let _drift    = 0;
    let _entropy  = 0;

    function _refresh() { _applyAll(_shs, _drift, _entropy); }

    /* ── 1. Boot from ORP_SYNC persisted values ───────────── */
    if (typeof window.ORP_SYNC !== "undefined") {
      _shs     = ORP_SYNC.load("ness_pressure", ORP_SYNC.default("ness_pressure")) || "GREEN";
      _drift   = ORP_SYNC.load("sigil_drift",   ORP_SYNC.default("sigil_drift"))   || 0;
      _entropy = ORP_SYNC.load("ness_entropy",  ORP_SYNC.default("ness_entropy"))  || 0;
    }
    _refresh();

    /* ── 2. orp-settings-update event (cross-tab / cross-page) */
    window.addEventListener("orp-settings-update", (e) => {
      if (!e.detail) return;
      let changed = false;
      if (e.detail.key === "ness_pressure" && e.detail.value != null) {
        _shs = e.detail.value; changed = true;
      }
      if (e.detail.key === "shs_override"  && e.detail.value != null) {
        _shs = e.detail.value; changed = true;
      }
      if (e.detail.key === "sigil_drift"   && e.detail.value != null) {
        _drift = parseFloat(e.detail.value) || 0; changed = true;
      }
      if (e.detail.key === "ness_entropy"  && e.detail.value != null) {
        _entropy = parseFloat(e.detail.value) || 0; changed = true;
      }
      if (changed) _refresh();
    });

    /* ── 3. MutationObserver on #cc-tab-shs pill ──────────── */
    function _watchSHSPill(pill) {
      function _onPillChange() {
        const raw = pill.textContent.trim().toUpperCase();
        const normalized = raw === "AMBER" ? "YELLOW" : raw;
        if (normalized && normalized !== _shs) {
          _shs = normalized;
          _refresh();
        }
      }
      _onPillChange(); /* apply immediately */
      new MutationObserver(_onPillChange).observe(pill, {
        childList: true, characterData: true, subtree: true,
      });
    }

    const pill = document.getElementById("cc-tab-shs");
    if (pill) {
      _watchSHSPill(pill);
    } else {
      /* runtime-overlay.js may inject the pill after DOMContentLoaded */
      const _waitObs = new MutationObserver((_, obs) => {
        const p = document.getElementById("cc-tab-shs");
        if (p) { obs.disconnect(); _watchSHSPill(p); }
      });
      _waitObs.observe(document.body, { childList: true, subtree: true });
    }

  }()); /* end initTelemetryHUD IIFE */


  /* ── Boot: wire logo interactivity ───────────────────────── */
  /* Synchronous now: the logo is inline in the HTML, so there is
     nothing to fetch. Runs inside the DOMContentLoaded handler. */
  initLogoMark();

  /* ── Global env_ settings hydration (all pages) ────────────
     settings.html applies env_ values locally via inline JS, but
     every other page never read them — so glyph opacity, grid
     intensity, ember count, glow scale, and the three mode classes
     were silently ignored on all non-settings pages.
     This block runs on every page via main.js, which is the one
     script included everywhere. It:
       1. Reads current values from ORP_SYNC on boot.
       2. Applies them to the DOM immediately.
       3. Subscribes to orp-settings-update for live cross-tab sync.
     ────────────────────────────────────────────────────────── */
  (function _initEnvSettings() {
    if (!window.ORP_SYNC) return;

    function _applyEnv(key, value) {
      var html = document.documentElement;
      switch (key) {
        case 'env_glyph_opacity': {
          var gl = document.querySelector('.glyph-layer');
          if (gl) gl.style.opacity = value != null ? value : '';
          break;
        }
        case 'env_grid_opacity': {
          var gr = document.querySelector('.grid-bg');
          if (gr) gr.style.opacity = value != null ? Math.min(1, parseFloat(value)) : '';
          break;
        }
        case 'env_ember_count': {
          var count = value != null ? parseInt(value, 10) : 5;
          for (var i = 1; i <= 5; i++) {
            var em = document.querySelector('.ember-' + i);
            if (em) em.style.display = i <= count ? '' : 'none';
          }
          break;
        }
        case 'env_glow_scale': {
          /* Apply glow multiplier to all sigil --glow-core/--glow-outer vars.
             Called once on boot (drift may be 0) and again whenever drift updates. */
          var scale = value != null ? parseFloat(value) : 1;
          document.querySelectorAll('.entropia-sigil').forEach(function (el) {
            var di = parseFloat(el.style.getPropertyValue('--drift-intensity') || '0');
            el.style.setProperty('--glow-core',  ((4  + di * 18) * scale).toFixed(1) + 'px');
            el.style.setProperty('--glow-outer', ((8  + di * 32) * scale).toFixed(1) + 'px');
          });
          /* Store scale so the sigil drift listener below can reapply it */
          window._orpGlowScale = scale;
          break;
        }
        case 'env_perf_mode':
          html.classList.toggle('orp-perf-mode',      !!value);
          break;
        case 'env_potato_mode':
          html.classList.toggle('orp-potato-mode',    !!value);
          break;
        case 'ui_reduced_motion':
          html.classList.toggle('orp-reduced-motion', !!value);
          break;
      }
    }

    /* Boot hydration — apply all current values immediately */
    var _envKeys = [
      'env_glyph_opacity', 'env_grid_opacity', 'env_ember_count',
      'env_glow_scale', 'env_perf_mode', 'env_potato_mode', 'ui_reduced_motion',
    ];
    _envKeys.forEach(function (k) {
      _applyEnv(k, ORP_SYNC.load(k, ORP_SYNC.default(k)));
    });

    /* Cross-tab / cross-page live sync */
    window.addEventListener('orp-settings-update', function (e) {
      if (!e.detail) return;
      _applyEnv(e.detail.key, e.detail.value);
    });

    /* Re-apply glow scale whenever drift updates so the multiplier
       stays correct as --glow-core recalculates. Sigil drift events
       fire frequently; guard with a rAF to batch re-applies. */
    var _glowRaf = null;
    window.addEventListener('orp-settings-update', function (e) {
      if (!e.detail || e.detail.key !== 'sigil_drift') return;
      if (_glowRaf) return;
      _glowRaf = requestAnimationFrame(function () {
        _glowRaf = null;
        var scale = window._orpGlowScale || 1;
        _applyEnv('env_glow_scale', scale);
      });
    });

  }()); /* end _initEnvSettings */

});

/* ── Screenshot viewer ─────────────────────────────── */
(() => {
  const links = document.querySelectorAll(".app-shot a");
  if (!links.length || typeof HTMLDialogElement !== "function") return; // links still open the image

  const dialog = document.createElement("dialog");
  dialog.className = "shot-viewer";
  dialog.innerHTML = '<button type="button">Close</button><img alt="">';
  document.body.appendChild(dialog);
  const view = dialog.querySelector("img");

  links.forEach(link => link.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // keep "open in new tab"
    e.preventDefault();
    const thumb = link.querySelector("img");
    view.src = link.href;
    view.alt = thumb.alt;
    dialog.setAttribute("aria-label", thumb.alt);
    dialog.showModal();
    document.body.style.overflow = "hidden";
  }));

  // Close button, click on the image or backdrop; Esc is built into <dialog>
  dialog.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { document.body.style.overflow = ""; });
})();
