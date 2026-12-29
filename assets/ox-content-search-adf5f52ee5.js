const getOxContentSearchElements = () => {
  const searchOverlay = document.querySelector(".search-modal-overlay"),
    searchInput = document.querySelector(".search-input"),
    searchResults = document.querySelector(".search-results"),
    searchClose = document.querySelector(".search-close");

  if (!searchOverlay || !searchInput || !searchResults) {
    return null;
  }

  return {
    searchOverlay,
    searchInput,
    searchResults,
    searchClose,
    localeSelect: searchOverlay.querySelector("[data-search-filter=locale]"),
    versionSelect: searchOverlay.querySelector("[data-search-filter=version]"),
  };
};

const createOxContentSearchState = () => ({
  searchIndex: null,
  indexes: new Map(),
  filter: null,
  selectedIdx: 0,
  results: [],
  searchTimeout: null,
  request: 0,
});

const defaultOxContentSearchIndexUrl = () =>
  document.documentElement.getAttribute("data-ox-search-index") || "/lyren-nlp100/search-index.json";

const readOxContentSearchFilter = (elements) => {
  const localeSelect = elements.localeSelect;
  const versionSelect = elements.versionSelect;
  const selectedVersion =
    versionSelect instanceof HTMLSelectElement ? versionSelect.selectedOptions[0] : null;
  const localeCodes = new Set();
  if (localeSelect instanceof HTMLSelectElement) {
    for (const option of localeSelect.options) {
      if (option.value) localeCodes.add(option.value.toLowerCase());
    }
  }
  return {
    locale: localeSelect instanceof HTMLSelectElement ? localeSelect.value.toLowerCase() : "",
    defaultLocale: (localeSelect?.getAttribute("data-default-locale") || "en").toLowerCase(),
    localeCodes,
    versionPrefix: (selectedVersion?.getAttribute("data-prefix") || "")
      .replace(/^\/+|\/+$/g, "")
      .toLowerCase(),
    indexUrl: selectedVersion?.getAttribute("data-index") || defaultOxContentSearchIndexUrl(),
  };
};

const loadOxContentSearchIndex = async (state, indexUrl) => {
  let pending = state.indexes.get(indexUrl);
  if (!pending) {
    pending = fetch(indexUrl).then((response) => {
      if (response.ok === false) throw new Error("Search index unavailable");
      return response.json();
    });
    state.indexes.set(indexUrl, pending);
  }
  try {
    return await pending;
  } catch (error) {
    if (state.indexes.get(indexUrl) === pending) state.indexes.delete(indexUrl);
    console.warn("Search index load failed:", error);
    return null;
  }
};

const firstOxContentPathSegment = (path) => {
  let start = 0;
  while (path.charCodeAt(start) === 47) start++;
  if (start >= path.length) return "";
  const slash = path.indexOf("/", start);
  return (slash === -1 ? path.slice(start) : path.slice(start, slash)).toLowerCase();
};

const oxContentDocLocale = (doc, filter) => {
  if (doc.__oxLocalePref === filter.versionPrefix) return doc.__oxLocale;

  let path = (doc.url || doc.id || "").replace(/^\/+/, "").toLowerCase();
  const prefix = filter.versionPrefix;
  if (prefix && (path === prefix || path.startsWith(prefix + "/"))) {
    path = path.slice(prefix.length + (path === prefix ? 0 : 1));
  }
  const first = firstOxContentPathSegment(path);
  const locale = first && filter.localeCodes.has(first) ? first : filter.defaultLocale;
  doc.__oxLocalePref = filter.versionPrefix;
  doc.__oxLocale = locale;
  return locale;
};

const matchesOxContentLocale = (doc, filter) =>
  !filter.locale || oxContentDocLocale(doc, filter) === filter.locale;

const parseOxContentScopedQuery = (query) => {
  const scopes = [];
  const terms = [];
  for (const part of query.trim().split(/\s+/).filter(Boolean)) {
    if (part.startsWith("@") && part.length > 1) {
      scopes.push(part.slice(1).toLowerCase());
    } else {
      terms.push(part);
    }
  }
  return { text: terms.join(" ").trim(), scopes: [...new Set(scopes)] };
};

