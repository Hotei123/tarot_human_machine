import { analyzeFrame, loadReferences, MIN_INLIERS, waitForOpenCv } from "./matcher.js";
import { downloadPdf } from "./pdf.js";

const { t, getLang, onLangChange } = window.tarotI18n;

const MANIFEST_URL = "refs/waite-smith/manifest.json";
const CHAT_URL = "/api/chat";
const LM_MODEL = "google/gemma-4-e2b";
const CARD_COUNT = 3;
const POSITION_KEYS = ["past", "present", "future"];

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

function cardNumber(card) {
  return Number((card.id.split("/")[1] ?? "").split("-")[0]);
}

function displayName(card) {
  if (card.isBack) return t(card.id === "back/cover-rare" ? "card.backRare" : "card.back");
  const number = cardNumber(card);
  if (card.suit === "major") return t(`major.${number}`);
  return t("card.of", { rank: t(`rank.${number}`), suit: t(`suit.${card.suit}`) });
}

function cardOptionLabel(card) {
  const number = cardNumber(card);
  const name = displayName(card);
  if (card.suit === "major") {
    const numeral = number === 0 ? "0" : toRoman(number);
    return `${numeral} · ${name}`;
  }
  return number >= 1 && number <= 14 ? `${toRoman(number)} · ${name}` : name;
}

function pointsPhrase(n) {
  return t(n === 1 ? "match.points.one" : "match.points.many", { n });
}

const $ = (id) => document.getElementById(id);
const video = $("video");
const statusEl = $("status");
const identifyButton = $("identify");
const addReadingButton = $("add-reading");
const summarizeButton = $("summarize");
const exportPdfButton = $("export-pdf");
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
let videoDevices = [];
let activeCameraId = null;
let lastResult = null;
const slotByItem = new WeakMap();
let statusRender = () => t("status.loadingOpenCv");
let cameraRender = () => "";
let readingRender = () => "";

function setStatus(render) {
  statusRender = typeof render === "function" ? render : () => render;
  statusEl.textContent = statusRender();
}

function updateButton() {
  identifyButton.disabled = !referencesReady || busy || !stream;
}

function showCameraMessage(render) {
  cameraRender = !render ? () => "" : typeof render === "function" ? render : () => render;
  const text = cameraRender();
  cameraMessage.textContent = text;
  cameraMessage.hidden = !text;
}

async function startCamera(deviceId) {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  updateButton();

  if (!navigator.mediaDevices?.getUserMedia) {
    const url = `http://localhost${location.port ? `:${location.port}` : ""}`;
    showCameraMessage(() =>
      window.isSecureContext ? t("camera.unsupported") : t("camera.insecure", { url }),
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
    showCameraMessage(() => t("camera.failed", { name: err.name }));
    return;
  }

  video.srcObject = stream;
  showCameraMessage("");
  updateButton();
  await listCameras(stream.getVideoTracks()[0]?.getSettings().deviceId);
}

function renderCameraSelect() {
  cameraSelect.replaceChildren(
    ...videoDevices.map(
      (device, index) =>
        new Option(
          device.label || t("camera.fallback", { n: index + 1 }),
          device.deviceId,
          false,
          device.deviceId === activeCameraId,
        ),
    ),
  );
  cameraSelect.hidden = videoDevices.length < 2;
}

async function listCameras(activeId) {
  activeCameraId = activeId;
  videoDevices = (await navigator.mediaDevices.enumerateDevices()).filter(
    (device) => device.kind === "videoinput",
  );
  renderCameraSelect();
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
  fragment.append(new Option(t("noMatch"), ""));
  for (const [suit, cards] of groups) {
    const group = document.createElement("optgroup");
    group.label = t(`suit.${suit}`);
    for (const card of cards) group.append(new Option(cardOptionLabel(card), card.id));
    fragment.append(group);
  }
  select.replaceChildren(fragment);
}

function describeMatch(slot, card) {
  const ranked = slot.ranked ?? [];
  if (!card) {
    const guess = ranked[0];
    if (guess) {
      return t("match.closest", {
        name: displayName(guess.card),
        points: pointsPhrase(guess.inliers),
        min: MIN_INLIERS,
      });
    }
    return slot.manualRegion ? t("match.noneDetected") : t("match.tryAgain");
  }
  const match = ranked.find((entry) => entry.card.id === card.id);
  if (slot.best?.card.id === card.id) {
    const runnerUp = ranked.find((entry) => entry.card.id !== card.id);
    const points = pointsPhrase(slot.best.inliers);
    return points + (runnerUp
      ? t("match.next", { name: displayName(runnerUp.card), points: pointsPhrase(runnerUp.inliers) })
      : "");
  }
  return match ? t("match.manualWithPoints", { points: pointsPhrase(match.inliers) }) : t("match.manual");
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
    img.alt = displayName(card);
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
  if (!response.ok) throw new Error(t("error.missingMeaning", { id: cardId }));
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
    throw new Error(payload?.error?.message || t("error.lmFailed", { status: response.status }));
  }
  const text = payload?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(t("error.lmEmpty"));
  return text;
}

