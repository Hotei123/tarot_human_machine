import { analyzeFrame, loadReferences, MIN_INLIERS, waitForOpenCv } from "./matcher.js";

const MANIFEST_URL = "refs/waite-smith/manifest.json";
const CHAT_URL = "/api/chat";
const LM_MODEL = "google/gemma-4-e2b";
const CARD_COUNT = 3;
const POSITIONS = ["Past", "Present", "Future"];
const SUIT_LABELS = {
  major: "Major Arcana",
  wands: "Wands",
  cups: "Cups",
  swords: "Swords",
  pentacles: "Pentacles",
};

const MAJOR_NAMES = [
  "The Fool",
  "The Magician",
  "The High Priestess",
  "The Empress",
  "The Emperor",
  "The Hierophant",
  "The Lovers",
  "The Chariot",
  "Strength",
  "The Hermit",
  "Wheel of Fortune",
  "Justice",
  "The Hanged Man",
  "Death",
  "Temperance",
  "The Devil",
  "The Tower",
  "The Star",
  "The Moon",
  "The Sun",
  "Judgement",
  "The World",
];

const RANK_NAMES = [
  "Ace",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Page",
  "Knight",
  "Queen",
  "King",
];

function toRoman(n) {
  const numerals = [
    [10, "X"],
    [9, "IX"],
    [8, "VIII"],
    [7, "VII"],
    [6, "VI"],
    [5, "V"],
    [4, "IV"],
    [3, "III"],
    [2, "II"],
    [1, "I"],
  ];
  let rest = n;
  let out = "";
  for (const [value, glyph] of numerals) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}

function cardOptionLabel(card) {
  const number = Number((card.id.split("/")[1] ?? "").split("-")[0]);
  if (card.suit === "major") {
    const numeral = number === 0 ? "0" : toRoman(number);
    return `${numeral} · ${MAJOR_NAMES[number] ?? card.name}`;
  }
  const rank = RANK_NAMES[number - 1];
  const suit = SUIT_LABELS[card.suit] ?? card.suit;
  const name = rank ? `${rank} of ${suit}` : card.name;
  return number >= 1 && number <= 14 ? `${toRoman(number)} · ${name}` : name;
}

const $ = (id) => document.getElementById(id);
const video = $("video");
const statusEl = $("status");
const identifyButton = $("identify");
const addReadingButton = $("add-reading");
const summarizeButton = $("summarize");
const clearReadingsButton = $("clear-readings");
const readingStatusEl = $("reading-status");
const readingsEl = $("readings");
const cameraSelect = $("camera-select");
const cameraMessage = $("camera-message");

let referencesReady = false;
let busy = false;
let stream = null;
let deck = [];
const deckById = new Map();
let readingBusy = false;

function setStatus(text) {
  statusEl.textContent = text;
}

function updateButton() {
  identifyButton.disabled = !referencesReady || busy || !stream;
}

function showCameraMessage(text) {
  cameraMessage.textContent = text;
  cameraMessage.hidden = !text;
}

async function startCamera(deviceId) {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  updateButton();

  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraMessage(
      window.isSecureContext
        ? "This browser doesn't support camera access."
        : `Camera access needs a secure page: open http://localhost${location.port ? `:${location.port}` : ""} on this computer, or serve the app over HTTPS.`,
    );
    return;
  }

  const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId
        ? { deviceId: { exact: deviceId }, ...size }
        : { facingMode: { ideal: "environment" }, ...size },
    });
  } catch (err) {
    showCameraMessage(`Couldn't open the camera (${err.name}). You can still use a photo.`);
    return;
  }

  video.srcObject = stream;
  showCameraMessage("");
  updateButton();
  await listCameras(stream.getVideoTracks()[0]?.getSettings().deviceId);
}

async function listCameras(activeId) {
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "videoinput",
  );
  cameraSelect.replaceChildren(
    ...devices.map((d, i) => new Option(d.label || `Camera ${i + 1}`, d.deviceId, false, d.deviceId === activeId)),
  );
  cameraSelect.hidden = devices.length < 2;
}