const getOxContentScopesForDoc = (doc) => {
  const source = (doc.id || doc.url || "").replace(/^\/+/, "").toLowerCase();
  const segments = source.split("/").filter(Boolean);
  if (segments.length <= 1) return [];

  const scopes = [];
  let current = "";
  for (const segment of segments.slice(0, -1)) {
    current = current ? current + "/" + segment : segment;
    scopes.push(current);
  }
  return scopes;
};

const matchesOxContentScopes = (doc, scopes) => {
  if (!scopes.length) return true;
  // A doc's scopes derive only from its immutable id/url, but this predicate
  // runs once per posting per term. The same doc is therefore revisited many
  // times during a single query and across subsequent keystrokes. Cache the
  // Set on the document object so scope membership becomes one property read
  // plus `Set.has` for the rest of the index lifetime.
  const docScopes = doc.__oxScopes || (doc.__oxScopes = new Set(getOxContentScopesForDoc(doc)));
  return scopes.some((scope) => docScopes.has(scope));
};

const matchesOxContentDoc = (doc, scopes, filter) =>
  matchesOxContentLocale(doc, filter) && matchesOxContentScopes(doc, scopes);

const tokenizeOxContentSearchText = (text) => {
  const tokens = [];
  let current = "";

  for (const ch of text) {
    if (/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u309F\u30A0-\u30FF\uAC00-\uD7AF]/.test(ch)) {
      if (current) {
        tokens.push(current.toLowerCase());
        current = "";
      }
      tokens.push(ch);
    } else if (/[\p{L}\p{N}_]/u.test(ch)) {
      current += ch;
    } else if (current) {
      tokens.push(current.toLowerCase());
      current = "";
    }
  }

  if (current) tokens.push(current.toLowerCase());
  return tokens;
};

// Index titles, bodies, and scopes are plain text taken from the Markdown
// source, so they are encoded before being joined into result markup.
const OX_CONTENT_SEARCH_HTML_ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeOxContentSearchHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => OX_CONTENT_SEARCH_HTML_ENTITIES[ch]);

const renderOxContentSearchResults = (elements, state) => {
  if (!state.results.length) {
    elements.searchResults.innerHTML = '<div class="search-empty">No results</div>';
    return;
  }

  elements.searchResults.innerHTML = state.results
    .map(
      (result, index) =>
        '<a href="' +
        escapeOxContentSearchHtml(result.url) +
        '" class="search-result' +
        (index === state.selectedIdx ? " selected" : "") +
        '"><div class="search-result-title">' +
        escapeOxContentSearchHtml(result.title) +
        (result.scopes?.length
          ? '<span class="search-result-scope">@' +
            escapeOxContentSearchHtml(result.scopes[0]) +
            "</span>"
          : "") +
        "</div>" +
        (result.snippet
          ? '<div class="search-result-snippet">' +
            escapeOxContentSearchHtml(result.snippet) +
            "</div>"
          : "") +
        "</a>",
    )
    .join("");
};

const scoreOxContentSearchTerms = (searchIndex, parsedQuery, tokens, filter) => {
  const k1 = 1.2,
    b = 0.75,
    scores = new Map();

  if (!tokens.length) {
    searchIndex.documents.forEach((doc, idx) => {
      if (matchesOxContentDoc(doc, parsedQuery.scopes, filter)) {
        scores.set(idx, { score: 0, matches: new Set() });
      }
    });
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i],
      isLast = i === tokens.length - 1;
    let terms;
    if (isLast && token.length >= 2) {
      if (!searchIndex.__oxBuckets) {
        const buckets = new Map();
        for (const term of Object.keys(searchIndex.index)) {
          const key = term.slice(0, 2);
          let list = buckets.get(key);
          if (!list) buckets.set(key, (list = []));
          list.push(term);
        }
        searchIndex.__oxBuckets = buckets;
      }
      terms = (searchIndex.__oxBuckets.get(token.slice(0, 2)) || []).filter((term) =>
        term.startsWith(token),
      );
    } else terms = Object.hasOwn(searchIndex.index, token) ? [token] : [];
    addOxContentTermScores(searchIndex, scores, parsedQuery.scopes, terms, k1, b, filter);
  }

  return scores;
};

