// Roam Plugin Suite 0.1.0 | metrics | ca4cf7d8870a91d786026c009efaa778cc8586d3

// packages/core/src/roam.ts
var value = (x, name) => x[name] ?? x[`:${name}`] ?? x[name.split("/").at(-1)];
function normalizeBlock(raw) {
  const page = value(raw, "block/page");
  const parents = value(raw, "block/parents");
  const directParents = value(raw, "block/_children");
  return {
    uid: String(value(raw, "block/uid") ?? ""),
    text: String(value(raw, "block/string") ?? ""),
    pageUid: page ? value(page, "block/uid") : void 0,
    pageTitle: page ? value(page, "node/title") : void 0,
    created: value(raw, "create/time"),
    edited: value(raw, "edit/time"),
    order: value(raw, "block/order"),
    parents: Array.isArray(parents) ? parents.map((p) => value(p, "block/uid")) : [],
    parentUid: Array.isArray(directParents) && directParents[0] ? value(directParents[0], "block/uid") : void 0,
    children: Array.isArray(value(raw, "block/children")) ? value(raw, "block/children").map(normalizeBlock).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : void 0
  };
}
function normalizePage(raw) {
  return {
    uid: value(raw, "block/uid"),
    title: value(raw, "node/title"),
    created: value(raw, "create/time"),
    edited: value(raw, "edit/time")
  };
}
var blockPattern = "[:block/uid :block/string :block/order :create/time :edit/time {:block/page [:block/uid :node/title]} {:block/parents [:block/uid]} {:block/_children [:block/uid]} {:block/children ...}]";
var flatPattern = "[:block/uid :block/string :block/order :create/time :edit/time {:block/page [:block/uid :node/title]} {:block/parents [:block/uid]} {:block/_children [:block/uid]} {:block/children [:block/uid :block/string :block/order]}]";
var pagePattern = "[:block/uid :node/title :create/time :edit/time]";
function currentGraph() {
  const match = globalThis.location?.hash.match(/^#\/(app|offline)\/([^/?#]+)/);
  if (!match) return void 0;
  try {
    return `${match[1]}:${decodeURIComponent(match[2])}`;
  } catch {
    return `${match[1]}:${match[2]}`;
  }
}
function makeRoamClient(api, isActive = () => true) {
  if (!api?.q || !api?.pull) throw new Error("Roam API is unavailable");
  let graph = currentGraph();
  const checkGraph = () => {
    if (!isActive()) throw new Error("Roam extension is no longer active");
    const current = currentGraph();
    if (typeof window !== "undefined" && !current) throw new Error("Roam graph is not ready");
    if (graph === void 0) graph = current;
    else if (current !== graph) throw new Error("Roam graph changed; reopen the extension before continuing");
  };
  const client = {
    async allPages() {
      checkGraph();
      const rows = await api.q(`[:find (pull ?p ${pagePattern}) :where [?p :node/title]]`);
      checkGraph();
      return rows.map(([p]) => normalizePage(p));
    },
    async allBlocks() {
      checkGraph();
      const rows = await api.q(`[:find (pull ?b ${flatPattern}) :where [?b :block/string]]`);
      checkGraph();
      return rows.map(([b]) => normalizeBlock(b));
    },
    async getBlock(uid) {
      checkGraph();
      const b = await api.pull(blockPattern, [":block/uid", uid]);
      checkGraph();
      return b ? normalizeBlock(b) : void 0;
    },
    async getPage(title) {
      checkGraph();
      const p = await api.pull(pagePattern, [":node/title", title]);
      checkGraph();
      return p ? normalizePage(p) : void 0;
    },
    async ensurePage(title) {
      const existing = await client.getPage(title);
      if (existing) return existing;
      const uid = client.uid();
      checkGraph();
      await api.createPage({ page: { title, uid } });
      const actual = await client.getPage(title);
      if (!actual) throw new Error("Page creation was not confirmed");
      return actual;
    },
    async createBlock(parentUid, text, order = "last") {
      checkGraph();
      const uid = client.uid();
      await api.createBlock({ location: { "parent-uid": parentUid, order }, block: { uid, string: text } });
      const actual = await client.getBlock(uid);
      if (!actual || actual.text !== text) throw new Error("Block creation was not confirmed");
      return uid;
    },
    async updateBlock(uid, text) {
      checkGraph();
      await api.updateBlock({ block: { uid, string: text } });
      const actual = await client.getBlock(uid);
      if (!actual || actual.text !== text) throw new Error("Block update was not confirmed");
    },
    async deleteBlock(uid) {
      checkGraph();
      await api.deleteBlock({ block: { uid } });
      if (await client.getBlock(uid)) throw new Error("Block deletion was not confirmed");
    },
    async moveBlock(uid, parentUid, order = "last") {
      checkGraph();
      await api.moveBlock({ location: { "parent-uid": parentUid, order }, block: { uid } });
      const actual = await client.getBlock(uid);
      if (!actual || actual.parentUid !== parentUid || typeof order === "number" && actual.order !== order) throw new Error("Block move was not confirmed");
    },
    async open(uid, sidebar = false) {
      checkGraph();
      if (sidebar) await api.ui.rightSidebar.addWindow({ window: { type: "block", "block-uid": uid } });
      else {
        const page = await api.pull("[:node/title]", [":block/uid", uid]);
        checkGraph();
        if (page && value(page, "node/title")) await api.ui.mainWindow.openPage({ page: { uid } });
        else await api.ui.mainWindow.openBlock({ block: { uid } });
      }
    },
    todayTitle(date = /* @__PURE__ */ new Date()) {
      if (api.util?.dateToPageTitle) return api.util.dateToPageTitle(date);
      const d = date.getDate();
      const suffix = d % 100 >= 11 && d % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[d % 10] ?? "th";
      return `${date.toLocaleString("en-US", { month: "long" })} ${d}${suffix}, ${date.getFullYear()}`;
    },
    uid() {
      return api.util?.generateUID?.() ?? crypto.randomUUID().replaceAll("-", "").slice(0, 9);
    }
  };
  return client;
}

// packages/core/src/index.ts
var baseCss = `
.rr-suite-backdrop{position:fixed;inset:0;background:#0005;z-index:10000;display:grid;place-items:center;padding:24px}
.rr-suite-panel{color:var(--rr-suite-fg,#243333);background:var(--rr-suite-bg,#fff);width:min(1080px,96vw);max-height:90vh;border-radius:12px;box-shadow:0 20px 80px #0004;display:flex;flex-direction:column;border:1px solid #8a9b9b55;font:14px/1.6 system-ui,sans-serif}
.rr-suite-panel header{display:flex;align-items:center;justify-content:space-between;padding:15px 22px;border-bottom:1px solid #8a9b9b55}
.rr-suite-panel h2{font-size:20px;margin:0}.rr-suite-panel h3{font-size:16px;margin:12px 0}
.rr-suite-body{overflow:auto;padding:20px;min-height:100px}.rr-suite-body input,.rr-suite-body textarea,.rr-suite-body select{font:inherit;border:1px solid #8a9b9b99;border-radius:6px;padding:7px 9px;background:inherit;color:inherit;max-width:100%}
.rr-suite-body textarea{width:100%;min-height:100px}.rr-suite-panel button{font:inherit;padding:6px 12px;border:1px solid #8a9b9b88;border-radius:6px;background:transparent;color:inherit;cursor:pointer;margin:3px}.rr-suite-panel button:disabled{opacity:.45;cursor:default}
.rr-suite-panel button:hover{background:#8a9b9b22}.rr-suite-panel :focus-visible{outline:2px solid #3a9779;outline-offset:2px}
.rr-suite-panel table{width:100%;border-collapse:collapse}.rr-suite-panel th,.rr-suite-panel td{text-align:left;border-bottom:1px solid #8a9b9b55;padding:8px;vertical-align:top}
.rr-suite-panel label{display:inline-flex;align-items:center;gap:8px;margin:7px}.rr-suite-panel .error{color:#bd3131}.rr-suite-panel .muted{opacity:.72}.rr-suite-panel .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.rr-suite-notice{position:fixed;bottom:25px;right:25px;max-width:450px;z-index:10010;background:#203c32;color:#fff;padding:12px 18px;border-radius:8px}
@media(prefers-color-scheme:dark){.rr-suite-panel{--rr-suite-bg:#202a2a;--rr-suite-fg:#e5eeee}}`;
function definePlugin(definition) {
  let disposers = /* @__PURE__ */ new Set();
  let alive = false;
  let generation = 0;
  const unload = () => {
    generation++;
    alive = false;
    const previous = disposers;
    disposers = /* @__PURE__ */ new Set();
    for (const fn of [...previous].reverse()) {
      try {
        fn();
      } catch {
      }
    }
    previous.clear();
  };
  return {
    async onload({ extensionAPI }) {
      unload();
      alive = true;
      const loadGeneration = generation, localDisposers = disposers;
      const isActive = () => alive && generation === loadGeneration;
      let currentPanel;
      const api = globalThis.roamAlphaAPI;
      const cleanup = (fn) => {
        if (isActive()) localDisposers.add(fn);
        else {
          try {
            fn();
          } catch {
          }
        }
        return () => {
          localDisposers.delete(fn);
        };
      };
      const storage = {
        get(key, fallback) {
          const v = extensionAPI.settings.get(key);
          return v == null ? fallback : v;
        },
        async set(key, value2) {
          if (!isActive()) throw new Error("Roam extension is no longer active");
          await extensionAPI.settings.set(key, value2);
          if (!isActive()) throw new Error("Roam extension is no longer active");
          if (JSON.stringify(extensionAPI.settings.get(key)) !== JSON.stringify(value2)) throw new Error("Roam settings save was not confirmed");
        }
      };
      const t = (zh, en) => storage.get("language", navigator.language.startsWith("zh") ? "zh" : "en") === "zh" ? zh : en;
      const otherPanel = (event) => {
        if (event.detail !== definition.id) currentPanel?.();
      };
      document.addEventListener("roam-suite:open-panel", otherPanel);
      cleanup(() => document.removeEventListener("roam-suite:open-panel", otherPanel));
      extensionAPI.settings.panel?.create({ tabTitle: definition.title[1], settings: [{ id: "language", name: "\u8BED\u8A00 / Language", action: { type: "select", items: ["zh", "en"], onChange: (value2) => storage.set("language", value2) } }] });
      const style = document.createElement("style");
      style.dataset.roamSuite = definition.id;
      style.textContent = baseCss;
      document.head.append(style);
      cleanup(() => style.remove());
      const ctx = {
        id: definition.id,
        t,
        storage,
        roam: makeRoamClient(api, isActive),
        cleanup,
        command(zh, en, callback) {
          if (!isActive()) return;
          const label = `[Roam Suite] ${t(zh, en)}`;
          const wrapped = async () => {
            if (!isActive()) return;
            try {
              await callback();
            } catch (e) {
              ctx.notice("\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u8F93\u5165\u6216\u8FDE\u63A5\u3002", `Operation failed: ${e instanceof Error ? e.message : "unknown error"}`, true);
            }
          };
          api.ui.commandPalette.addCommand({ label, callback: wrapped });
          cleanup(() => api.ui.commandPalette.removeCommand({ label }));
        },
        openPanel(zh, en, render) {
          if (!isActive()) return () => {
          };
          document.dispatchEvent(new CustomEvent("roam-suite:open-panel", { detail: definition.id }));
          currentPanel?.();
          const overlay = document.createElement("div");
          overlay.className = "rr-suite-backdrop";
          overlay.dataset.rrSuitePanel = definition.id;
          const dialog = document.createElement("section");
          dialog.className = "rr-suite-panel";
          dialog.setAttribute("role", "dialog");
          dialog.setAttribute("aria-modal", "true");
          const headingId = `rr-suite-${definition.id}-heading`;
          dialog.setAttribute("aria-labelledby", headingId);
          const header = document.createElement("header");
          const heading = document.createElement("h2");
          heading.id = headingId;
          heading.textContent = t(zh, en);
          const button2 = document.createElement("button");
          button2.textContent = t("\u5173\u95ED", "Close");
          button2.setAttribute("aria-label", t("\u5173\u95ED\u5BF9\u8BDD\u6846", "Close dialog"));
          const body = document.createElement("div");
          body.className = "rr-suite-body";
          header.append(heading, button2);
          dialog.append(header, body);
          overlay.append(dialog);
          const prior = document.activeElement;
          let renderCleanup;
          let closed = false;
          let unregisterClose = () => {
          };
          const close = () => {
            if (closed) return;
            closed = true;
            try {
              renderCleanup?.();
            } finally {
              renderCleanup = void 0;
              unregisterClose();
              overlay.remove();
              if (prior?.isConnected) prior.focus();
              if (currentPanel === close) currentPanel = void 0;
            }
          };
          currentPanel = close;
          button2.onclick = close;
          overlay.addEventListener("mousedown", (e) => {
            if (e.target === overlay) close();
          });
          overlay.addEventListener("keydown", (e) => {
            if (e.key === "Escape") close();
            if (e.key === "Tab") {
              const nodes = [...dialog.querySelectorAll('button:not(:disabled),input,select,textarea,a[href],[tabindex="0"]')].filter((x) => !x.hidden);
              if (!nodes.length) return;
              const first = nodes[0], last = nodes[nodes.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }
          });
          document.body.append(overlay);
          unregisterClose = cleanup(close);
          renderCleanup = render(body, close);
          if (closed) {
            renderCleanup?.();
            renderCleanup = void 0;
          } else button2.focus();
          return close;
        },
        listen(target, event, handler, options) {
          if (!isActive()) return;
          target.addEventListener(event, handler, options);
          cleanup(() => target.removeEventListener(event, handler, options));
        },
        interval(fn, ms) {
          if (!isActive()) return 0;
          const timer = window.setInterval(() => {
            if (isActive()) fn();
          }, ms);
          cleanup(() => clearInterval(timer));
          return timer;
        },
        notice(zh, en, isError = false) {
          if (!isActive()) return;
          const el2 = document.createElement("div");
          el2.className = "rr-suite-notice";
          el2.role = isError ? "alert" : "status";
          el2.textContent = t(zh, en);
          document.body.append(el2);
          let unregister = () => {
          };
          const timer = window.setTimeout(() => {
            el2.remove();
            unregister();
          }, 6500);
          unregister = cleanup(() => {
            clearTimeout(timer);
            el2.remove();
          });
        }
      };
      try {
        await definition.setup(ctx);
      } catch (error) {
        if (isActive()) unload();
        throw error;
      }
    },
    onunload: unload
  };
}

// packages/knowledge/src/references.ts
function maskNonReferences(text) {
  const out = text.split("");
  const mask = (start, end) => {
    for (let i = start; i < end; i++) if (out[i] !== "\n") out[i] = " ";
  };
  const fences = /(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n/g;
  let fence;
  while (fence = fences.exec(text)) {
    const start = fence.index + fence[1].length;
    const marker2 = fence[2];
    const closing = new RegExp(`^\\s*${marker2[0]}{${marker2.length},}\\s*$`, "gm");
    closing.lastIndex = fences.lastIndex;
    const end = closing.exec(text);
    mask(start, end ? closing.lastIndex : text.length);
    fences.lastIndex = end ? closing.lastIndex : text.length;
  }
  let visible = out.join("");
  const inline = /(`+)([^\n]*?)\1/g;
  let match;
  while (match = inline.exec(visible)) mask(match.index, inline.lastIndex);
  visible = out.join("");
  for (let i = 0; i < visible.length - 1; i++) if (visible[i] === "\\") {
    mask(i, i + 2);
    i++;
  }
  visible = out.join("");
  const targets = /\]\((?:\\.|[^)\n])*\)/g;
  while (match = targets.exec(visible)) mask(match.index + 2, targets.lastIndex - 1);
  return out.join("");
}
function extractReferences(text) {
  const visible = maskNonReferences(text);
  const refs = [];
  for (let i = 0; i < visible.length; ) {
    const hash = visible[i] === "#" && (i === 0 || /[\s([{"',;:]/.test(visible[i - 1]));
    const begin = hash ? i + 1 : i;
    if (visible.startsWith("[[", begin)) {
      let depth = 1, cursor = begin + 2;
      for (; cursor < visible.length && depth; cursor++) {
        if (visible.startsWith("[[", cursor)) {
          depth++;
          cursor++;
        } else if (visible.startsWith("]]", cursor)) {
          depth--;
          cursor++;
        }
      }
      if (depth === 0) {
        const value2 = text.slice(begin + 2, cursor - 2).trim();
        if (value2) refs.push({ kind: hash ? "tag" : "page", value: value2, start: i, end: cursor });
        i = cursor;
        continue;
      }
    }
    if (visible.startsWith("((", i)) {
      const end = visible.indexOf("))", i + 2);
      if (end >= 0) {
        const value2 = visible.slice(i + 2, end).trim();
        if (/^[a-zA-Z0-9_-]{9}$/.test(value2) || /^[0-9a-fA-F-]{36}$/.test(value2)) {
          refs.push({ kind: "block", value: value2, start: i, end: end + 2 });
          i = end + 2;
          continue;
        }
      }
    }
    if (hash) {
      const tag = visible.slice(i + 1).match(/^[^\s#\[\](){}<>"'`,.;:!?，。；：！？]+/u)?.[0];
      if (tag) {
        refs.push({ kind: "tag", value: tag, start: i, end: i + 1 + tag.length });
        i += tag.length + 1;
        continue;
      }
    }
    i++;
  }
  return refs;
}

