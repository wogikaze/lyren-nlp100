const mobileMenuBtn = document.querySelector("[data-mobile-menu]"),
  sidebar = document.querySelector(".sidebar"),
  overlay = document.querySelector(".overlay"),
  sidebarPanel = document.getElementById("ox-sidebar-panel");

let lastMenuTrigger = null;

const setMenuOpen = (open, trigger = null, restoreFocus = false) => {
  if (!sidebar || !overlay) return;

  sidebar.classList.toggle("open", open);
  overlay.classList.toggle("open", open);
  document.body.classList.toggle("menu-open", open);
  mobileMenuBtn?.setAttribute("aria-expanded", String(open));

  if (open && trigger instanceof HTMLElement) {
    lastMenuTrigger = trigger;
  } else if (!open) {
    const triggerToRestore = lastMenuTrigger;
    lastMenuTrigger = null;
    if (restoreFocus) {
      requestAnimationFrame(() => triggerToRestore?.focus());
    }
  }
};

const toggleMenu = (trigger) => setMenuOpen(!sidebar?.classList.contains("open"), trigger);

if (sidebar && overlay) {
  mobileMenuBtn?.addEventListener("click", () => toggleMenu(mobileMenuBtn));
  overlay.addEventListener("click", () => setMenuOpen(false));
  sidebar
    .querySelectorAll("a")
    .forEach((a) => a.addEventListener("click", () => setMenuOpen(false)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebar.classList.contains("open")) {
      e.preventDefault();
      setMenuOpen(false, null, true);
    }
  });
}

// The tablet drawer opens natively, including before this deferred script loads.
// Only clear transient drawers when crossing layout boundaries; never persist them.
const phoneLayout = matchMedia("(max-width: 768px)"),
  desktopLayout = matchMedia("(min-width: 960px)");
const resetNavigationLayout = () => {
  setMenuOpen(false);
  if (sidebarPanel?.matches(":popover-open")) sidebarPanel.hidePopover();
};
phoneLayout.addEventListener("change", resetNavigationLayout);
desktopLayout.addEventListener("change", resetNavigationLayout);
sidebarPanel?.querySelectorAll("a").forEach((link) =>
  link.addEventListener("click", () => {
    if (sidebarPanel.matches(":popover-open")) sidebarPanel.hidePopover();
  }),
);

// The inline sidebar bootstrap restores the scroll position and collapse
// state before first paint; this deferred script only records changes.
if (sidebar) {
  sidebar.addEventListener("scroll", () => {
    try {
      sessionStorage.setItem("sidebarScroll", sidebar.scrollTop);
    } catch {
      // Ignore storage failures so navigation remains usable.
    }
  });
}

const navStateStoragePrefix = "ox-content:nav:/lyren-nlp100/:";
const setNavState = (key, open) => {
  try {
    localStorage.setItem(navStateStoragePrefix + key, open ? "open" : "closed");
  } catch {
    // Ignore storage failures so navigation remains usable.
  }
};

document.querySelectorAll("details[data-ox-nav-state-key]").forEach((details) => {
  const key = details.getAttribute("data-ox-nav-state-key");
  if (!key) return;

  details.addEventListener("toggle", () => setNavState(key, details.open));
});