function drawOutline(ctx, outline, label, color) {
  const lineWidth = Math.max(3, ctx.canvas.width / 300);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();

  const [cx, cy] = outline.reduce(([sx, sy], [x, y]) => [sx + x / 4, sy + y / 4], [0, 0]);
  const radius = lineWidth * 6;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.font = `bold ${radius * 1.2}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, cy);
}

function fillCardSelect(select) {
  const groups = new Map();
  for (const card of deck) {
    if (card.isBack) continue;
    if (!groups.has(card.suit)) groups.set(card.suit, []);
    groups.get(card.suit).push(card);
  }
  const fragment = document.createDocumentFragment();
  fragment.append(new Option("No confident match", ""));
  for (const [suit, cards] of groups) {
    const group = document.createElement("optgroup");
    group.label = SUIT_LABELS[suit] ?? suit;
    for (const card of cards) group.append(new Option(cardOptionLabel(card), card.id));
    fragment.append(group);
  }
  select.replaceChildren(fragment);
}

function describeMatch(slot, card) {
  const ranked = slot.ranked ?? [];
  if (!card) {
    const guess = ranked[0];
    if (guess) return `Closest: ${guess.card.name} (${guess.inliers} points, need ${MIN_INLIERS})`;
    return slot.manualRegion
      ? "No card detected here. Choose it from the list."
      : "Try better lighting, less glare, or moving closer.";
  }
  const match = ranked.find((entry) => entry.card.id === card.id);
  if (slot.best?.card.id === card.id) {
    const runnerUp = ranked.find((entry) => entry.card.id !== card.id);
    return (
      `${slot.best.inliers} matching points` +
      (runnerUp ? ` · next best: ${runnerUp.card.name} (${runnerUp.inliers})` : "")
    );
  }
  return match ? `${match.inliers} matching points · chosen manually` : "Chosen manually";
}

function outlineCenterX(outline) {
  return outline.reduce((sum, [x]) => sum + x, 0) / outline.length;
}

// Same placement as the Past / Present / Future guides on the camera preview.
function guideOutline(width, height, index) {
  const insetX = width * 0.06;
  const insetY = height * 0.08;
  const boxW = width - insetX * 2;
  const boxH = height - insetY * 2;
  const cardH = boxH * 0.6;
  const cardW = cardH * 0.6;
  const gap = boxW * (59 / 5280);
  const x0 = insetX + (boxW - (cardW * CARD_COUNT + gap * (CARD_COUNT - 1))) / 2 + index * (cardW + gap);
  const y0 = insetY + (boxH - cardH) / 2;
  return [
    [x0, y0],
    [x0 + cardW, y0],
    [x0 + cardW, y0 + cardH],
    [x0, y0 + cardH],
  ];
}

function cropRect(source, outline) {
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const x = Math.max(0, Math.min(...xs));
  const y = Math.max(0, Math.min(...ys));
  const w = Math.max(1, Math.min(source.width - x, Math.max(...xs) - x));
  const h = Math.max(1, Math.min(source.height - y, Math.max(...ys) - y));
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 667;
  canvas.getContext("2d").drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// One result for Past, Present, and Future. A position the matcher missed still
// gets the guide rectangle and a dropdown, so it can be chosen by hand.
function slotsForPositions(source, slots) {
  const ordered = [...slots].sort((a, b) => outlineCenterX(a.outline) - outlineCenterX(b.outline));
  if (ordered.length >= CARD_COUNT) return ordered.slice(0, CARD_COUNT);

  const placed = Array(CARD_COUNT).fill(null);
  for (const slot of ordered) {
    const pos = (outlineCenterX(slot.outline) / source.width) * CARD_COUNT;
    const preferred = Math.min(CARD_COUNT - 1, Math.max(0, Math.floor(pos)));
    const free = placed.flatMap((taken, index) => (taken ? [] : [index]));
    if (!free.length) break;
    const index = free.includes(preferred)
      ? preferred
      : free.sort((a, b) => Math.abs(a + 0.5 - pos) - Math.abs(b + 0.5 - pos))[0];
    placed[index] = slot;
  }
  return placed.map((slot, index) => {
    if (slot) return slot;
    const outline = guideOutline(source.width, source.height, index);
    return { outline, ranked: [], best: null, crop: cropRect(source, outline), manualRegion: true };
  });
}

function showIdentity(item, slot, cardId) {
  const card = deckById.get(cardId) ?? null;
  const ranked = card ? slot.ranked?.find((match) => match.card.id === card.id) : null;
  const reversed = Boolean(ranked?.reversed && !card.isBack);
  const img = item.querySelector(".reference");
  const select = item.querySelector(".card-select");

  item.classList.toggle("unmatched", !card);
  select.classList.toggle("is-empty", !card);
  img.classList.toggle("empty", !card);
  img.classList.toggle("reversed", reversed);
  if (card) {
    img.src = card.src;
    img.alt = card.name;
  } else {
    img.removeAttribute("src");
    img.alt = "";
  }
  item.querySelector(".tag").hidden = !reversed;
  item.querySelector(".details").textContent = describeMatch(slot, card);
}

function currentCardIds() {
  return [...$("cards").querySelectorAll(".card-select")].map((select) => select.value);
}

function meaningUrl(cardId) {
  return `images/waite-smith/${cardId}.txt`;
}

function parseUprightMeaning(text) {
  const lines = text.split(/\r?\n/);
  const uprightIdx = lines.findIndex((line) => /^Upright$/i.test(line.trim()));
  if (uprightIdx < 0) return text.trim();
  const reversedIdx = lines.findIndex(
    (line, index) => index > uprightIdx && /^Reversed$/i.test(line.trim()),
  );
  const chunk = lines.slice(uprightIdx + 1, reversedIdx < 0 ? undefined : reversedIdx);
  return chunk.join(" ").replace(/\s+/g, " ").trim();
}

async function loadUprightMeaning(cardId) {
  const response = await fetch(meaningUrl(cardId));
  if (!response.ok) throw new Error(`Missing meaning file for ${cardId}`);
  return parseUprightMeaning(await response.text());
}

async function chatCompletion(messages) {
  const response = await fetch(CHAT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: LM_MODEL,
      temperature: 0.7,
      messages,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || `LM Studio request failed (${response.status})`);
  }
  const text = payload?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("LM Studio returned an empty reading");
  return text;
}

async function loadReadingText(ids) {
  const cards = ids.map((id, index) => {
    const card = deckById.get(id);
    if (!card) throw new Error(`Unknown card: ${id}`);
    return { id, position: POSITIONS[index], name: card.name };
  });
  const meanings = await Promise.all(cards.map((card) => loadUprightMeaning(card.id)));
  const spread = cards
    .map((card, index) => `${card.position} — ${card.name}: ${meanings[index]}`)
    .join("\n");

  return chatCompletion([
    {
      role: "system",
      content:
        "You are an insightful tarot reader. Write one coherent paragraph for a Past-Present-Future spread. Use only the upright meanings provided. Do not mention the words upright or reversed, do not list the cards as bullet points, and do not add a title. Weave past, present, and future into a natural reading.",
    },
    {
      role: "user",
      content: `Create a reading for this spread:\n\n${spread}`,
    },
  ]);
}

function setReadingStatus(text) {
  readingStatusEl.textContent = text;
  readingStatusEl.hidden = !text;
}

function setReadingBusy(isBusy) {
  readingBusy = isBusy;
  addReadingButton.disabled = isBusy;
  summarizeButton.disabled = isBusy;
  clearReadingsButton.disabled = isBusy;
}

function clearReadings() {
  if (readingBusy) return;
  readingsEl.replaceChildren();
  setReadingStatus("");
}

function currentReadingTexts() {
  return [...readingsEl.querySelectorAll(".reading:not(.summary)")]
    .map((el) => el.textContent.trim())
    .filter(Boolean);
}

function appendReading(text, { summary = false } = {}) {
  const block = document.createElement(summary ? "article" : "p");
  block.className = summary ? "reading summary" : "reading";
  if (summary) {
    const heading = document.createElement("h3");
    heading.className = "summary-label";
    heading.textContent = "Summary";
    const body = document.createElement("p");
    body.textContent = text;
    block.append(heading, body);
  } else {
    block.textContent = text;
  }
  if (summary) {
    readingsEl.prepend(block);
  } else {
    readingsEl.append(block);
  }
}

async function summarizeReadingTexts(texts) {
  const listed = texts.map((text, index) => `Reading ${index + 1}:\n${text}`).join("\n\n");
  return chatCompletion([
    {
      role: "system",
      content:
        "You are an insightful tarot reader. Summarize the given readings into one coherent paragraph. Preserve the Past-Present-Future arc. Do not add a title or bullet points.",
    },
    {
      role: "user",
      content: `Summarize these readings:\n\n${listed}`,
    },
  ]);
}

async function addReading() {
  if (readingBusy) return;
  const ids = currentCardIds();
  if (!ids.every(Boolean)) {
    setReadingStatus("Identify all three cards (Past, Present, and Future) before adding a reading.");
    return;
  }

  setReadingBusy(true);
  setReadingStatus("Asking LM Studio for a reading…");
  try {
    appendReading(await loadReadingText(ids));
    setReadingStatus("");
  } catch (err) {
    console.error(err);
    setReadingStatus(`Couldn't load reading: ${err.message}`);
  } finally {
    setReadingBusy(false);
  }
}