// packages/tasks/src/model.ts
var marker = /^(\s*)(?:\{\{\s*\[\[(TODO|DONE)\]\]\s*\}\}|\{\{\s*(TODO|DONE)\s*\}\}|(TODO|DONE|DOING|NOW|LATER|WAITING)\b)\s*/;
var months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function dateKey(date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
var civilDate = (year, month, day) => {
  const date = new Date(2e3, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
};
function parseDate(value2) {
  if (!value2) return void 0;
  const raw = value2.trim().replace(/^\[\[|\]\]$/g, "");
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(raw);
  let year, month, day;
  if (match) [, year, month, day] = match.map(Number);
  else {
    match = /^([A-Za-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(raw);
    if (!match) return void 0;
    month = months.indexOf(match[1].toLowerCase()) + 1;
    if (!month) month = months.findIndex((item) => item.slice(0, 3) === match[1].toLowerCase()) + 1;
    day = Number(match[2]);
    year = Number(match[3]);
  }
  const date = civilDate(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? dateKey(date) : void 0;
}
function localDate(key) {
  const parsed = parseDate(key);
  if (!parsed) throw new Error(`Invalid date: ${key}`);
  const [y, m, d] = parsed.split("-").map(Number);
  return civilDate(y, m - 1, d);
}
function addDays(key, count) {
  const date = localDate(key);
  date.setDate(date.getDate() + count);
  return dateKey(date);
}
function weekStart(key, firstDay = 1) {
  return addDays(key, -((localDate(key).getDay() - firstDay + 7) % 7));
}
function datesBetween(start, end) {
  if (!parseDate(start) || !parseDate(end) || start > end) return [];
  const result = [];
  for (let key = start; key <= end; key = addDays(key, 1)) {
    if (result.length >= 3660) throw new Error("Date range exceeds ten years");
    result.push(key);
  }
  return result;
}
function attributeEntries(text) {
  const original = text.split("\n");
  return maskNonReferences(text).split("\n").flatMap((line, index) => {
    const match = /^\s*([\w-]+)::/.exec(line);
    return match ? [{ key: match[1].toLowerCase(), value: original[index].slice(match[0].length).trim(), line: index }] : [];
  });
}
function attributeLines(text) {
  const attrs = /* @__PURE__ */ new Map();
  for (const entry of attributeEntries(text)) if (!attrs.has(entry.key)) attrs.set(entry.key, entry.value);
  return attrs;
}
function blockAttributes(block, blocks = []) {
  const children = /* @__PURE__ */ new Map();
  for (const child of block.children ?? []) children.set(child.uid, child);
  for (const child of blocks) if (child.parentUid === block.uid) children.set(child.uid, child);
  const attrs = attributeLines(block.text);
  for (const child of [...children.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
    if (!/^\s*[\w-]+::[^\n]*\s*$/.test(maskNonReferences(child.text))) continue;
    for (const [key, value2] of attributeLines(child.text)) if (!attrs.has(key)) attrs.set(key, value2);
  }
  return attrs;
}
function indexChildren(blocks) {
  const map = new Map(blocks.map((block) => [block.uid, { ...block, children: [...block.children ?? []] }]));
  for (const block of map.values()) block.children = block.children.map((child) => map.get(child.uid) ?? child);
  for (const block of map.values()) {
    const parent = block.parentUid ? map.get(block.parentUid) : void 0;
    if (parent && !parent.children.some((child) => child.uid === block.uid)) parent.children.push(block);
  }
  return [...map.values()];
}
function extractTags(text) {
  return [...new Set(extractReferences(text).filter((ref) => ref.kind === "tag").map((ref) => ref.value))];
}
function taskState(text) {
  const match = marker.exec(maskNonReferences(text).split("\n")[0]);
  return match?.[2] ?? match?.[3] ?? match?.[4];
}
function readTask(block, blocks = []) {
  const state = taskState(block.text);
  if (!state) return void 0;
  const attrs = blockAttributes(block, blocks);
  let date, dateSource;
  const schedule = attrs.get("scheduled");
  const deadline = attrs.get("deadline");
  const visible = maskNonReferences(block.text);
  const imported = /(?:SCHEDULED|DEADLINE):\s*<(\d{4}-\d{2}-\d{2})/.exec(visible);
  if (schedule !== void 0) {
    date = parseDate(schedule);
    dateSource = date ? "scheduled" : void 0;
  } else if (deadline !== void 0) {
    date = parseDate(deadline);
    dateSource = date ? "deadline" : void 0;
  } else if (imported) {
    date = parseDate(imported[1]);
    dateSource = date ? imported[0].startsWith("SCHEDULED") ? "scheduled" : "deadline" : void 0;
  } else {
    date = parseDate(block.pageTitle);
    dateSource = date ? "page" : void 0;
  }
  const completed = attrs.get("completed");
  const completedAt = completionTimestamp(completed);
  return {
    uid: block.uid,
    title: block.text.split("\n")[0].replace(marker, "").trim(),
    raw: block.text,
    state,
    done: state === "DONE",
    pageUid: block.pageUid,
    pageTitle: block.pageTitle,
    date,
    dateSource,
    completedAt,
    created: block.created,
    edited: block.edited,
    priority: /\[#([ABC])\]/.exec(visible)?.[1] ?? attrs.get("priority") ?? "",
    tags: extractTags(block.text)
  };
}
function completionTimestamp(value2) {
  if (!value2) return;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(value2);
  if (!match || parseDate(match[1]) !== match[1] || Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59) return;
  const parsed = Date.parse(value2);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function readTasks(blocks) {
  return indexChildren(blocks).map((block) => readTask(block)).filter((task) => Boolean(task));
}
function upsertAttribute(text, key, value2) {
  if (!/^[\w-]+$/.test(key) || /[\r\n]/.test(value2)) throw new Error("Invalid attribute");
  const lines = text.split("\n");
  const matches = attributeEntries(text).filter((entry) => entry.key === key.toLowerCase()).map((entry) => entry.line);
  if (matches.length > 1) throw new Error(`Duplicate ${key} attributes; resolve them in the source block first`);
  if (matches.length) lines[matches[0]] = `${key}:: ${value2}`;
  else {
    if (!maskNonReferences(`${text}
${key}:: ${value2}`).split("\n").at(-1)?.trim()) throw new Error("Close the code fence before adding task metadata");
    lines.push(`${key}:: ${value2}`);
  }
  return lines.join("\n");
}
function completeTaskText(text, done, now) {
  const state = taskState(text);
  if (!state) throw new Error("The source is no longer a task");
  if (state === "DONE" === done) return text;
  const marked = text.replace(marker, `$1{{[[${done ? "DONE" : "TODO"}]]}} `);
  if (done) return upsertAttribute(marked, "completed", now.toISOString());
  const lines = attributeEntries(marked).filter((entry) => entry.key === "completed").map((entry) => entry.line);
  if (lines.length > 1) throw new Error("Duplicate completed attributes; resolve them in the source block first");
  return lines.length ? marked.split("\n").filter((_, index) => index !== lines[0]).join("\n") : marked;
}
async function completeTask(roam, uid, done) {
  const block = await roam.getBlock(uid);
  if (!block) throw new Error("The source task no longer exists");
  const next = completeTaskText(block.text, done, /* @__PURE__ */ new Date());
  if (next !== block.text) await roam.updateBlock(uid, next);
}
function activityDays(blocks, mode, start, end) {
  const days = datesBetween(start, end).map((date) => ({ date, count: 0, sources: [] }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  let missingTimestamps = 0;
  for (const block of indexChildren(blocks)) {
    if (!block.text.trim()) continue;
    const task = mode === "completed" ? readTask(block) : void 0;
    if (mode === "completed" && !task?.done) continue;
    const timestamp = mode === "completed" ? task?.completedAt : block[mode];
    if (timestamp === void 0 || !Number.isFinite(timestamp)) {
      missingTimestamps++;
      continue;
    }
    const day = byDate.get(dateKey(new Date(timestamp)));
    if (day) {
      day.sources.push(block);
      day.count++;
    }
  }
  return { days, missingTimestamps };
}

// packages/metrics/src/model.ts
var initialDefinitions = [
  { name: "Reading", kind: "metric", unit: "min", goal: 30, aggregation: "sum" },
  { name: "Walk", kind: "habit", unit: "", goal: 1, aggregation: "average" }
];
var normalize = (name) => name.trim().toLocaleLowerCase();
function validDefinition(input) {
  const name = input.name.trim(), unit = input.kind === "habit" ? "" : input.unit.trim();
  if (!name || /[\r\n]/.test(name + unit) || name.length > 150 || unit.length > 40) throw new Error("Enter a valid name and unit");
  if (!["metric", "habit"].includes(input.kind) || !["sum", "average", "last"].includes(input.aggregation)) throw new Error("Invalid metric definition");
  if (input.goal !== void 0 && !Number.isFinite(input.goal)) throw new Error("Goal must be a finite number");
  if (input.kind === "habit" && input.goal !== void 0 && (input.goal < 0 || input.goal > 1)) throw new Error("Habit goals must be between 0 and 1");
  return { ...input, name, unit };
}
function metricRecords(blocks) {
  const candidates = [], issues = [];
  const indexed = indexChildren(blocks), attributes = new Map(indexed.map((block) => [block.uid, blockAttributes(block)]));
  for (const block of indexed) {
    const attrs = attributes.get(block.uid);
    if (!attrs.has("metric")) continue;
    if (block.parentUid && attributes.get(block.parentUid)?.has("metric") && /^\s*metric::[^\n]*$/.test(block.text)) continue;
    const name = attrs.get("metric")?.trim() ?? "";
    const date = attrs.has("date") ? parseDate(attrs.get("date")) : parseDate(block.pageTitle);
    const rawValue = attrs.get("value")?.trim(), value2 = rawValue ? Number(rawValue) : NaN;
    if (!name) {
      issues.push({ uid: block.uid, reason: "name" });
      continue;
    }
    if (!date) {
      issues.push({ uid: block.uid, reason: "date" });
      continue;
    }
    if (!Number.isFinite(value2)) {
      issues.push({ uid: block.uid, reason: "value" });
      continue;
    }
    candidates.push({
      uid: block.uid,
      name,
      date,
      value: value2,
      unit: attrs.get("unit")?.trim() ?? "",
      sourceId: attrs.get("source-id")?.trim() || void 0,
      edited: block.edited ?? 0,
      pageTitle: block.pageTitle
    });
  }
  const unique = /* @__PURE__ */ new Map();
  for (const record of candidates.sort((a, b) => b.edited - a.edited || a.uid.localeCompare(b.uid))) {
    const key = record.sourceId ? `${normalize(record.name)}\0${record.sourceId}` : `uid\0${record.uid}`;
    if (unique.has(key)) issues.push({ uid: record.uid, reason: "duplicate" });
    else unique.set(key, record);
  }
  return { records: [...unique.values()], issues };
}
function habitRecords(blocks) {
  const byUid = new Map(indexChildren(blocks).map((block) => [block.uid, block]));
  const result = [];
  for (const task of readTasks(blocks)) {
    const attrs = blockAttributes(byUid.get(task.uid));
    const explicit = attrs.get("habit")?.trim();
    const tag = task.tags.find((item) => item.startsWith("habit/"))?.slice(6);
    const generic = task.tags.includes("habit-tracker") || task.tags.includes("habit");
    let title = task.title;
    for (const ref of extractReferences(task.title).filter((ref2) => ref2.kind === "tag").reverse()) title = title.slice(0, ref.start) + title.slice(ref.end);
    const name = explicit || tag || (generic ? title.trim() : void 0);
    if (name && task.date) result.push({ task, name, date: task.date });
  }
  return result;
}
function periodRange(date, period) {
  if (period === "week") {
    const start2 = weekStart(date);
    return { start: start2, end: addDays(start2, 6) };
  }
  const parsed = localDate(date);
  const start = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-01`;
  const next = new Date(parsed.getFullYear(), parsed.getMonth() + 1, 1, 12);
  const end = addDays(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`, -1);
  return { start, end };
}
function aggregate(values, mode) {
  if (!values.length) return null;
  if (mode === "last") return values[values.length - 1];
  const sum = values.reduce((value2, item) => value2 + item, 0);
  return mode === "average" ? sum / values.length : sum;
}
function metricTrend(definition, records, start, end) {
  const issues = [];
  const selected = records.filter((record) => normalize(record.name) === normalize(definition.name) && record.date >= start && record.date <= end);
  const compatible = selected.filter((record) => {
    if (record.unit !== definition.unit.trim()) {
      issues.push({ uid: record.uid, reason: "unit" });
      return false;
    }
    return true;
  });
  const days = datesBetween(start, end).map((date) => {
    const points = compatible.filter((record) => record.date === date).sort((a, b) => a.edited - b.edited || a.uid.localeCompare(b.uid));
    return { date, value: aggregate(points.map((point) => point.value), definition.aggregation), sources: points.map((point) => point.uid) };
  });
  const values = days.map((day) => day.value).filter((value3) => value3 !== null);
  const value2 = definition.aggregation === "average" ? aggregate(compatible.map((point) => point.value), "average") : aggregate(values, definition.aggregation);
  const goal = definition.goal === void 0 ? void 0 : definition.goal * (definition.aggregation === "sum" ? days.length : 1);
  return { days, value: value2, trackedDays: values.length, goal, issues };
}
function habitTrend(definition, records, start, end) {
  const selected = records.filter((record) => normalize(record.name) === normalize(definition.name) && record.date >= start && record.date <= end);
  const days = datesBetween(start, end).map((date) => {
    const tasks = selected.filter((record) => record.date === date).map((record) => record.task);
    const completed2 = tasks.filter((task) => task.done).length;
    return { date, value: tasks.length ? completed2 / tasks.length : null, completed: completed2, planned: tasks.length, sources: tasks.map((task) => task.uid) };
  });
  const completed = selected.filter((record) => record.task.done).length;
  return {
    days,
    value: selected.length ? completed / selected.length : null,
    trackedDays: days.filter((day) => day.value !== null).length,
    goal: definition.goal,
    issues: []
  };
}
function metricBlock(definition, value2, date, dateTitle, sourceId) {
  validDefinition(definition);
  if (!Number.isFinite(value2) || !parseDate(date) || /[\r\n]/.test(dateTitle + sourceId)) throw new Error("Invalid metric record");
  return `metric:: ${definition.name}
value:: ${value2}
unit:: ${definition.unit}
date:: [[${dateTitle}]]
source-id:: ${sourceId}`;
}
function habitBlock(name, dateTitle) {
  if (!name.trim() || /[\r\n\[\]]/.test(name + dateTitle)) throw new Error("Invalid habit name or date");
  return `{{[[TODO]]}} ${name} #habit-tracker
habit:: ${name}
scheduled:: [[${dateTitle}]]`;
}
var DuplicateHabitError = class extends Error {
  constructor() {
    super("This date already has this habit");
    this.name = "DuplicateHabitError";
  }
};
async function createMetricEntry(roam, input, value2, date, destination) {
  const definition = validDefinition(input);
  if (parseDate(date) !== date || !destination.trim() || definition.kind === "metric" && !Number.isFinite(value2)) throw new Error("Invalid metric entry");
  if (definition.kind === "habit") {
    const current = habitRecords(await roam.allBlocks());
    if (current.some((record) => record.date === date && normalize(record.name) === normalize(definition.name))) throw new DuplicateHabitError();
  }
  const title = roam.todayTitle(localDate(date));
  const page = await roam.ensurePage(destination.trim());
  return roam.createBlock(page.uid, definition.kind === "habit" ? habitBlock(definition.name, title) : metricBlock(definition, value2, date, title, roam.uid()));
}

// packages/metrics/src/index.ts
var el = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== void 0) node.textContent = text;
  return node;
};
function button(text, action) {
  const node = el("button", text);
  node.type = "button";
  node.onclick = action;
  return node;
}
function field(text, control) {
  const node = el("label", text);
  node.append(control);
  return node;
}
function select(items, value2) {
  const node = el("select");
  for (const [key, text] of items) {
    const option = el("option", text);
    option.value = key;
    node.append(option);
  }
  node.value = value2;
  return node;
}
function format(value2, definition) {
  if (value2 === null) return "\u2014";
  return definition.kind === "habit" ? `${Math.round(value2 * 1e3) / 10}%` : `${Math.round(value2 * 1e3) / 1e3}${definition.unit ? ` ${definition.unit}` : ""}`;
}
function chart(days, goal, label, open) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 900 190");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  svg.style.cssText = "width:100%;min-width:340px;max-height:240px";
  const values = days.map((day) => day.value).filter((value2) => value2 !== null);
  const max = Math.max(1, goal ?? 0, ...values), min = Math.min(0, goal ?? 0, ...values), span = max - min;
  const y = (value2) => 150 - (value2 - min) / span * 125;
  const width = 860 / Math.max(1, days.length);
  const line = (height, dashed) => {
    const node = document.createElementNS(ns, "line");
    for (const [key, value2] of Object.entries({ x1: "20", x2: "880", y1: String(height), y2: String(height), stroke: "currentColor", "stroke-opacity": "0.4" })) node.setAttribute(key, value2);
    if (dashed) node.setAttribute("stroke-dasharray", "4 4");
    svg.append(node);
  };
  line(y(0), false);
  if (goal !== void 0) line(y(goal), true);
  days.forEach((day, i) => {
    const group = document.createElementNS(ns, "g");
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", "0");
    group.setAttribute("aria-label", `${day.date}: ${day.value ?? "\u2014"}`);
    const mark = document.createElementNS(ns, "rect");
    const height = day.value === null ? 3 : Math.max(3, Math.abs(y(day.value) - y(0)));
    for (const [key, value2] of Object.entries({ x: String(20 + i * width + 2), y: String(day.value === null ? 148 : Math.min(y(day.value), y(0))), width: String(Math.max(2, width - 4)), height: String(height), fill: day.value === null ? "transparent" : "#299b69", stroke: day.value === null ? "#8a9b9b" : "#237952" })) mark.setAttribute(key, value2);
    const title = document.createElementNS(ns, "title");
    title.textContent = `${day.date}: ${day.value ?? "\u2014"}`;
    group.append(title, mark);
    group.onclick = () => open(day);
    group.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open(day);
      }
    };
    svg.append(group);
    if (i === 0 || i === days.length - 1 || days.length <= 7) {
      const text = document.createElementNS(ns, "text");
      text.setAttribute("x", String(20 + i * width));
      text.setAttribute("y", "180");
      text.setAttribute("fill", "currentColor");
      text.setAttribute("font-size", "13");
      text.textContent = day.date.slice(5);
      svg.append(text);
    }
  });
  return svg;
}
function openMetricsPanel(ctx) {
  const t = ctx.t;
  ctx.openPanel("\u6307\u6807\u4E0E\u4E60\u60EF\u56DE\u987E", "Metrics and habit review", (body, close) => {
    let active = true, busy = false, request = 0, blocks = [];
    let definitions;
    try {
      const saved = ctx.storage.get("definitions", initialDefinitions);
      definitions = Array.isArray(saved) && saved.length ? saved.map(validDefinition) : [...initialDefinitions];
    } catch {
      definitions = [...initialDefinitions];
    }
    let selected = definitions[0].name, date = dateKey(/* @__PURE__ */ new Date()), period = "week";
    const status = el("p");
    status.role = "status";
    status.setAttribute("aria-live", "polite");
    const content = el("div");
    content.dataset.testid = "metrics-content";
    body.append(status, content);
    function fail(error) {
      const detail = error instanceof Error ? error.message : String(error);
      const known = {
        "Enter a valid name and unit": ["\u8BF7\u586B\u5199\u6709\u6548\u7684\u540D\u79F0\u548C\u5355\u4F4D\u3002", "Enter a valid name and unit."],
        "Invalid metric definition": ["\u6307\u6807\u5B9A\u4E49\u65E0\u6548\u3002", "Invalid metric definition."],
        "Goal must be a finite number": ["\u76EE\u6807\u5FC5\u987B\u662F\u6709\u9650\u6570\u503C\u3002", "Goal must be a finite number."],
        "Habit goals must be between 0 and 1": ["\u4E60\u60EF\u76EE\u6807\u5FC5\u987B\u5728 0 \u5230 1 \u4E4B\u95F4\u3002", "Habit goals must be between 0 and 1."],
        "Invalid metric entry": ["\u8BB0\u5F55\u7684\u65E5\u671F\u3001\u9875\u9762\u6216\u5B9E\u9645\u503C\u65E0\u6548\u3002", "Invalid record date, page or value."],
        "Invalid metric record": ["\u6307\u6807\u8BB0\u5F55\u683C\u5F0F\u65E0\u6548\u3002", "Invalid metric record."],
        "Invalid habit name or date": ["\u4E60\u60EF\u540D\u79F0\u6216\u65E5\u671F\u65E0\u6548\u3002", "Invalid habit name or date."],
        "This date already has this habit": ["\u5F53\u5929\u5DF2\u7ECF\u6709\u8FD9\u4E2A\u4E60\u60EF\u4EFB\u52A1\uFF0C\u8BF7\u66F4\u65B0\u5DF2\u6709\u4EFB\u52A1\u3002", "This date already has this habit. Update the existing task."]
      };
      status.className = "error";
      status.textContent = `${t("\u64CD\u4F5C\u5931\u8D25\uFF1A", "Action failed: ")}${known[detail] ? t(...known[detail]) : typeof error === "string" ? error : t("\u8BF7\u68C0\u67E5\u6765\u6E90\u6570\u636E\u3001\u6743\u9650\u4E0E\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002", "Check source data, permissions and connectivity, then retry.")}`;
    }
    function open(uid) {
      close();
      void ctx.roam.open(uid).catch((error) => ctx.notice("\u65E0\u6CD5\u6253\u5F00\u6765\u6E90\u3002", String(error), true));
    }
    async function refresh() {
      const mine = ++request;
      status.className = "";
      status.textContent = t("\u8BFB\u53D6\u6307\u6807\u4E0E\u4EFB\u52A1\u2026", "Reading metrics and tasks\u2026");
      try {
        const fetched = await ctx.roam.allBlocks();
        if (!active || mine !== request) return;
        blocks = fetched;
        busy = false;
        status.textContent = t("\u5DF2\u66F4\u65B0\u3002\u7F3A\u5931\u503C\u663E\u793A\u4E3A \u2014\uFF0C\u4E0D\u4F1A\u5F53\u4F5C 0\u3002", "Updated. Missing values appear as \u2014 and are not treated as zero.");
        render();
      } catch (error) {
        if (active && mine === request) {
          busy = false;
          fail(error);
        }
      }
    }
    async function run(action) {
      if (busy) return;
      busy = true;
      content.setAttribute("aria-busy", "true");
      try {
        await action();
        if (active) {
          busy = false;
          await refresh();
        }
      } catch (error) {
        if (active) {
          busy = false;
          fail(error);
        }
      } finally {
        content.removeAttribute("aria-busy");
      }
    }
    function definitionsEditor(current) {
      const details = el("details");
      details.append(el("summary", t("\u5B9A\u4E49\u6307\u6807\u3001\u5355\u4F4D\u548C\u6BCF\u65E5\u76EE\u6807", "Define metrics, units and daily goals")));
      const form = el("form");
      form.className = "row";
      const name = el("input");
      name.value = current.name;
      name.required = true;
      name.maxLength = 150;
      const kind = select([["metric", t("\u6570\u503C\u6307\u6807", "Numeric metric")], ["habit", t("\u4E60\u60EF", "Habit")]], current.kind);
      const unit = el("input");
      unit.value = current.unit;
      unit.placeholder = t("\u4F8B\u5982 min\u3001km\uFF1B\u4E0D\u81EA\u52A8\u6362\u7B97", "e.g. min, km; no implicit conversion");
      unit.maxLength = 40;
      const goal = el("input");
      goal.type = "number";
      goal.step = "any";
      goal.value = current.goal === void 0 ? "" : String(current.goal);
      const aggregation = select([["sum", t("\u6C42\u548C", "Sum")], ["average", t("\u5E73\u5747\u503C", "Average")], ["last", t("\u6700\u65B0\u503C", "Latest")]], current.aggregation);
      const submit = el("button", t("\u4FDD\u5B58\u5B9A\u4E49", "Save definition"));
      submit.type = "submit";
      form.append(field(t("\u540D\u79F0", "Name"), name), field(t("\u7C7B\u578B", "Kind"), kind), field(t("\u5355\u4F4D", "Unit"), unit), field(t("\u6BCF\u65E5\u76EE\u6807\uFF1B\u4E60\u60EF\u4F7F\u7528 0\u20131", "Daily goal; habits use 0\u20131"), goal), field(t("\u6C47\u603B\u65B9\u5F0F", "Aggregation"), aggregation), submit);
      form.onsubmit = (event) => {
        event.preventDefault();
        try {
          const definition = validDefinition({ name: name.value, kind: kind.value, unit: unit.value, goal: goal.value === "" ? void 0 : Number(goal.value), aggregation: aggregation.value });
          const next = definitions.filter((item) => item.name.toLocaleLowerCase() !== definition.name.toLocaleLowerCase());
          next.push(definition);
          submit.disabled = true;
          void ctx.storage.set("definitions", next).then(() => {
            if (active) {
              definitions = next;
              selected = definition.name;
              render();
            }
          }).catch(fail).finally(() => {
            submit.disabled = false;
          });
        } catch (error) {
          fail(error);
        }
      };
      details.append(form, el("p", t("\u540C\u540D\u4FDD\u5B58\u66F4\u65B0\u5B9A\u4E49\uFF1B\u6539\u540D\u79F0\u4F1A\u65B0\u589E\u4E00\u4E2A\u5B9A\u4E49\u3002\u5355\u4F4D\u4E0D\u540C\u7684\u8BB0\u5F55\u4F1A\u5217\u51FA\u8B66\u544A\uFF0C\u4E0D\u4F1A\u6DF7\u52A0\u3002", "Saving the same name updates its definition; a new name adds one. Records with different units are reported and never added together.")));
      return details;
    }
    function entryForm(definition) {
      const form = el("form");
      form.className = "row";
      const value2 = el("input");
      value2.type = "number";
      value2.step = "any";
      value2.required = true;
      value2.placeholder = t("\u5B9E\u9645\u503C", "Actual value");
      value2.setAttribute("aria-label", value2.placeholder);
      const day = el("input");
      day.type = "date";
      day.value = date;
      day.required = true;
      day.setAttribute("aria-label", t("\u8BB0\u5F55\u65E5\u671F", "Record date"));
      const page = el("input");
      page.value = ctx.roam.todayTitle(localDate(date));
      page.required = true;
      page.setAttribute("aria-label", t("\u5199\u5165\u9875\u9762", "Destination page"));
      const submit = el("button", definition.kind === "habit" ? t("\u6DFB\u52A0\u5F53\u5929\u4E60\u60EF\u4EFB\u52A1", "Add habit task for date") : t("\u8BB0\u5F55\u5B9E\u9645\u503C", "Record actual value"));
      submit.type = "submit";
      if (definition.kind === "metric") form.append(value2);
      form.append(field(t("\u65E5\u671F", "Date"), day), field(t("\u5199\u5165\u9875\u9762", "Destination page"), page), submit);
      form.onsubmit = (event) => {
        event.preventDefault();
        const key = parseDate(day.value), actual = Number(value2.value), destination = page.value.trim();
        if (!key || !destination || definition.kind === "metric" && (!value2.value.trim() || !Number.isFinite(actual))) {
          fail(t("\u8BF7\u586B\u5199\u6709\u6548\u65E5\u671F\u3001\u9875\u9762\u548C\u5B9E\u9645\u503C\u3002", "Enter a valid date, destination and value."));
          return;
        }
        submit.disabled = true;
        void run(async () => {
          await createMetricEntry(ctx.roam, definition, actual, key, destination);
        }).finally(() => {
          submit.disabled = false;
        });
      };
      return form;
    }
    function render() {
      if (!active) return;
      content.replaceChildren();
      const definition = definitions.find((item) => item.name === selected) ?? definitions[0];
      const { start, end } = periodRange(date, period), parsed = metricRecords(blocks), habits = habitRecords(blocks);
      const trendFor = (item) => item.kind === "habit" ? habitTrend(item, habits, start, end) : metricTrend(item, parsed.records, start, end);
      const trend = trendFor(definition);
      const controls = el("div");
      controls.className = "row";
      const metric = select(definitions.map((item) => [item.name, `${item.name} \xB7 ${item.kind === "habit" ? t("\u4E60\u60EF", "Habit") : item.unit || t("\u65E0\u5355\u4F4D", "Unitless")}`]), selected);
      metric.onchange = () => {
        selected = metric.value;
        render();
      };
      const picker = el("input");
      picker.type = "date";
      picker.value = date;
      picker.setAttribute("aria-label", t("\u56DE\u987E\u65E5\u671F", "Review date"));
      picker.onchange = () => {
        if (parseDate(picker.value)) {
          date = picker.value;
          render();
        }
      };
      const periodInput = select([["week", t("\u5468\u8D8B\u52BF", "Weekly trend")], ["month", t("\u6708\u8D8B\u52BF", "Monthly trend")]], period);
      periodInput.onchange = () => {
        period = periodInput.value;
        render();
      };
      const move = (direction) => {
        if (period === "week") date = addDays(date, direction * 7);
        else {
          const value2 = localDate(date);
          value2.setDate(1);
          value2.setMonth(value2.getMonth() + direction);
          date = dateKey(value2);
        }
        render();
      };
      controls.append(
        metric,
        periodInput,
        button(t("\u4E0A\u4E00\u6BB5", "Previous"), () => move(-1)),
        picker,
        button(t("\u4E0B\u4E00\u6BB5", "Next"), () => move(1)),
        button(t("\u5237\u65B0", "Refresh"), () => {
          void refresh();
        })
      );
      content.append(controls, definitionsEditor(definition), entryForm(definition));
      const summary = el("p", `${start} \u2014 ${end} \xB7 ${t("\u5B9E\u9645", "Actual")}: ${format(trend.value, definition)} \xB7 ${t("\u76EE\u6807", "Goal")}: ${format(trend.goal ?? null, definition)} \xB7 ${t("\u6709\u8BB0\u5F55\u5929\u6570", "Recorded days")}: ${trend.trackedDays}/${trend.days.length}`);
      summary.dataset.testid = "metrics-summary";
      content.append(summary);
      content.append(el("p", definition.kind === "habit" ? t("\u4E60\u60EF\u5B9E\u9645\u503C = \u5DF2\u5B8C\u6210\u4EFB\u52A1 / \u5F53\u5929\u5DF2\u5B89\u6392\u7684\u540C\u540D\u4E60\u60EF\u4EFB\u52A1\uFF1B\u6CA1\u6709\u5B89\u6392\u7684\u65E5\u671F\u4E3A\u7F3A\u5931\u3002\u76EE\u6807\u663E\u793A\u4E3A\u5B8C\u6210\u6BD4\u4F8B\u3002", "Habit actual = completed / scheduled tasks of this habit. Dates without a planned task are missing. The target is a completion ratio.") : t("\u76EE\u6807\u4E3A\u6BCF\u65E5\u76EE\u6807\uFF1B\u6C42\u548C\u65F6\u671F\u95F4\u76EE\u6807\u4E58\u4EE5\u65E5\u5386\u5929\u6570\u3002\u5E73\u5747\u503C\u6309\u539F\u59CB\u8BB0\u5F55\u52A0\u6743\uFF0C\u6700\u65B0\u503C\u6309\u8BB0\u5F55\u65E5\u671F\u548C\u7F16\u8F91\u65F6\u95F4\u9009\u62E9\u3002", "Goals are daily. Sum targets multiply by calendar days. Average uses all original records; latest uses date and edit time.")));
      const sourcePanel = el("section");
      sourcePanel.dataset.testid = "metric-sources";
      function showSources(day) {
        sourcePanel.replaceChildren(el("h3", `${day.date}: ${format(day.value, definition)}`));
        if (!day.sources.length) sourcePanel.append(el("p", t("\u7F3A\u5C11\u8BB0\u5F55\uFF1B\u4E0D\u4F1A\u89C6\u4E3A\u96F6\u3002", "No record; this is not zero.")));
        for (const uid of day.sources) {
          const block = blocks.find((item) => item.uid === uid);
          const row = el("div");
          row.className = "row";
          row.append(button(block?.text.split("\n")[0] ?? uid, () => open(uid)));
          const habit = habits.find((item) => item.task.uid === uid);
          if (habit) {
            const check = el("input");
            check.type = "checkbox";
            check.checked = habit.task.done;
            check.setAttribute("aria-label", t("\u66F4\u65B0\u4E60\u60EF\u5B8C\u6210\u72B6\u6001", "Update habit completion"));
            check.onchange = () => {
              const done = check.checked;
              check.disabled = true;
              void run(() => completeTask(ctx.roam, uid, done)).finally(() => {
                check.disabled = false;
                check.checked = habit.task.done;
              });
            };
            row.prepend(check);
          }
          sourcePanel.append(row);
        }
      }
      const drawing = chart(trend.days, definition.goal, `${definition.name}: ${start} \u2014 ${end}`, showSources);
      const graphic = el("div");
      graphic.style.overflowX = "auto";
      graphic.append(drawing);
      content.append(graphic);
      const table = el("table"), head = el("tr");
      for (const text of [t("\u65E5\u671F", "Date"), t("\u5B9E\u9645\u503C", "Actual"), t("\u76EE\u6807", "Goal"), t("\u6765\u6E90", "Sources")]) head.append(el("th", text));
      table.append(head);
      for (const day of trend.days) {
        const row = el("tr");
        row.append(el("td", day.date), el("td", format(day.value, definition)), el("td", format(definition.goal ?? null, definition)));
        const source = el("td");
        source.append(button(String(day.sources.length), () => showSources(day)));
        row.append(source);
        table.append(row);
      }
      content.append(table, sourcePanel);
      showSources(trend.days.find((day) => day.date === date) ?? trend.days[0]);
      const issues = [...parsed.issues, ...trend.issues];
      if (issues.length) {
        const details = el("details");
        details.append(el("summary", t(`${issues.length} \u6761\u6570\u636E\u63D0\u793A`, `${issues.length} data notices`)));
        const reasons = { date: t("\u65E5\u671F\u7F3A\u5931\u6216\u65E0\u6548", "Missing or invalid date"), value: t("\u6570\u503C\u7F3A\u5931\u6216\u65E0\u6548", "Missing or invalid value"), name: t("\u6307\u6807\u540D\u79F0\u4E3A\u7A7A", "Missing metric name"), duplicate: t("\u91CD\u590D\u6765\u6E90 ID\uFF1B\u4EC5\u7EDF\u8BA1\u6700\u65B0\u7F16\u8F91\u8BB0\u5F55", "Duplicate source ID; newest edited record counted"), unit: t("\u5355\u4F4D\u4E0D\u5339\u914D\uFF1B\u5DF2\u6392\u9664", "Unit mismatch; excluded") };
        for (const issue of issues) details.append(button(`${reasons[issue.reason]} \xB7 ${issue.uid}`, () => open(issue.uid)));
        content.append(details);
      }
      const activity = activityDays(blocks, "completed", start, end), activityDetails = el("details");
      activityDetails.append(el("summary", t("\u4EFB\u52A1\u5B8C\u6210\u70ED\u529B\u56FE\uFF08\u5B9E\u9645\u5B8C\u6210\u65E5\u671F\uFF09", "Task completion heatmap (actual completion date)")));
      activityDetails.append(el("p", t(`\u4F7F\u7528\u4EFB\u52A1\u6A21\u5757\u7684 completed \u65F6\u95F4\u3002${activity.missingTimestamps} \u4E2A DONE \u4EFB\u52A1\u7F3A\u5C11\u5B8C\u6210\u65F6\u95F4\uFF0C\u4E0D\u8BA1\u5165\u3002`, `Uses the task module\u2019s completed timestamps. ${activity.missingTimestamps} DONE tasks have no completion timestamp and are excluded.`)));
      const heat = el("div");
      heat.className = "row";
      for (const day of activity.days) {
        const cell = button(`${day.date.slice(5)}: ${day.count}`, () => {
          sourcePanel.replaceChildren(el("h3", day.date));
          for (const block of day.sources) sourcePanel.append(button(block.text.split("\n")[0], () => open(block.uid)));
        });
        cell.style.background = day.count ? "#299b6933" : "transparent";
        heat.append(cell);
      }
      activityDetails.append(heat);
      content.append(activityDetails);
      const examples = el("details");
      examples.append(el("summary", t("\u53EF\u76F4\u63A5\u4F7F\u7528\u7684\u5757\u6A21\u677F", "Ready-to-use block templates")));
      examples.append(el("p", t("\u590D\u5236\u5230\u666E\u901A Roam \u5757\u3002\u76F8\u540C source-id \u7684\u91CD\u590D\u5BFC\u5165\u53EA\u7EDF\u8BA1\u6700\u8FD1\u7F16\u8F91\u7684\u4E00\u6761\uFF1B\u65B0\u7684\u72EC\u7ACB\u6D4B\u91CF\u5E94\u4F7F\u7528\u4E0D\u540C ID\u3002\u4E60\u60EF\u4E0E\u4EFB\u52A1\u5217\u8868\u3001\u65E5\u7A0B\u5171\u7528\u539F\u751F TODO/DONE\u3002", "Copy into ordinary Roam blocks. Repeated imports with the same source-id count once; give independent measurements different IDs. Habits share native TODO/DONE with the task list and agenda.")));
      examples.append(el("pre", metricBlock(initialDefinitions[0], 30, date, ctx.roam.todayTitle(localDate(date)), `reading-example-${date}`)), el("pre", habitBlock("Walk", ctx.roam.todayTitle(localDate(date)))));
      content.append(examples);
      const dashboard = el("details");
      dashboard.append(el("summary", t("\u5168\u90E8\u6307\u6807\u671F\u95F4\u6C47\u603B", "All metrics for this period")));
      for (const item of definitions) {
        const data = trendFor(item);
        dashboard.append(el("p", `${item.name}: ${format(data.value, item)} / ${format(data.goal ?? null, item)} \xB7 ${data.trackedDays}/${data.days.length}`));
      }
      content.append(dashboard);
    }
    void refresh();
    return () => {
      active = false;
      request++;
    };
  });
}
var index_default = definePlugin({
  id: "metrics",
  title: ["\u6307\u6807\u4E0E\u4E60\u60EF\u56DE\u987E", "Metrics and habit review"],
  setup(ctx) {
    ctx.command("\u6307\u6807\u4E0E\u4E60\u60EF\u56DE\u987E", "Metrics and habit review", () => openMetricsPanel(ctx));
  }
});
export {
  index_default as default,
  openMetricsPanel
};
//# sourceMappingURL=extension.js.map