const themeToggle = document.querySelector(".theme-toggle"),
  readThemePreference = () => {
    try {
      const stored = localStorage.getItem("theme");
      return stored === "light" || stored === "dark" ? stored : "system";
    } catch {
      return "system";
    }
  },
  // `theme-color` tracks the system scheme through its media query, so a forced
  // theme leaves the browser painting its own window — and the gap it shows
  // between two documents mid-navigation — in the opposite color. Pinning the
  // matching meta and muting the other keeps the two in step.
  syncThemeColor = (theme) => {
    for (const meta of document.querySelectorAll('meta[name="theme-color"][media]')) {
      const base = (meta.dataset.octcMedia ??= meta.media),
        scheme = base.includes("dark") ? "dark" : "light";
      meta.media =
        theme === "light" || theme === "dark" ? (theme === scheme ? "all" : "not all") : base;
    }
  },
  applyThemePreference = (theme) => {
    if (theme === "light" || theme === "dark") {
      document.documentElement.setAttribute("data-theme", theme);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    syncThemeColor(theme);
  },
  setTheme = (theme) => {
    if (theme !== "light" && theme !== "dark") return;
    applyThemePreference(theme);
    try {
      localStorage.setItem("theme", theme);
    } catch {
      // The visual preference still applies when storage is unavailable.
    }
  },
  getTheme = () =>
    document.documentElement.getAttribute("data-theme") ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  syncThemePreference = () => applyThemePreference(readThemePreference());

window.addEventListener("pageshow", syncThemePreference);
window.addEventListener("storage", (event) => {
  if (event.key === "theme") syncThemePreference();
});

// The circular reveal is opt-in and ships as its own section, so the toggle
// falls back to an immediate switch when it is not on the page.
const toggleTheme = (event) => {
  const next = getTheme() === "dark" ? "light" : "dark";
  if (typeof applyThemeTransition === "function") {
    void applyThemeTransition({ event, nextTheme: next, apply: () => setTheme(next) });
  } else {
    setTheme(next);
  }
};

themeToggle?.addEventListener("click", toggleTheme);

const markdownTableScrollLabel = () =>
  (document.documentElement.lang || "").toLowerCase().startsWith("ja")
    ? "横スクロールできる表"
    : "Scrollable table";

let tableScrollResizePending = false;
const enhanceMarkdownTables = () => {
  const label = markdownTableScrollLabel();
  document.querySelectorAll(".content table").forEach((table) => {
    if (!(table instanceof HTMLElement)) return;
    const scrollable = table.scrollWidth > table.clientWidth + 1;
    table.toggleAttribute("data-ox-table-scrollable", scrollable);
    if (scrollable) {
      if (!table.hasAttribute("tabindex")) {
        table.tabIndex = 0;
        table.dataset.oxTableScrollTabindex = "true";
      }
      if (!table.hasAttribute("aria-label") && !table.hasAttribute("aria-labelledby")) {
        table.setAttribute("aria-label", label);
        table.dataset.oxTableScrollLabel = "true";
      }
    } else {
      if (table.dataset.oxTableScrollTabindex === "true") {
        table.removeAttribute("tabindex");
        delete table.dataset.oxTableScrollTabindex;
      }
      if (table.dataset.oxTableScrollLabel === "true") {
        table.removeAttribute("aria-label");
        delete table.dataset.oxTableScrollLabel;
      }
    }
  });
};

enhanceMarkdownTables();
window.addEventListener("resize", () => {
  if (tableScrollResizePending) return;
  tableScrollResizePending = true;
  requestAnimationFrame(() => {
    tableScrollResizePending = false;
    enhanceMarkdownTables();
  });
});

const searchBtn = document.querySelector(".search-button");
let searchApiPromise = null;

const loadSearchApi = async () => {
  if (searchApiPromise) {
    return searchApiPromise;
  }

  searchApiPromise = new Promise((resolve) => {
    if (typeof window.__oxContentInitSearch === "function") {
      resolve(window.__oxContentInitSearch());
      return;
    }

    const script = document.createElement("script");
    script.src = "/lyren-nlp100/assets/ox-content-search-adf5f52ee5.js";
    script.defer = true;
    script.onload = () =>
      resolve(
        typeof window.__oxContentInitSearch === "function" ? window.__oxContentInitSearch() : null,
      );
    script.onerror = () => {
      console.warn("[ox-content] Search chunk failed to load");
      searchApiPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return searchApiPromise;
};

const openSearch = async () => {
  const api = await loadSearchApi();
  api?.openSearch();
};

const isTypingTarget = (target) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLElement && target.isContentEditable);

searchBtn?.addEventListener("click", () => {
  void openSearch();
});

document.addEventListener("keydown", (e) => {
  if (
    (e.key === "/" && !isTypingTarget(e.target)) ||
    ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
  ) {
    e.preventDefault();
    void openSearch();
  }
});

const scrollToHash = () => {
  const hash = location.hash;
  if (!hash) return;

  const target = document.querySelector(hash);
  if (!target) return;

  setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
};

scrollToHash();
window.addEventListener("hashchange", scrollToHash);
document.querySelectorAll('a[href^="#"]').forEach((a) =>
  a.addEventListener("click", (e) => {
    const hash = a.getAttribute("href");
    const target = hash ? document.querySelector(hash) : null;
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      history.pushState(null, null, hash);
    }
  }),
);

const mobileSearchBtn = document.querySelector("[data-mobile-search]"),
  mobileThemeBtn = document.querySelector("[data-mobile-theme]");

mobileSearchBtn?.addEventListener("click", () => {
  void openSearch();
});

mobileThemeBtn?.addEventListener("click", toggleTheme);

document.querySelectorAll(".ox-api-controls").forEach((controls) => {
  const targetSelector = controls.getAttribute("data-ox-api-target");
  if (!targetSelector) return;

  controls.querySelectorAll("[data-ox-api-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const shouldOpen = button.getAttribute("data-ox-api-toggle") === "expand";
      document.querySelectorAll(targetSelector).forEach((entry) => {
        if (entry instanceof HTMLDetailsElement) {
          entry.open = shouldOpen;
        }
      });
    });
  });
});