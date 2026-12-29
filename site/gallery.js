"use strict";
const rows = Array.from(document.querySelectorAll("tbody tr"));
const search = document.querySelector("#search");
const kind = document.querySelector("#kind");
const category = document.querySelector("#category");
const sort = document.querySelector("#sort");
const designTag = document.querySelector("#design-tag");
const personalTag = document.querySelector("#personal-tag");
const tagStatus = document.querySelector("#tag-status");
const TAG_KEY = "gold-rush-atlas-room-tags-v1";
const QUICK_TAGS = ["Review", "Favourite", "Improve", "Campaign candidate"];
const validId = id => /^[A-Za-z0-9_-]{1,80}$/.test(id);
const validTag = tag => typeof tag === "string" && tag.trim().length > 0 &&
  tag.trim().length <= 40 && !/[\u0000-\u001f,|]/.test(tag);
function normalizeTags(values) {
  if (!Array.isArray(values) || values.length > 30 || values.some(t => !validTag(t))) {
    throw new Error("Invalid room tags: use up to 30 labels of at most 40 characters.");
  }
  const unique = new Map();
  for (const t of values) unique.set(t.trim().toLowerCase(), t.trim());
  return [...unique.values()].sort((a, b) => a.localeCompare(b));
}
function parseTags(data) {
  if (!data || data.version !== 1 || !data.rooms || typeof data.rooms !== "object" || Array.isArray(data.rooms)) {
    throw new Error("This is not a Gold Rush room-tag file.");
  }
  const entries = Object.entries(data.rooms);
  if (entries.length > 2000) throw new Error("Too many rooms in tag file.");
  const result = Object.create(null);
  for (const [id, values] of entries) {
    if (!validId(id)) throw new Error("Invalid room ID in tag file.");
    const labels = normalizeTags(values);
    if (labels.length) result[id] = labels;
  }
  return result;
}
let tagsByRoom = Object.create(null);
try {
  const stored = localStorage.getItem(TAG_KEY);
  if (stored) tagsByRoom = parseTags(JSON.parse(stored));
} catch {
  tagStatus.textContent = "Saved tags unavailable; you can still export new labels.";
}
const controlsByRoom = new Map();
const tagList = row => tagsByRoom[row.id] || [];
function saveTags() {
  try {
    localStorage.setItem(TAG_KEY, JSON.stringify({version: 1, rooms: tagsByRoom}));
    tagStatus.textContent = "Tags saved on this device.";
  } catch {
    tagStatus.textContent = "Browser storage unavailable. Export tags before closing.";
  }
}
function labelsFor(row) {
  return (row.dataset.designTags || "").split("|").filter(Boolean);
}
function refreshTagFilter() {
  const old = personalTag.value;
  personalTag.querySelectorAll("option[data-tag]").forEach(o => o.remove());
  const available = new Map();
  for (const row of rows) for (const label of tagList(row)) available.set(label.toLowerCase(), label);
  for (const [key, label] of [...available].sort((a,b) => a[1].localeCompare(b[1]))) {
    const option = new Option(label, "tag:" + key);
    option.dataset.tag = "yes";
    personalTag.add(option);
  }
  if ([...personalTag.options].some(o => o.value === old)) personalTag.value = old;
}
function refreshEditor(row) {
  const record = controlsByRoom.get(row.id);
  if (!record) return;
  const labels = tagList(row);
  const lower = labels.map(t => t.toLowerCase());
  record.summary.textContent = labels.length ? "Edit my tags (" + labels.length + ")" : "+ Tag room";
  record.chips.replaceChildren();
  for (const label of labels) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = label + " ×";
    chip.setAttribute("aria-label", "Remove tag " + label + " from " + row.dataset.name);
    chip.addEventListener("click", () => setTags(row, labels.filter(t => t !== label)));
    record.chips.appendChild(chip);
  }
  record.chips.hidden = !labels.length;
  for (const btn of record.quick.children) btn.setAttribute("aria-pressed", lower.includes(btn.textContent.toLowerCase()));
}
function setTags(row, labels) {
  try {
    const next = normalizeTags(labels);
    if (next.length) tagsByRoom[row.id] = next;
    else delete tagsByRoom[row.id];
    saveTags();
    refreshEditor(row);
    refreshTagFilter();
    filterRooms();
    return true;
  } catch (error) {
    tagStatus.textContent = error.message;
    return false;
  }
}
function buildTagEditors() {
  const designLabels = new Set(rows.flatMap(labelsFor));
  for (const label of [...designLabels].sort((a,b) => a.localeCompare(b))) designTag.add(new Option(label, label));
  for (const row of rows) {
    const parent = row.querySelector(".personal-tags");
    if (!parent) continue;
    const chips = document.createElement("div");
    chips.className = "my-chips";
    chips.setAttribute("aria-label", "My tags for " + row.dataset.name);
    const editor = document.createElement("details");
    const summary = document.createElement("summary");
    editor.append(summary);
    const quick = document.createElement("div");
    quick.className = "quick-tags";
    quick.setAttribute("aria-label", "Quick tags");
    for (const label of QUICK_TAGS) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        const labels = tagList(row);
        const has = labels.some(t => t.toLowerCase() === label.toLowerCase());
        setTags(row, has ? labels.filter(t => t.toLowerCase() !== label.toLowerCase()) : [...labels, label]);
      });
      quick.append(button);
    }
    const form = document.createElement("form");
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 40;
    input.placeholder = "Custom tag…";
    input.setAttribute("aria-label", "Custom tag for " + row.dataset.name);
    const add = document.createElement("button");
    add.textContent = "Add";
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (input.value.trim() && setTags(row, [...tagList(row), input.value])) input.value = "";
    });
    form.append(input, add);
    editor.append(quick, form);
    parent.append(chips, editor);
    controlsByRoom.set(row.id, {chips, summary, quick});
    refreshEditor(row);
  }
  refreshTagFilter();
}
document.querySelector("#export-tags").addEventListener("click", () => {
  const file = new Blob([JSON.stringify({version: 1, rooms: tagsByRoom}, null, 2) + "\n"], {type:"application/json"});
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = "gold-rush-room-tags.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
const tagFile = document.querySelector("#tag-file");
document.querySelector("#import-tags").addEventListener("click", () => tagFile.click());
tagFile.addEventListener("change", async () => {
  const file = tagFile.files[0];
  if (!file) return;
  try {
    if (file.size > 262144) throw new Error("Tag file is too large.");
    const incoming = parseTags(JSON.parse(await file.text()));
    // Merge instead of discarding existing reviews. IDs absent from the
    // current catalogue are retained so temporary archive changes lose no tags.
    const next = Object.assign(Object.create(null), tagsByRoom);
    for (const [id, labels] of Object.entries(incoming)) {
      const merged = new Map([...(next[id] || []), ...labels].map(t => [t.toLowerCase(), t]));
      next[id] = normalizeTags([...merged.values()]);
    }
    tagsByRoom = next;
    saveTags();
    rows.forEach(refreshEditor);
    refreshTagFilter();
    filterRooms();
  } catch (error) {
    tagStatus.textContent = error.message;
  } finally {
    tagFile.value = "";
  }
});
document.querySelector("#clear-tags").addEventListener("click", () => {
  if (!confirm("Clear every personal room tag in this browser? Export first if you want to keep them.")) return;
  tagsByRoom = Object.create(null);
  personalTag.value = "";
  saveTags();
  rows.forEach(refreshEditor);
  refreshTagFilter();
  filterRooms();
});
const playerSection = document.querySelector("#player-views");
const playerGrid = document.querySelector("#player-grid");
const playerLighting = document.querySelector("#player-lighting");
const playerCards = new Map();
function syncPlayerCards() {
  if (!playerSection || !playerGrid) return 0;
  let visible = 0;
  for (const row of document.querySelectorAll("tbody tr")) {
    const card = playerCards.get(row.id);
    if (!card) continue;
    card.element.hidden = row.hidden;
    playerGrid.appendChild(card.element);
    if (!row.hidden) visible++;
  }
  playerSection.hidden = mode !== "torch" || visible === 0;
  return visible;
}
function updatePlayerLighting() {
  const lighting = playerLighting.value === "low" ? "low" : "full";
  const label = lighting === "low" ? "Low torch" : "Full torch";
  for (const card of playerCards.values()) {
    card.image.src = card.images[lighting];
    card.photo.href = card.images[lighting];
    card.image.alt = `${card.name} — player view, ${label.toLowerCase()}`;
    card.label.textContent = label;
  }
}
async function loadPlayerViews() {
  if (!playerSection || !playerGrid || !playerLighting) return;
  try {
    const response = await fetch("room-art/views.json", {cache: "no-cache"});
    if (!response.ok) return;
    const metadata = await response.json();
    if (!Array.isArray(metadata.views)) return;
    const roomRows = new Map(rows.filter(row => /^[A-Za-z0-9_]+$/.test(row.id)).map(row => [row.id, row]));
    const pairs = new Map();
    for (const view of metadata.views) {
      if (!view || (view.state !== "after" && view.state !== "player") || !roomRows.has(view.room)) continue;
      const lighting = view.fuel === 100 ? "full" : view.fuel === 8 ? "low" : null;
      // Exact canonical filenames exclude detail comparisons and unsafe paths.
      if (!lighting || view.file !== `images/${view.room}-${view.state}-${lighting}.webp`) continue;
      if (view.context != null && view.context !== "isolated_room") continue;
      const states = pairs.get(view.room) || {after: {}, player: {}};
      const pair = states[view.state];
      const context = view.context === "isolated_room" ? "isolated_room" : "dungeon";
      if (pair.context && pair.context !== context) pair.duplicate = true;
      pair.context = context;
      if (pair[lighting]) pair.duplicate = true;
      const revision = typeof view.sha256 === "string" && /^[a-f0-9]{64}$/.test(view.sha256) ? `?v=${view.sha256.slice(0, 12)}` : "";
      pair[lighting] = `room-art/${view.file}${revision}`;
      pairs.set(view.room, states);
    }
    // The original room-art comparisons are historical. Show the latest
    // matched player captures for the royal interiors in the atlas grid.
    const interiors = new Map([
      ["switchback_ascent", "front"],
      ["skyless_ziggurat", "front"],
      ["hundred_pillars", "front"],
      ["rising_procession", "front"],
      ["pit_planks_room", "shelf"],
      ["keyed_route_threshold", "front"],
      ["jackals_jaw", "front"],
      ["sundered_processional_court", "boat"],
      ["terraced_court", "litter"],
      ["sunwheel_arena", "focus"],
      ["dogleg_climb", "focus"],
      ["pillar_hall", "front"],
      ["pillar_hall_ring", "focus"],
      ["pillar_hall_baffles", "reverse"],
      ["sunken_shrine", "front"],
      ["twin_court_crypt", "focus"],
      ["burial_hall_complex", "front"],
      ["canopic_passage_chicane", "reverse"],
      ["sunken_sun", "focus"],
      ["inner_route_landing", "focus"],
      ["canopic_passage_islands", "reverse"],
      ["canopic_passage", "focus"],
    ]);
    for (const [id, view] of interiors) {
      if (!roomRows.has(id)) continue;
      const base = `royal-interiors/images/${id}/after-${view}`;
      pairs.set(id, {after: {}, player: {full: `${base}-full.webp`, low: `${base}-low.webp`}});
    }
    const completePair = pair => pair.full && pair.low && !pair.duplicate;
    for (const [id, states] of pairs) {
      const after = completePair(states.after) ? states.after : null;
      const images = completePair(states.player) ? states.player : after;
      if (!images) continue;
      const row = roomRows.get(id);
      const element = document.createElement("article");
      element.className = "player-card";
      const photo = document.createElement("a");
      photo.className = "player-photo";
      photo.setAttribute("aria-label", `Open full-size player view of ${row.dataset.name}`);
      const image = document.createElement("img");
      image.width = 1280;
      image.height = 720;
      image.loading = "lazy";
      image.decoding = "async";
      const label = document.createElement("span");
      label.className = "player-photo-label";
      label.setAttribute("aria-hidden", "true");
      photo.append(image, label);
      const body = document.createElement("div");
      body.className = "player-card-body";
      const heading = document.createElement("h3");
      const link = document.createElement("a");
      link.href = `#${id}`;
      link.addEventListener("click", () => showRoom(row));
      link.textContent = row.dataset.name;
      heading.appendChild(link);
      const description = document.createElement("p");
      description.textContent = `${row.dataset.kind} · ${images.context === "isolated_room" ? "Isolated room study" : "Player view"}`;
      body.append(heading, description);
      if (after || interiors.has(id)) {
        const comparison = document.createElement("a");
        comparison.className = "player-compare";
        comparison.href = interiors.has(id) ? `royal-interiors/#${id}` : `room-art/#${id}`;
        comparison.textContent = "Compare art ↗";
        body.appendChild(comparison);
      }
      element.append(photo, body);
      playerCards.set(id, {element, photo, image, label, images, name: row.dataset.name});
    }
    document.querySelector('[data-mode="torch"]').hidden = !playerCards.size;
    updatePlayerLighting();
    filterRooms();
  } catch {
    // Optional photos must not prevent browsing the full inspection atlas.
    playerSection.hidden = true;
  } finally {
    if (mode === "torch" && !playerCards.size) {
      mode = "gallery";
      filterRooms();
    }
  }
}
if (playerLighting) playerLighting.addEventListener("change", updatePlayerLighting);
const ranking = document.querySelector("#ranking");
const gallery = document.querySelector("#inspection-views");
const frequency = document.querySelector("#frequency");
const rankRows = new Map();
let mode = "gallery";
let scope = "all";

function showRoom(row) {
  mode = "gallery";
  if (row.hidden) {
    scope = "all";
    search.value = kind.value = category.value = designTag.value = personalTag.value = "";
  }
  filterRooms();
  row.scrollIntoView({block: "start"});
}

function makeRank(row) {
  const d = row.dataset;
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = "#" + row.id;
  link.textContent = d.name;
  link.addEventListener("click", () => showRoom(row));
  const add = (value, label) => {
    const text = document.createElement("span");
    text.textContent = value;
    text.dataset.label = label;
    item.append(text);
    return text;
  };
  item.append(link);
  add(d.width + " × " + d.depth + " m", "Plan");
  add(d.doors, "Doors");
  add(d.navrise < 0 ? "—" : Number(d.navrise) + " m", "Nav rise");
  const rate = add(d.rate < 0 ? "—" : Number(d.rate) + "%", "Tombs");
  rate.className = "rank-rate";
  const meter = row.querySelector(".meter");
  if (meter) rate.prepend(meter.cloneNode(true));
  add(d.copies < 0 ? "—" : Number(d.copies).toLocaleString("en"), "Placements");
  return item;
}
for (const row of rows) rankRows.set(row, makeRank(row));

function filterRooms() {
  const terms = search.value.toLowerCase().replaceAll("_", " ").trim().split(/\s+/);
  let count = 0;
  for (const row of rows) {
    const p = Number(row.dataset.rate);
    const matchesScope = scope === "all" || (scope === "seen" && p > 0) ||
      (scope === "missed" && p === 0) || (scope === "rare" && p > 0 && p <= 5) ||
      (scope === "unsampled" && p < 0);
    const matchesCategory = category.value === "" || (category.value === "featured" ? row.dataset.category !== "standard" : row.dataset.category === category.value);
    const labels = tagList(row).map(t => t.toLowerCase());
    const query = row.dataset.search + " " + labels.join(" ");
    const matchesDesign = !designTag.value || labelsFor(row).includes(designTag.value);
    const matchesPersonal = !personalTag.value || (personalTag.value === "tagged" && labels.length > 0) ||
      (personalTag.value === "untagged" && labels.length === 0) ||
      (personalTag.value.startsWith("tag:") && labels.includes(personalTag.value.slice(4)));
    row.hidden = !matchesScope || !terms.every(term => query.includes(term)) ||
      (kind.value !== "" && row.dataset.kind !== kind.value) || !matchesCategory || !matchesDesign || !matchesPersonal;
    rankRows.get(row).hidden = row.hidden;
    if (!row.hidden) count++;
  }
  gallery.hidden = mode !== "gallery";
  frequency.hidden = mode !== "usage";
  const playerCount = syncPlayerCards();
  if (mode === "torch") count = playerCount;
  document.querySelector("#count").textContent = mode === "torch" ? count + " player views" : count + " of " + rows.length + " spaces";
  document.querySelector("#empty").hidden = count !== 0;
  for (const button of document.querySelectorAll("[data-mode]")) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  for (const button of document.querySelectorAll("[data-scope]")) button.setAttribute("aria-pressed", button.dataset.scope === scope);
}
function sortRooms() {
  const priority = {relic: 0, treasure: 1, standard: 2};
  const ordered = [...rows].sort((a, b) => {
    const x = a.dataset, y = b.dataset;
    let difference = 0;
    if (sort.value === "reward") difference = priority[x.category] - priority[y.category];
    if (sort.value === "common") difference = y.rate - x.rate;
    if (sort.value === "rare") difference = (x.rate < 0 ? 101 : x.rate) - (y.rate < 0 ? 101 : y.rate);
    if (["area", "copies", "doors", "navrise", "reserve"].includes(sort.value)) difference = y[sort.value] - x[sort.value];
    return difference || x.name.localeCompare(y.name);
  });
  for (const row of ordered) {
    document.querySelector("tbody").appendChild(row);
    ranking.appendChild(rankRows.get(row));
  }
  filterRooms();
}
search.addEventListener("input", filterRooms);
kind.addEventListener("change", filterRooms);
category.addEventListener("change", filterRooms);
designTag.addEventListener("change", filterRooms);
personalTag.addEventListener("change", filterRooms);
sort.addEventListener("change", sortRooms);
// Keep room anchors intact and let reviewers share the exact frequency subset.
function selectView() {
  const view = mode === "usage" ? "frequency" : mode;
  const anchor = view === "gallery" && scope === "all" ? "" : "#" + view + (scope === "all" ? "" : "/" + scope);
  history.replaceState(null, "", location.pathname + location.search + anchor);
  filterRooms();
}
for (const button of document.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => { mode = button.dataset.mode; selectView(); });
}
for (const button of document.querySelectorAll("[data-scope]")) {
  button.addEventListener("click", () => { scope = button.dataset.scope; selectView(); });
}
function followAnchor() {
  const row = document.getElementById(location.hash.slice(1));
  if (row && rankRows.has(row)) return showRoom(row);
  const match = /^#(frequency|gallery|torch)(?:\/(missed|seen|rare|unsampled))?$/.exec(location.hash);
  if (!match) return;
  mode = match[1] === "frequency" ? "usage" : match[1];
  scope = match[2] || "all";
  filterRooms();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", followAnchor);
buildTagEditors();
sortRooms();
followAnchor();

const grid = document.querySelector("#overlay");
const toggle = document.querySelector("#toggle-plan");
function toggleGrid() {
  document.body.classList.toggle("no-plan", !grid.checked);
  toggle.textContent = grid.checked ? "Hide grid & doors" : "Show grid & doors";
}
grid.addEventListener("change", toggleGrid);
toggle.addEventListener("click", () => { grid.checked = !grid.checked; toggleGrid(); });
toggleGrid();

const placementToggle = document.querySelector("#placements-toggle");
const placementViewerToggle = document.querySelector("#toggle-placement-view");
function updatePlacementToggle() {
  document.body.classList.toggle("no-placement-sites", !placementToggle.checked);
  placementViewerToggle.textContent = placementToggle.checked ? "Hide sites" : "Show sites";
}
placementToggle.addEventListener("change", updatePlacementToggle);
placementViewerToggle.addEventListener("click", () => {
  placementToggle.checked = !placementToggle.checked;
  updatePlacementToggle();
});
for (const control of document.querySelectorAll("[data-placement]")) {
  control.addEventListener("change", () => document.body.classList.toggle(
    "no-placement-" + control.dataset.placement, !control.checked));
}
updatePlacementToggle();

const dialog = document.querySelector("#viewer");
const full = document.querySelector("#full-image");
let selection = null;
function showImage(link, review = !panel.hidden) {
  selection = link;
  full.src = link.href;
  const plan = link.querySelector(".plan");
  document.querySelector("#full-frame .plan")?.remove();
  toggle.hidden = !plan;
  if (plan) full.after(plan.cloneNode(true));
  const placementPlan = link.querySelector(".placement-plan");
  document.querySelector("#full-frame .placement-plan")?.remove();
  placementViewerToggle.hidden = !placementPlan;
  if (placementPlan) document.querySelector("#full-frame").append(placementPlan.cloneNode(true));
  full.alt = link.querySelector("img").alt;
  document.querySelector("#view-title").textContent = link.dataset.title;
  document.querySelector("#original").href = link.href;
  showFeedback(link, review);
  if (!dialog.open) dialog.showModal();
  if (review) note.focus();
}
function nextImage(step) {
  const links = Array.from(document.querySelectorAll("tbody tr:not([hidden]) .shot"));
  if (!links.length) return;
  showImage(links[(links.indexOf(selection) + step + links.length) % links.length]);
}
for (const link of document.querySelectorAll(".shot")) {
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || typeof dialog.showModal !== "function") return;
    event.preventDefault();
    showImage(link);
  });
}
document.querySelector("#close").addEventListener("click", () => dialog.close());
document.querySelector("#prev").addEventListener("click", () => nextImage(-1));
document.querySelector("#next").addEventListener("click", () => nextImage(1));
dialog.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.target.matches("textarea, input")) return;
  if (event.key === "ArrowRight") { event.preventDefault(); nextImage(1); }
  if (event.key === "ArrowLeft") { event.preventDefault(); nextImage(-1); }
});
dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });

const panel = document.querySelector("#feedback-panel");
const note = document.querySelector("#feedback-note");
const status = document.querySelector("#feedback-status");
const issue = document.querySelector("#feedback-issue");
const filed = document.querySelector("#feedback-filed");
const storeKey = "gold-rush-room-feedback-v1";
let storageAvailable = true;
let notes;
try { notes = JSON.parse(localStorage.getItem(storeKey) || "{}") || {}; }
catch { notes = {}; storageAvailable = false; }
let activeFeedback = null;

function feedbackKey(link) { return link.closest("tr").id + "/" + link.dataset.view; }
function readNote(link) { return notes[feedbackKey(link)] || {}; }

function updateBadges() {
  for (const row of rows) {
    let count = 0;
    for (const link of row.querySelectorAll(".feedback")) {
      const saved = readNote(link);
      const hasNote = Boolean(saved.text || saved.filed);
      const older = hasNote && saved.capture !== link.dataset.capture;
      const label = older ? "Older feedback" : saved.filed ? "Filed ✓" : saved.text ? "Draft saved" : "Leave feedback";
      link.textContent = label;
      link.classList.toggle("has-note", hasNote);
      if (hasNote) count++;
    }
    let badge = row.querySelector(".feedback-summary");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "dimensions feedback-summary";
      row.querySelector("th").appendChild(badge);
    }
    badge.textContent = count ? `Feedback on ${count} of ${row.querySelectorAll(".feedback").length} views` : "";
    badge.hidden = !count;
  }
}