async function loadReadingText(ids) {
  const cards = ids.map((id, index) => {
    const card = deckById.get(id);
    if (!card) throw new Error(t("error.unknownCard", { id }));
    return { id, position: t(`position.${POSITION_KEYS[index]}`), name: displayName(card) };
  });
  const meanings = await Promise.all(cards.map((card) => loadUprightMeaning(card.id)));
  const spread = cards
    .map((card, index) => `${card.position} — ${card.name}: ${meanings[index]}`)
    .join("\n");

  return chatCompletion([
    { role: "system", content: t("prompt.reading") },
    { role: "user", content: t("prompt.readingUser", { spread }) },
  ]);
}

function setReadingStatus(render) {
  readingRender = !render ? () => "" : typeof render === "function" ? render : () => render;
  const text = readingRender();
  readingStatusEl.textContent = text;
  readingStatusEl.hidden = !text;
}

function setReadingBusy(isBusy) {
  readingBusy = isBusy;
  addReadingButton.disabled = isBusy;
  summarizeButton.disabled = isBusy;
  exportPdfButton.disabled = isBusy;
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
    heading.textContent = t("summary");
    const body = document.createElement("p");
    body.textContent = text;
    block.append(heading, body);
  } else {
    block.textContent = text;
    block.dataset.spread = JSON.stringify(spreadSnapshot());
  }
  if (summary) {
    readingsEl.prepend(block);
  } else {
    readingsEl.append(block);
  }
}

function spreadSnapshot() {
  return [...$("cards").children].map((item, index) => ({
    position: POSITION_KEYS[index],
    id: item.querySelector(".card-select").value,
    reversed: !item.querySelector(".tag").hidden,
  }));
}

function formatSpread(raw) {
  let spread;
  try {
    spread = JSON.parse(raw || "null");
  } catch {
    return [];
  }
  if (!Array.isArray(spread)) return [];
  return spread.flatMap((slot) => {
    if (!slot || typeof slot.position !== "string") return [];
    const card = deckById.get(slot.id);
    const name = card ? displayName(card) : t("noMatch");
    return [
      {
        label: t(`position.${slot.position}`),
        value: card && slot.reversed ? `${name} (${t("reversed")})` : name,
      },
    ];
  });
}

function pdfStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function exportReadingsPdf() {
  if (readingBusy) return;
  const blocks = [];
  let readingNumber = 0;
  let readingsHeading = false;
  for (const node of readingsEl.querySelectorAll(".reading")) {
    const summary = node.classList.contains("summary");
    const text = (summary ? node.querySelector("p")?.textContent : node.textContent)?.trim() ?? "";
    if (!text) continue;
    if (summary) {
      blocks.push({ type: "heading", text: t("summary") });
      blocks.push({ type: "paragraph", text });
      continue;
    }
    if (!readingsHeading) {
      blocks.push({ type: "heading", text: t("pdf.readings") });
      readingsHeading = true;
    }
    readingNumber += 1;
    blocks.push({ type: "subheading", text: t("pdf.reading", { n: readingNumber }) });
    for (const line of formatSpread(node.dataset.spread)) {
      blocks.push({ type: "pair", label: line.label, value: line.value });
    }
    blocks.push({ type: "paragraph", text });
  }
  if (!blocks.length) {
    setReadingStatus(() => t("pdf.needReading"));
    return;
  }
  const date = new Date().toLocaleString(getLang(), { dateStyle: "long", timeStyle: "short" });
  try {
    downloadPdf(
      `tarot-${pdfStamp()}.pdf`,
      [
        { type: "title", text: t("pdf.title") },
        { type: "meta", text: t("pdf.generated", { date }) },
        ...blocks,
      ],
      { title: t("pdf.title") },
    );
    setReadingStatus("");
  } catch (err) {
    console.error(err);
    setReadingStatus(() => t("pdf.failed", { message: err.message }));
  }
}