const addOxContentTermScores = (searchIndex, scores, scopes, terms, k1, b, filter) => {
  for (const term of terms) {
    const postings = searchIndex.index[term] || [],
      df = searchIndex.packed === 1 ? postings.length / 2 : searchIndex.df[term] || 1,
      idf = Math.log((searchIndex.doc_count - df + 0.5) / (df + 0.5) + 1);

    const packed = searchIndex.packed === 1;
    let docIdx = 0;
    for (let i = 0; i < postings.length; i++) {
      const item = postings[i];
      docIdx = packed ? docIdx + item : item.doc_idx;
      const code = packed ? postings[++i] : 0;
      const tf = packed ? Math.floor(code / 4) + 1 : item.tf;
      const field = packed ? ["Body", "Title", "Heading", "Code"][code % 4] : item.field;
      const doc = searchIndex.documents[docIdx];
      if (!doc || !matchesOxContentDoc(doc, scopes, filter)) continue;

      const boost = field === "Title" ? 10 : field === "Heading" ? 5 : 1,
        score =
          idf *
          ((tf * (k1 + 1)) /
            (tf + k1 * (1 - b + (b * doc.body.length) / (searchIndex.avg_dl || 1)))) *
          boost;

      // One Map lookup in the steady state instead of `has` followed by `get`.
      // This runs once per posting per term on every keystroke, so removing
      // the duplicate lookup matters more than the few cold inserts.
      let entry = scores.get(docIdx);
      if (entry === undefined) {
        entry = { score: 0, matches: new Set() };
        scores.set(docIdx, entry);
      }
      entry.score += score;
      entry.matches.add(term);
    }
  }
};

const createOxContentSnippet = (doc, matches) => {
  if (!doc.body) return "";

  const bodyLower = doc.body.toLowerCase();
  let firstPos = -1;
  for (const match of matches) {
    const pos = bodyLower.indexOf(match);
    if (pos !== -1 && (firstPos === -1 || pos < firstPos)) {
      firstPos = pos;
    }
  }

  const start = firstPos === -1 ? 0 : Math.max(0, firstPos - 50),
    end = Math.min(doc.body.length, start + 150);
  let snippet = doc.body.slice(start, end);
  if (start > 0) snippet = "..." + snippet;
  if (end < doc.body.length) snippet += "...";
  return snippet;
};

const buildOxContentSearchResults = (searchIndex, parsedQuery, filter) => {
  const tokens = tokenizeOxContentSearchText(parsedQuery.text);
  const scores = scoreOxContentSearchTerms(searchIndex, parsedQuery, tokens, filter);

  const runs = parsedQuery.text.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]{2,}/gu);
  if (runs) {
    for (const [id, candidate] of scores) {
      const doc = searchIndex.documents[id];
      for (const run of runs) {
        if (doc.title.includes(run)) candidate.score += 30;
        else if (doc.headings?.some((h) => h.includes(run))) candidate.score += 15;
        else if (doc.body.includes(run)) candidate.score += 3;
      }
    }
  }

  // Bound work before lowercasing bodies, computing scopes and building snippets.
  return Array.from(scores.entries())
    .sort(
      ([a, x], [b, y]) =>
        y.score - x.score ||
        searchIndex.documents[a].title.localeCompare(searchIndex.documents[b].title),
    )
    .slice(0, 10)
    .map(([idx, data]) => {
      const doc = searchIndex.documents[idx];
      return {
        ...doc,
        score: data.score,
        scopes: getOxContentScopesForDoc(doc),
        snippet: createOxContentSnippet(doc, data.matches),
      };
    });
};

