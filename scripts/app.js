/* ==========================================================================
   BOOK WEBSITE APP
   File: scripts/app.js
   ========================================================================== */
(function () {
  "use strict";

  // ----------------------------
  // Utilities
  // ----------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $all = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function normalizePath(href) {
    try {
      const u = new URL(href, document.baseURI);
      let p = u.pathname;
      if (p.startsWith("/")) p = p.slice(1);
      p = p.replace(/\/{2,}/g, "/").replace(/(^\.\/)/, "");
      if (p.endsWith("/")) p += "index.html";
      return p;
    } catch {
      return href.replace(/^\.\//, "").replace(/^\//, "");
    }
  }
  function sameDoc(a, b) {
    const na = normalizePath(a), nb = normalizePath(b);
    const aRoot = na.endsWith("/index.html") ? na : na + (na.endsWith("/") ? "index.html" : "");
    const bRoot = nb.endsWith("/index.html") ? nb : nb + (nb.endsWith("/") ? "index.html" : "");
    return na === nb || aRoot === bRoot;
  }

  const dropdownControllers = [];

  function collectChapterLinks(root) {
    if (!root) return [];
    const base = root === document
      ? document.baseURI
      : (root.querySelector("base[href]")?.href || document.baseURI);
    const map = new Map();
    const candidates = Array.from(root.querySelectorAll('a[href*="chapters/ch"]'));
    candidates.forEach(a => {
      const href = a.getAttribute("href");
      if (!href || !/chapters\/ch\d+\.html$/i.test(href)) return;
      const absolute = new URL(href, base).href;
      const normalized = normalizePath(absolute);
      if (map.has(normalized)) return;
      const label = (a.textContent || "").trim() || href.replace(/.*(ch\d+)\.html/i, "$1");
      map.set(normalized, { href: absolute, label });
    });
    return Array.from(map.values());
  }

  async function resolveChapterLinks() {
    const local = collectChapterLinks(document);
    if (local.length) return local;
    try {
      const res = await fetch(new URL("index.html", document.baseURI), { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const doc = new DOMParser().parseFromString(text, "text/html");
      const extracted = collectChapterLinks(doc);
      if (extracted.length) return extracted;
    } catch (err) {
      console.warn("[BookBuilder] Unable to load chapter list:", err);
    }
    return [];
  }

  function closeAllDropdowns() {
    dropdownControllers.forEach(ctrl => ctrl.setOpen(false));
  }

  async function buildChapterDropdown() {
    const menu = $(".app-nav .menu");
    if (!menu || menu.querySelector(".nav-dropdown")) return;

    const placeholder = menu.querySelector('a[href*="chapters/ch01"]');
    if (!placeholder) return;

    const chapters = await resolveChapterLinks();
    if (!chapters.length) return;

    const dropdown = document.createElement("div");
    dropdown.className = "nav-dropdown";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "nav-dropdown__toggle";
    toggle.setAttribute("aria-haspopup", "true");
    toggle.setAttribute("aria-expanded", "false");
    const toggleLabel = (placeholder.textContent || "Chapters").trim() || "Chapters";
    toggle.innerHTML = `${toggleLabel} <span class="nav-caret" aria-hidden="true"></span>`;

    const list = document.createElement("ul");
    list.className = "nav-dropdown__menu";
    list.setAttribute("role", "menu");

    chapters.forEach(({ href, label }) => {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      link.setAttribute("role", "menuitem");
      link.dataset.navPath = normalizePath(href);
      li.appendChild(link);
      list.appendChild(li);
    });

    dropdown.append(toggle, list);
    placeholder.replaceWith(dropdown);

    function setOpen(open) {
      dropdown.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    }

    toggle.addEventListener("click", (e) => {
      e.preventDefault();
      setOpen(!dropdown.classList.contains("is-open"));
    });

    toggle.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!dropdown.classList.contains("is-open")) setOpen(true);
        const firstLink = list.querySelector("a");
        if (firstLink) firstLink.focus();
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    });

    list.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.focus();
      }
    });

    list.addEventListener("click", () => setOpen(false));

    document.addEventListener("click", (e) => {
      if (!dropdown.contains(e.target) && dropdown.classList.contains("is-open")) {
        setOpen(false);
      }
    });

    document.addEventListener("focusin", (e) => {
      if (!dropdown.contains(e.target) && dropdown.classList.contains("is-open")) {
        setOpen(false);
      }
    });

    dropdownControllers.push({ dropdown, toggle, setOpen });
  }

  // ----------------------------
  // Active nav highlighting
  // ----------------------------
  function setActiveNav() {
    const nav = $(".app-nav");
    if (!nav) return;
    const links = $all("a[href]", nav);
    if (!links.length) return;

    const here = location.href;
    links.forEach(a => a.removeAttribute("aria-current"));
    dropdownControllers.forEach(({ dropdown, toggle }) => {
      dropdown.classList.remove("is-active");
      toggle.removeAttribute("aria-current");
    });

    let active = links.find(a => sameDoc(a.href, here));
    if (!active) active = links.find(a => /index\.html$/i.test(normalizePath(a.href)));
    if (active) active.setAttribute("aria-current", "page");

    if (active) {
      const dropdown = active.closest(".nav-dropdown");
      if (dropdown) {
        dropdown.classList.add("is-active");
        const toggle = dropdown.querySelector(".nav-dropdown__toggle");
        if (toggle) toggle.setAttribute("aria-current", "page");
      }
    }
  }

  // ----------------------------
  // Mobile menu toggle
  // ----------------------------
  function setupMobileMenu() {
    const toggle = $(".js-nav-toggle");
    const menu = $(".app-nav .menu");
    if (!toggle || !menu) return;

    function setOpen(open) {
      menu.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (!open) closeAllDropdowns();
    }
    toggle.addEventListener("click", () => {
      const open = !menu.classList.contains("is-open");
      setOpen(open);
    });
    menu.addEventListener("click", (e) => {
      if (e.target.closest("a")) setOpen(false);
    });
  }

  // ----------------------------
  // <details> helpers for Mastery
  // ----------------------------
  function setupDetailsControls() {
    const blocks = $all(".mastery");
    blocks.forEach(block => {
      const details = $all("details", block);
      if (details.length < 2) return;

      const ctrl = document.createElement("div");
      Object.assign(ctrl.style, {display:"flex",gap:"8px",margin:"8px 0 12px"});

      const mkBtn = (label, fn) => {
        const b = document.createElement("button");
        b.className = "btn"; b.type = "button"; b.textContent = label;
        b.addEventListener("click", fn); return b;
      };
      ctrl.append(
        mkBtn("Expand all answers", () => details.forEach(d => d.open = true)),
        mkBtn("Collapse all", () => details.forEach(d => d.open = false))
      );
      block.prepend(ctrl);
    });
  }

  // ----------------------------
  // Smooth in-page anchors
  // ----------------------------
  function setupSmoothAnchors() {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href").slice(1);
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      history.pushState(null, "", `#${id}`);
      target.focus({ preventScroll: true });
    });
  }

  // ----------------------------
  // Keyboard focus ring helper
  // ----------------------------
  function setupFocusRings() {
    function onFirstTab(e) {
      if (e.key === "Tab") {
        document.documentElement.classList.add("user-is-tabbing");
        window.removeEventListener("keydown", onFirstTab);
      }
    }
    window.addEventListener("keydown", onFirstTab);
  }

  // ----------------------------
  // External link hardening
  // ----------------------------
  function hardenExternalLinks() {
    $all('a[target="_blank"]').forEach(a => {
      const rel = (a.getAttribute('rel') || '').trim();
      if (!/\bnoopener\b/i.test(rel)) {
        a.setAttribute('rel', (rel ? rel + ' ' : '') + 'noopener');
      }
    });
  }

  // ----------------------------
  // TOC active section highlighting
  // ----------------------------
  function setupTocActive() {
    const toc = $(".toc-list");
    if (!toc) return;
    const tocLinks = $all("a[href^='#'], a[href*='#']", toc);
    if (!tocLinks.length) return;

    // Map section id -> link
    const map = new Map();
    tocLinks.forEach(a => {
      const href = a.getAttribute("href");
      const id = href.includes("#") ? href.split("#").pop() : href.slice(1);
      if (id) map.set(id, a);
    });

    const sections = $all("main h2[id], main h3[id]");
    if (!sections.length) return;

    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const id = entry.target.id;
        const link = map.get(id);
        if (!link) return;
        if (entry.isIntersecting) {
          // Remove existing
          tocLinks.forEach(l => l.classList.remove("is-active"));
          link.classList.add("is-active");
        }
      });
    }, { rootMargin: "-40% 0px -55% 0px", threshold: [0, 1] });

    sections.forEach(s => io.observe(s));
  }

  // ----------------------------
  // Init
  // ----------------------------
  document.addEventListener("DOMContentLoaded", () => {
    Promise.resolve(buildChapterDropdown())
      .catch(() => {})
      .finally(() => setActiveNav());
    setupMobileMenu();
    setupDetailsControls();
    setupSmoothAnchors();
    setupFocusRings();
    hardenExternalLinks();
    setupTocActive();
  });

  // Optional API
  window.BookBuilder = { refreshActiveNav: setActiveNav };
})();