async function summarizeReadingTexts(texts) {
  const listed = texts
    .map((text, index) => `${t("prompt.readingLabel", { n: index + 1 })}:\n${text}`)
    .join("\n\n");
  return chatCompletion([
    { role: "system", content: t("prompt.summary") },
    { role: "user", content: t("prompt.summaryUser", { listed }) },
  ]);
}

async function addReading() {
  if (readingBusy) return;
  const ids = currentCardIds();
  if (!ids.every(Boolean)) {
    setReadingStatus(() => t("reading.needCards"));
    return;
  }

  setReadingBusy(true);
  setReadingStatus(() => t("reading.asking"));
  try {
    appendReading(await loadReadingText(ids));
    setReadingStatus("");
  } catch (err) {
    console.error(err);
    setReadingStatus(() => t("reading.failed", { message: err.message }));
  } finally {
    setReadingBusy(false);
  }
}

async function summarizeReadings() {
  if (readingBusy) return;
  const texts = currentReadingTexts();
  if (!texts.length) {
    setReadingStatus(() => t("reading.needOne"));
    return;
  }

  setReadingBusy(true);
  setReadingStatus(() => t("reading.askingSummary"));
  try {
    appendReading(await summarizeReadingTexts(texts), { summary: true });
    setReadingStatus("");
  } catch (err) {
    console.error(err);
    setReadingStatus(() => t("reading.summaryFailed", { message: err.message }));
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

    const position = item.querySelector(".position");
    position.dataset.i18n = `position.${POSITION_KEYS[i]}`;
    position.textContent = t(position.dataset.i18n);
    slotByItem.set(item, slot);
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
  lastResult = result;
  $("results-summary").textContent = summaryText(result);
  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function identify(source) {
  if (busy || !referencesReady) return;
  busy = true;
  updateButton();
  setStatus(() => t("status.matching"));
  // Let the status repaint before the synchronous OpenCV work blocks the page.
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
  try {
    const result = analyzeFrame(source, CARD_COUNT);
    renderResults(source, result);
    setStatus(() => t("status.ready"));
  } catch (err) {
    console.error(err);
    setStatus(() => t("status.matchFailed", { message: err.message }));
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

exportPdfButton.addEventListener("click", () => {
  exportReadingsPdf();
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

function summaryText(result) {
  const found = result.byOutline + result.bySearch;
  const how = [
    result.byOutline && t("summary.outline", { n: result.byOutline }),
    result.bySearch && t("summary.search", { n: result.bySearch }),
  ].filter(Boolean);
  const seconds = (result.elapsedMs / 1000).toLocaleString(getLang(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const base = t("summary.found", { found, total: CARD_COUNT, seconds });
  return how.length ? `${base} (${how.join(", ")}).` : `${base}.`;
}

function refreshLanguage() {
  const statusText = statusRender();
  statusEl.textContent = statusText;
  const cameraText = cameraRender();
  cameraMessage.textContent = cameraText;
  cameraMessage.hidden = !cameraText;
  const readingText = readingRender();
  readingStatusEl.textContent = readingText;
  readingStatusEl.hidden = !readingText;
  renderCameraSelect();
  if (!lastResult) return;
  for (const item of $("cards").children) {
    const select = item.querySelector(".card-select");
    const value = select.value;
    fillCardSelect(select);
    select.value = value;
    showIdentity(item, slotByItem.get(item), select.value);
  }
  $("results-summary").textContent = summaryText(lastResult);
  for (const heading of readingsEl.querySelectorAll(".summary-label")) {
    heading.textContent = t("summary");
  }
}

onLangChange(refreshLanguage);

if (location.protocol === "file:") {
  setStatus(() => t("status.fileProtocol"));
} else {
  setStatus(() => t("status.loadingOpenCv"));
  startCamera();

  try {
    await waitForOpenCv();
    setStatus(() => t("status.loadingRefs"));
    const manifest = await loadReferences(MANIFEST_URL, (done, total) =>
      setStatus(() => t("status.loadingRefsProgress", { done, total })),
    );
    deck = manifest.cards;
    deckById.clear();
    for (const card of deck) deckById.set(card.id, card);
    referencesReady = true;
    setStatus(() => t("status.ready"));
    updateButton();
  } catch (err) {
    console.error(err);
    setStatus(() => t("status.startupFailed", { message: err.message }));
  }
}
