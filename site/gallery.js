"use strict";
const rows = Array.from(document.querySelectorAll("tbody tr"));
const search = document.querySelector("#search");
const kind = document.querySelector("#kind");
const category = document.querySelector("#category");
const sort = document.querySelector("#sort");
const playerSection = document.querySelector("#player-views");
const playerGrid = document.querySelector("#player-grid");
const playerLighting = document.querySelector("#player-lighting");
const playerCards = new Map();
function syncPlayerCards() {
  if (!playerSection || !playerGrid) return;
  let visible = 0;
  for (const row of document.querySelectorAll("tbody tr")) {
    const card = playerCards.get(row.id);
    if (!card) continue;
    card.element.hidden = row.hidden;
    playerGrid.appendChild(card.element);
    if (!row.hidden) visible++;
  }
  playerSection.hidden = visible === 0;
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
    updatePlayerLighting();
    filterRooms();
  } catch {
    // Optional photos must not prevent browsing the full inspection atlas.
    playerSection.hidden = true;
  }
}
if (playerLighting) playerLighting.addEventListener("change", updatePlayerLighting);
function filterRooms() {
  const terms = search.value.toLowerCase().replaceAll("_", " ").trim().split(/\s+/);
  let count = 0;
  for (const row of rows) {
    const matchesCategory = category.value === "" || (category.value === "featured" ? row.dataset.category !== "standard" : row.dataset.category === category.value);
    row.hidden = !terms.every(term => row.dataset.search.includes(term)) || (kind.value !== "" && row.dataset.kind !== kind.value) || !matchesCategory;
    if (!row.hidden) count++;
  }
  document.querySelector("#count").textContent = `${count} of ${rows.length} spaces`;
  document.querySelector("#empty").hidden = count !== 0;
  syncPlayerCards();
}
search.addEventListener("input", filterRooms);
kind.addEventListener("change", filterRooms);
category.addEventListener("change", filterRooms);
sort.addEventListener("change", () => {
  const priority = {relic: 0, treasure: 1, standard: 2};
  const ordered = [...rows].sort((a, b) => {
    let difference = 0;
    if (sort.value === "reward") difference = priority[a.dataset.category] - priority[b.dataset.category];
    if (sort.value === "area") difference = Number(b.dataset.area) - Number(a.dataset.area);
    return difference || a.dataset.name.localeCompare(b.dataset.name);
  });
  for (const row of ordered) document.querySelector("tbody").appendChild(row);
  syncPlayerCards();
});
const dialog = document.querySelector("#viewer");
const full = document.querySelector("#full-image");
let selection = null;
function showImage(link, review = !panel.hidden) {
  selection = link;
  full.src = link.href;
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
    badge.textContent = count ? `Feedback on ${count} of 3 views` : "";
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
  activeFeedback = link.closest("td").querySelector(".feedback");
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
    showImage(link.closest("td").querySelector(".shot"), true);
  });
}
dialog.addEventListener("close", () => { panel.hidden = true; });
updateBadges();
loadPlayerViews();

const artLink = document.createElement('a');
artLink.href = 'references.html';
artLink.textContent = 'Art references';
document.querySelector('.atlas-nav a[download]').before(artLink);