async function summarizeReadings() {
  if (readingBusy) return;
  const texts = currentReadingTexts();
  if (!texts.length) {
    setReadingStatus("Add at least one reading before summarizing.");
    return;
  }

  setReadingBusy(true);
  setReadingStatus("Asking LM Studio for a summary…");
  try {
    appendReading(await summarizeReadingTexts(texts), { summary: true });
    setReadingStatus("");
  } catch (err) {
    console.error(err);
    setReadingStatus(`Couldn't summarize: ${err.message}`);
  } finally {
    setReadingBusy(false);
  }
}

function renderResults(source, result) {
  const snapshot = $("snapshot");
  snapshot.width = source.width;
  snapshot.height = source.height;
  const ctx = snapshot.getContext("2d");
  ctx.drawImage(source, 0, 0);

  const template = $("card-template");
  const slots = slotsForPositions(source, result.slots);
  const items = slots.map((slot, i) => {
    const item = template.content.firstElementChild.cloneNode(true);
    const { best } = slot;
    const color = best ? "#5fd38d" : "#f0a84b";
    drawOutline(ctx, slot.outline, String(i + 1), color);

    item.querySelector(".position").textContent = POSITIONS[i];
    item.querySelector(".crop").append(slot.crop);
    const select = item.querySelector(".card-select");
    fillCardSelect(select);
    select.value = best?.card.isBack ? "" : (best?.card.id ?? "");
    showIdentity(item, slot, select.value);
    select.addEventListener("change", () => {
      showIdentity(item, slot, select.value);
    });
    return item;
  });

  $("cards").replaceChildren(...items);
  const found = result.byOutline + result.bySearch;
  const how = [
    result.byOutline && `${result.byOutline} from card outlines`,
    result.bySearch && `${result.bySearch} by searching the whole image`,
  ].filter(Boolean);
  $("results-summary").textContent =
    `Identified ${found} of ${CARD_COUNT} cards in ${(result.elapsedMs / 1000).toFixed(1)} s` +
    (how.length ? ` (${how.join(", ")}).` : ".");
  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function identify(source) {
  if (busy || !referencesReady) return;
  busy = true;
  updateButton();
  setStatus("Matching cards…");
  // Let the status repaint before the synchronous OpenCV work blocks the page.
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
  try {
    const result = analyzeFrame(source, CARD_COUNT);
    renderResults(source, result);
    setStatus("Ready.");
  } catch (err) {
    console.error(err);
    setStatus(`Matching failed: ${err.message}`);
  } finally {
    busy = false;
    updateButton();
  }
}

function captureVideoFrame() {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  // Match the mirrored preview, so the captured frame lines up with the guides.
  ctx.translate(canvas.width, canvas.height);
  ctx.scale(-1, -1);
  ctx.drawImage(video, 0, 0);
  return canvas;
}

async function identifyPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  await identify(canvas);
}

identifyButton.addEventListener("click", () => {
  if (video.videoWidth) identify(captureVideoFrame());
});

addReadingButton.addEventListener("click", () => {
  addReading();
});

summarizeButton.addEventListener("click", () => {
  summarizeReadings();
});

clearReadingsButton.addEventListener("click", () => {
  clearReadings();
});

document.addEventListener("keydown", (event) => {
  if (event.code === "Space" && event.target === document.body) {
    event.preventDefault();
    identifyButton.click();
  }
});

$("photo").addEventListener("change", (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (file) identifyPhoto(file);
});

cameraSelect.addEventListener("change", () => startCamera(cameraSelect.value));

startCamera();

try {
  await waitForOpenCv();
  setStatus("Loading reference cards…");
  const manifest = await loadReferences(MANIFEST_URL, (done, total) =>
    setStatus(`Loading reference cards (${done}/${total})…`),
  );
  deck = manifest.cards;
  deckById.clear();
  for (const card of deck) deckById.set(card.id, card);
  referencesReady = true;
  setStatus("Ready.");
  updateButton();
} catch (err) {
  console.error(err);
  setStatus(`Startup failed: ${err.message}`);
}