const runOxContentSearch = async (query, elements, state) => {
  const parsedQuery = parseOxContentScopedQuery(query);
  if (!parsedQuery.text && parsedQuery.scopes.length === 0) {
    elements.searchResults.innerHTML = "";
    state.results = [];
    return;
  }
  const filter = state.filter || (state.filter = readOxContentSearchFilter(elements));
  const request = (state.request = (state.request || 0) + 1);
  const index = await loadOxContentSearchIndex(state, filter.indexUrl);
  if (request !== state.request) return;
  state.searchIndex = index;
  if (!state.searchIndex) {
    state.results = [];
    elements.searchResults.innerHTML = '<div class="search-empty">Index unavailable</div>';
    return;
  }

  elements.searchResults.scrollTop = 0;
  state.results = buildOxContentSearchResults(state.searchIndex, parsedQuery, filter);
  state.selectedIdx = 0;
  renderOxContentSearchResults(elements, state);
};

const registerOxContentSearchEvents = (elements, state, closeSearch) => {
  elements.searchClose?.addEventListener("click", closeSearch);
  elements.searchOverlay.addEventListener("click", (e) => {
    if (e.target === elements.searchOverlay) closeSearch();
  });
  elements.searchResults.addEventListener("click", (e) => {
    if (e.target instanceof Element && e.target.closest("a.search-result")) closeSearch();
  });
  elements.searchInput.addEventListener("input", () => {
    if (state.searchTimeout) clearTimeout(state.searchTimeout);
    state.request++;
    const value = elements.searchInput.value;
    if (!value.trim() || state.searchIndex) {
      void runOxContentSearch(value, elements, state);
    } else {
      state.searchTimeout = setTimeout(() => runOxContentSearch(value, elements, state), 60);
    }
  });
  elements.searchInput.addEventListener("keydown", (e) => {
    handleOxContentSearchKeydown(e, elements, state, closeSearch);
  });
  elements.searchOverlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSearch();
  });
  elements.searchOverlay.addEventListener("change", (e) => {
    if (!(e.target instanceof HTMLSelectElement) || !e.target.closest(".search-filters")) {
      return;
    }
    if (state.searchTimeout) clearTimeout(state.searchTimeout);
    state.filter = readOxContentSearchFilter(elements);
    void runOxContentSearch(elements.searchInput.value, elements, state);
  });
};

const handleOxContentSearchKeydown = (e, elements, state, closeSearch) => {
  if (e.isComposing || e.keyCode === 229) return;

  if (e.key === "Escape") closeSearch();
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const next = state.selectedIdx + (e.key === "ArrowDown" ? 1 : -1);
    if (next < 0 || next >= state.results.length) return;
    const list = elements.searchResults;
    const item = list.children[next];
    if (!item) return;
    list.children[state.selectedIdx]?.classList.remove("selected");
    state.selectedIdx = next;
    item.classList.add("selected");
    // Keep input focus and scroll only the result pane, even in an embedded page.
    const row = item.getBoundingClientRect();
    const top = list.getBoundingClientRect().top + list.clientTop;
    if (row.top < top || row.height > list.clientHeight) list.scrollTop += row.top - top;
    else if (row.bottom > top + list.clientHeight)
      list.scrollTop += row.bottom - top - list.clientHeight;
  } else if (e.key === "Enter" && state.results[state.selectedIdx]) {
    e.preventDefault();
    location.href = state.results[state.selectedIdx].url;
  }
};

const createOxContentSearchApi = (elements) => {
  const state = createOxContentSearchState();
  state.filter = readOxContentSearchFilter(elements);
  const openSearch = () => {
    elements.searchOverlay.classList.add("open");
    document.body.classList.add("search-open");
    elements.searchInput.focus();
  };
  const closeSearch = () => {
    state.request++;
    clearTimeout(state.searchTimeout);
    elements.searchOverlay.classList.remove("open");
    document.body.classList.remove("search-open");
    elements.searchInput.value = "";
    elements.searchResults.innerHTML = "";
    state.selectedIdx = 0;
    state.results = [];
  };

  registerOxContentSearchEvents(elements, state, closeSearch);
  return { openSearch, closeSearch };
};

window.__oxContentInitSearch = (() => {
  let api = null;

  return () => {
    if (api) {
      return api;
    }

    const elements = getOxContentSearchElements();
    if (!elements) {
      return null;
    }

    api = createOxContentSearchApi(elements);
    return api;
  };
})();