function syncIssue() {
  const url = new URL(activeFeedback.href);
  const body = url.searchParams.get("body");
  const current = note.value.trim();
  if (current) url.searchParams.set("body", body.replace("### Feedback\n\n\n", () => "### Feedback\n\n" + current + "\n\n"));
  const tooLong = url.href.length > 7000;
  if (tooLong) issue.removeAttribute("href");
  else issue.href = url.href;
  issue.setAttribute("aria-disabled", String(tooLong));
  return tooLong;
}

function showFeedback(link, review) {
  panel.hidden = !review;
  activeFeedback = link.closest(".capture-view").querySelector(".feedback");
  if (!review) return;
  const saved = readNote(activeFeedback);
  const older = Boolean(saved.text || saved.filed) && saved.capture !== activeFeedback.dataset.capture;
  note.value = saved.text || "";
  filed.checked = Boolean(saved.filed) && !older;
  const tooLong = syncIssue();
  status.textContent = tooLong ? "This note is too long to prefill. Shorten it before opening GitHub."
    : older ? "This note refers to an older screenshot. Check it against the current view."
    : saved.filed ? "Marked filed in this browser." : saved.text ? "Draft saved in this browser." : "";
}

function saveFeedback(fromCheckbox) {
  const key = feedbackKey(activeFeedback);
  if (!fromCheckbox) filed.checked = false;
  const content = note.value;
  if (content.trim() || filed.checked) notes[key] = {text: content, filed: filed.checked, capture: activeFeedback.dataset.capture};
  else delete notes[key];
  try { localStorage.setItem(storeKey, JSON.stringify(notes)); storageAvailable = true; }
  catch { storageAvailable = false; }
  const tooLong = syncIssue();
  status.textContent = tooLong ? "This note is too long to prefill. Shorten it before opening GitHub."
    : !storageAvailable ? "This browser could not save your note. Keep this tab open until you submit it."
    : filed.checked ? "Marked filed in this browser." : content.trim() ? "Draft saved in this browser." : "";
  updateBadges();
}
note.addEventListener("input", () => saveFeedback(false));
filed.addEventListener("change", () => saveFeedback(true));
for (const link of document.querySelectorAll(".feedback")) {
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || typeof dialog.showModal !== "function") return;
    event.preventDefault();
    showImage(link.closest(".capture-view").querySelector(".shot"), true);
  });
}
dialog.addEventListener("close", () => { panel.hidden = true; });
updateBadges();
loadPlayerViews();

