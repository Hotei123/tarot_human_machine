import { analyzeFrame, loadReferences, MIN_INLIERS, waitForOpenCv } from "./matcher.js";

const MANIFEST_URL = "refs/waite-smith/manifest.json";
const CARD_COUNT = 3;
const POSITIONS = ["Past", "Present", "Future"];

const $ = (id) => document.getElementById(id);
const video = $("video");
const statusEl = $("status");
const identifyButton = $("identify");
const cameraSelect = $("camera-select");
const cameraMessage = $("camera-message");

let referencesReady = false;
let busy = false;
let stream = null;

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

function renderResults(source, result) {
  const snapshot = $("snapshot");
  snapshot.width = source.width;
  snapshot.height = source.height;
  const ctx = snapshot.getContext("2d");
  ctx.drawImage(source, 0, 0);

  const template = $("card-template");
  const items = result.slots.map((slot, i) => {
    const item = template.content.firstElementChild.cloneNode(true);
    const { best } = slot;
    const color = best ? "#5fd38d" : "#f0a84b";
    drawOutline(ctx, slot.outline, String(i + 1), color);

    item.querySelector(".position").textContent =
      result.slots.length === CARD_COUNT ? POSITIONS[i] : `Card ${i + 1}`;
    item.querySelector(".crop").append(slot.crop);
    const img = item.querySelector(".reference");
    const name = item.querySelector(".name");
    const details = item.querySelector(".details");

    if (best) {
      img.src = best.card.src;
      img.alt = best.card.name;
      img.classList.toggle("reversed", best.reversed);
      name.textContent = best.card.name;
      if (best.reversed && !best.card.isBack) {
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = "Reversed";
        name.append(tag);
      }
      const runnerUp = slot.ranked.find((m) => m.card.id !== best.card.id);
      details.textContent =
        `${best.inliers} matching points` +
        (runnerUp ? ` · next best: ${runnerUp.card.name} (${runnerUp.inliers})` : "");
    } else {
      item.classList.add("unmatched");
      img.classList.add("empty");
      name.textContent = "No confident match";
      const guess = slot.ranked[0];
      details.textContent = guess
        ? `Closest: ${guess.card.name} (${guess.inliers} points, need ${MIN_INLIERS})`
        : "Try better lighting, less glare, or moving closer.";
    }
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
  await loadReferences(MANIFEST_URL, (done, total) =>
    setStatus(`Loading reference cards (${done}/${total})…`),
  );
  referencesReady = true;
  setStatus("Ready.");
  updateButton();
} catch (err) {
  console.error(err);
  setStatus(`Startup failed: ${err.message}`);
}