const artLink = document.createElement('a');
artLink.href = 'references.html';
artLink.textContent = 'Art references';
document.querySelector('.atlas-nav a[download]').before(artLink);

// Fresh, staged native campaign photographs are separate from the fixed
// inspection receipts. A missing or older optional manifest leaves the atlas
// and its filters/placement overlays untouched.
async function loadCampaignEyeViews() {
  try {
    const response = await fetch("player-eye/views.json", {cache: "no-cache"});
    if (!response.ok) return;
    const manifest = await response.json();
    if (!Array.isArray(manifest.views)) return;
    const byRoom = new Map();
    // Some rooms were photographed on multiple seeds. Preserve the original
    // viewpoint order even if later runs were published in another order.
    const order = new Map(manifest.views.map((v, i) => [v?.file, i]));
    const rank = v => order.get(v?.baseline || v?.file) ?? manifest.views.length;
    for (const view of [...manifest.views].sort((a, b) => rank(a) - rank(b))) {
      if (!view || !/^[A-Za-z0-9_-]+$/.test(view.room) ||
          !/^[A-Za-z0-9_-]+\.webp$/.test(view.file) ||
          !/^[a-f0-9]{64}$/.test(view.sha256) || !Number.isInteger(view.seed)) continue;
      const row = document.getElementById(view.room);
      if (!row || row.tagName !== "TR") continue;
      const target = row.querySelector(".interior-views");
      if (!target) continue;
      let block = byRoom.get(view.room);
      if (!block) {
        const section = document.createElement("section");
        section.className = "campaign-eye-views";
        const heading = document.createElement("h3");
        heading.textContent = "In-game views";
        const caption = document.createElement("p");
        caption.textContent = "Native campaign lighting · staged player camera";
        block = document.createElement("div");
        block.className = "interior-grid";
        section.append(heading, caption, block);
        target.append(section);
        byRoom.set(view.room, block);
      }
      const figure = document.createElement("div");
      figure.className = "capture-view";
      figure.dataset.exposure = view.baseline ? view.stage : "original";
      figure.dataset.pose = view.baseline || view.file;
      const link = document.createElement("a");
      link.className = "campaign-eye-shot";
      link.href = `player-eye/${view.file}?v=${view.sha256.slice(0,12)}`;
      link.target = "_blank";
      link.rel = "noopener";
      const image = document.createElement("img");
      image.src = link.href;
      image.width = view.width;
      image.height = view.height;
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = `${row.dataset.name} · ${view.label}`;
      link.append(image);
      const label = document.createElement("div");
      label.className = "capture-label";
      label.textContent = `${view.label} · seed ${view.seed} · rev ${view.revision} · ${Math.round(view.fuel / view.max_fuel * 100)}% torch`;
      figure.append(link, label);
      block.append(figure);
    }
    for (const [id, grid] of byRoom) {
      const cards = Array.from(grid.children);
      if (!cards.some(card => card.dataset.exposure === "full")) continue;
      const controls = document.createElement("div");
      controls.className = "torch-comparison";
      controls.setAttribute("role", "group");
      controls.setAttribute("aria-label", "Torch comparison for " + document.getElementById(id).dataset.name);
      const activate = mode => {
        for (const card of cards) card.hidden = card.dataset.exposure !== mode;
        for (const button of controls.children) {
          button.setAttribute("aria-pressed", String(button.value === mode));
        }
      };
      for (const [mode, label] of [["full", "Full torch"], ["low", "8% torch"], ["original", "Before · full"]]) {
        if (!cards.some(card => card.dataset.exposure === mode)) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.value = mode;
        button.addEventListener("click", () => activate(mode));
        controls.append(button);
      }
      grid.before(controls);
      activate("full");
    }
    const summary = document.getElementById("campaign-eye-summary");
    if (summary && byRoom.size) {
      const images = Array.from(byRoom.values()).reduce((n, block) => n + block.children.length, 0);
      summary.hidden = false;
      summary.textContent = `In-game photography: ${images} native first-person views across ${byRoom.size} of ${rows.length} rooms. Look for “In-game views” below each room's inspection images.`;
    }
  } catch {
    // Optional in-game views must never block the atlas.
  }
}
loadCampaignEyeViews();
