/* global cv */

// Must stay in sync with the size produced by tools/build_refs.py.
const REF_WIDTH = 400;
const REF_HEIGHT = 667;
// Physical cards have a white border that the reference scans don't.
const WARP_MARGIN = 1.1;
const WARP_WIDTH = Math.round(REF_WIDTH * WARP_MARGIN);
const WARP_HEIGHT = Math.round(REF_HEIGHT * WARP_MARGIN);

const REF_FEATURES = 500;
const CARD_FEATURES = 800;
const FRAME_FEATURES = 2500;
const FRAME_MAX_DIM = 1600;
const DETECT_MAX_DIM = 1000;
const MAX_CANDIDATE_QUADS = 5;

const THUMB_WIDTH = 16;
const THUMB_HEIGHT = 27;
const PREFILTER_COUNT = 16;

const RATIO_TEST = 0.75;
const RANSAC_THRESHOLD = 5;
const HOMOGRAPHY_CANDIDATES = 8;

export const MIN_INLIERS = 15;

const state = {
  refs: [],
  refOrb: null,
  cardOrb: null,
  frameOrb: null,
  bf: null,
  // All reference descriptors stacked, for searching a whole frame at once.
  allDescriptors: null,
  rowToRef: null,
  rowToPoint: null,
};

export async function waitForOpenCv() {
  if (typeof cv === "undefined") throw new Error("OpenCV.js failed to load");
  if (cv.Mat) return;
  if (cv instanceof Promise) {
    window.cv = await cv;
    return;
  }
  await new Promise((resolve) => {
    cv.onRuntimeInitialized = resolve;
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function computeFeatures(orb, gray, mask) {
  const keypoints = new cv.KeyPointVector();
  const descriptors = new cv.Mat();
  const noMask = mask ? null : new cv.Mat();
  orb.detectAndCompute(gray, mask ?? noMask, keypoints, descriptors);
  const points = new Float32Array(keypoints.size() * 2);
  for (let i = 0; i < keypoints.size(); i++) {
    const { pt } = keypoints.get(i);
    points[2 * i] = pt.x;
    points[2 * i + 1] = pt.y;
  }
  keypoints.delete();
  noMask?.delete();
  return { points, descriptors };
}

function toGray(rgba) {
  const gray = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  return gray;
}

// Tiny colour thumbnail, normalised per channel so lighting and colour casts matter less.
function thumbnail(rgba, rect) {
  const roi = rect ? rgba.roi(rect) : rgba;
  const small = new cv.Mat();
  cv.resize(roi, small, new cv.Size(THUMB_WIDTH, THUMB_HEIGHT), 0, 0, cv.INTER_AREA);
  if (rect) roi.delete();

  const pixels = THUMB_WIDTH * THUMB_HEIGHT;
  const vec = new Float32Array(pixels * 3);
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let p = 0; p < pixels; p++) mean += small.data[p * 4 + c] / pixels;
    for (let p = 0; p < pixels; p++) vec[p * 3 + c] = small.data[p * 4 + c] - mean;
  }
  small.delete();
  const norm = Math.hypot(...vec) || 1;
  return vec.map((v) => v / norm);
}

function rotateThumbnail(vec) {
  const out = new Float32Array(vec.length);
  const pixels = vec.length / 3;
  for (let p = 0; p < pixels; p++) {
    for (let c = 0; c < 3; c++) out[p * 3 + c] = vec[(pixels - 1 - p) * 3 + c];
  }
  return out;
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function stackDescriptors(refs) {
  const total = refs.reduce((n, r) => n + r.descriptors.rows, 0);
  const all = new cv.Mat(total, 32, cv.CV_8U);
  const rowToRef = new Int32Array(total);
  const rowToPoint = new Int32Array(total);
  let row = 0;
  refs.forEach((ref, refIndex) => {
    all.data.set(ref.descriptors.data, row * 32);
    for (let i = 0; i < ref.descriptors.rows; i++, row++) {
      rowToRef[row] = refIndex;
      rowToPoint[row] = i;
    }
  });
  return { all, rowToRef, rowToPoint };
}

export async function loadReferences(manifestUrl, onProgress) {
  const manifest = await (await fetch(manifestUrl)).json();
  state.refOrb = new cv.ORB(REF_FEATURES);
  state.cardOrb = new cv.ORB(CARD_FEATURES);
  state.frameOrb = new cv.ORB(FRAME_FEATURES);
  state.bf = new cv.BFMatcher(cv.NORM_HAMMING, false);

  const images = await Promise.all(manifest.cards.map((card) => loadImage(card.src)));
  for (const [i, img] of images.entries()) {
    const rgba = cv.imread(img);
    const gray = toGray(rgba);
    const thumb = thumbnail(rgba);
    state.refs.push({
      card: manifest.cards[i],
      width: img.naturalWidth,
      height: img.naturalHeight,
      thumb,
      thumbReversed: rotateThumbnail(thumb),
      ...computeFeatures(state.refOrb, gray),
    });
    rgba.delete();
    gray.delete();
    onProgress?.(i + 1, images.length);
    if (i % 8 === 7) await new Promise((resolve) => setTimeout(resolve));
  }

  const stacked = stackDescriptors(state.refs);
  state.allDescriptors = stacked.all;
  state.rowToRef = stacked.rowToRef;
  state.rowToPoint = stacked.rowToPoint;
  return manifest;
}

// ---------- geometry helpers ----------

function project(h, [x, y]) {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

function signedArea(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

function isConvex(poly) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    const [cx, cy] = poly[(i + 2) % poly.length];
    const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (cross === 0) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

function centroid(poly) {
  const n = poly.length;
  return poly.reduce(([sx, sy], [x, y]) => [sx + x / n, sy + y / n], [0, 0]);
}

function containsPoint(poly, [px, py]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const dist = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

// Clockwise from the top-left, rotated so the first edge is a short side
// (i.e. the card is treated as portrait; upright vs. reversed is decided later).
function orderCorners(pts) {
  const [cx, cy] = centroid(pts);
  const sorted = [...pts].sort(
    (a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx),
  );
  let start = 0;
  sorted.forEach((p, i) => {
    if (p[0] + p[1] < sorted[start][0] + sorted[start][1]) start = i;
  });
  let ordered = [...sorted.slice(start), ...sorted.slice(0, start)];
  if (dist(ordered[0], ordered[1]) > dist(ordered[1], ordered[2])) {
    ordered = [...ordered.slice(1), ordered[0]];
  }
  return ordered;
}

function rotatedRectPoints({ center, size, angle }) {
  const a = (angle * Math.PI) / 180;
  const cos = Math.cos(a) / 2;
  const sin = Math.sin(a) / 2;
  const { width: w, height: h } = size;
  return [
    [center.x - w * cos + h * sin, center.y - w * sin - h * cos],
    [center.x + w * cos + h * sin, center.y + w * sin - h * cos],
    [center.x + w * cos - h * sin, center.y + w * sin + h * cos],
    [center.x - w * cos - h * sin, center.y - w * sin + h * cos],
  ];
}

// ---------- card outline detection ----------

function quadsFromBinary(binary, minArea, maxArea) {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(binary, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  const quads = [];

  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);
    if (area < minArea || area > maxArea) {
      contour.delete();
      continue;
    }

    const hull = new cv.Mat();
    const approx = new cv.Mat();
    cv.convexHull(contour, hull, false, true);
    cv.approxPolyDP(hull, approx, 0.02 * cv.arcLength(hull, true), true);

    let pts = null;
    if (approx.rows === 4) {
      pts = [0, 1, 2, 3].map((k) => [approx.data32S[2 * k], approx.data32S[2 * k + 1]]);
    } else {
      const rect = cv.minAreaRect(contour);
      if (area / (rect.size.width * rect.size.height) > 0.85) pts = rotatedRectPoints(rect);
    }
    hull.delete();
    approx.delete();
    contour.delete();
    if (!pts) continue;

    const quad = orderCorners(pts);
    const shortSide = (dist(quad[0], quad[1]) + dist(quad[2], quad[3])) / 2;
    const longSide = (dist(quad[1], quad[2]) + dist(quad[3], quad[0])) / 2;
    const aspect = longSide / shortSide;
    const fill = area / Math.abs(signedArea(quad));
    if (aspect > 1.45 && aspect < 2.1 && fill > 0.8) quads.push({ quad, area });
  }

  contours.delete();
  hierarchy.delete();
  return quads;
}

function addNonOverlapping(found, candidates) {
  for (const candidate of candidates) {
    const overlaps = found.some(
      (f) =>
        containsPoint(f.quad, centroid(candidate.quad)) ||
        containsPoint(candidate.quad, centroid(f.quad)),
    );
    if (!overlaps) found.push(candidate);
  }
}

export function detectCardQuads(frame, maxCount = MAX_CANDIDATE_QUADS) {
  const scale = Math.min(1, DETECT_MAX_DIM / Math.max(frame.cols, frame.rows));
  const small = new cv.Mat();
  cv.resize(frame, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);

  const frameArea = small.cols * small.rows;
  const minArea = 0.01 * frameArea;
  const maxArea = 0.5 * frameArea;
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));
  const found = [];

  // Pass 1: "whiteness" (darkest channel), so white borders stand out even on
  // bright but coloured surfaces like wood.
  const channels = new cv.MatVector();
  cv.split(small, channels);
  const whiteness = new cv.Mat();
  const [r, g, b] = [0, 1, 2].map((i) => channels.get(i));
  cv.min(r, g, whiteness);
  cv.min(whiteness, b, whiteness);
  [r, g, b].forEach((m) => m.delete());
  channels.delete();

  const gray = toGray(small);
  const binary = new cv.Mat();
  for (const source of [whiteness, gray]) {
    cv.GaussianBlur(source, source, new cv.Size(5, 5), 0);
    cv.threshold(source, binary, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    cv.morphologyEx(binary, binary, cv.MORPH_CLOSE, kernel);
    addNonOverlapping(found, quadsFromBinary(binary, minArea, maxArea));
  }

  // Pass 3: edges, for surfaces too light for thresholding.
  const edges = new cv.Mat();
  cv.Canny(gray, edges, 30, 100);
  cv.dilate(edges, edges, kernel);
  addNonOverlapping(found, quadsFromBinary(edges, minArea, maxArea));

  [small, whiteness, gray, binary, edges, kernel].forEach((m) => m.delete());

  return found
    .sort((a, b) => b.area - a.area)
    .slice(0, maxCount)
    .map(({ quad }) => quad.map(([x, y]) => [x / scale, y / scale]));
}

// ---------- identification ----------

function verify(ref, src, dst, queryWidth, queryHeight) {
  const count = src.length / 2;
  if (count < 8) return null;
  const srcMat = cv.matFromArray(count, 1, cv.CV_32FC2, src);
  const dstMat = cv.matFromArray(count, 1, cv.CV_32FC2, dst);
  const mask = new cv.Mat();
  const H = cv.findHomography(srcMat, dstMat, cv.RANSAC, RANSAC_THRESHOLD, mask);
  const h = H.empty() ? null : Array.from(H.data64F);
  const inliers = h ? cv.countNonZero(mask) : 0;
  srcMat.delete();
  dstMat.delete();
  mask.delete();
  H.delete();
  if (!h) return null;

  const corners = rectQuad(ref.width, ref.height).map((p) => project(h, p));
  // Reject mirrored, twisted or implausibly small projections.
  const area = signedArea(corners);
  if (area <= 0 || !isConvex(corners) || area < 0.01 * queryWidth * queryHeight) return null;
  return { card: ref.card, inliers, corners };
}

// Moves a match's corners into frame coordinates and decides its orientation there:
// a card is reversed when its printed top edge sits below its bottom edge.
function placeMatch(match, toFrame) {
  const corners = match.corners.map(toFrame);
  const top = centroid(corners.slice(0, 2));
  const bottom = centroid(corners.slice(2));
  return { ...match, corners, reversed: bottom[1] < top[1] };
}

function perspectiveMap(fromQuad, toQuad) {
  const src = cv.matFromArray(4, 1, cv.CV_32FC2, fromQuad.flat());
  const dst = cv.matFromArray(4, 1, cv.CV_32FC2, toQuad.flat());
  const M = cv.getPerspectiveTransform(src, dst);
  const h = Array.from(M.data64F);
  [src, dst, M].forEach((m) => m.delete());
  return (p) => project(h, p);
}

function matchToRef(query, ref) {
  if (query.descriptors.rows < 2 || ref.descriptors.rows < 2) return null;
  const knn = new cv.DMatchVectorVector();
  state.bf.knnMatch(query.descriptors, ref.descriptors, knn, 2);
  const src = [];
  const dst = [];
  for (let i = 0; i < knn.size(); i++) {
    const pair = knn.get(i);
    if (pair.size() === 2) {
      const best = pair.get(0);
      if (best.distance < RATIO_TEST * pair.get(1).distance) {
        src.push(ref.points[2 * best.trainIdx], ref.points[2 * best.trainIdx + 1]);
        dst.push(query.points[2 * best.queryIdx], query.points[2 * best.queryIdx + 1]);
      }
    }
    pair.delete();
  }
  knn.delete();
  return { ref, src, dst };
}

function rankRefs(query, refs, width, height) {
  return refs
    .map((ref) => matchToRef(query, ref))
    .filter(Boolean)
    .sort((a, b) => b.src.length - a.src.length)
    .slice(0, HOMOGRAPHY_CANDIDATES)
    .map(({ ref, src, dst }) => verify(ref, src, dst, width, height))
    .filter(Boolean)
    .sort((a, b) => b.inliers - a.inliers);
}

// Identifies a card that has already been straightened to WARP_WIDTH x WARP_HEIGHT.
function identifyWarped(warped) {
  const inner = new cv.Rect(
    Math.round((WARP_WIDTH - REF_WIDTH) / 2),
    Math.round((WARP_HEIGHT - REF_HEIGHT) / 2),
    REF_WIDTH,
    REF_HEIGHT,
  );
  const thumb = thumbnail(warped, inner);
  const byLook = state.refs
    .map((ref) => ({ ref, score: Math.max(dot(thumb, ref.thumb), dot(thumb, ref.thumbReversed)) }))
    .sort((a, b) => b.score - a.score)
    .map(({ ref }) => ref);

  const gray = toGray(warped);
  const query = computeFeatures(state.cardOrb, gray);
  gray.delete();

  // Cards the thumbnail misjudges are still picked up by the whole-frame search.
  const ranked = rankRefs(query, byLook.slice(0, PREFILTER_COUNT), WARP_WIDTH, WARP_HEIGHT);
  query.descriptors.delete();
  return ranked;
}

const rectQuad = (width, height) => [
  [0, 0],
  [width, 0],
  [width, height],
  [0, height],
];

function warpQuad(frame, quad, width, height) {
  const src = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flat());
  const dst = cv.matFromArray(4, 1, cv.CV_32FC2, rectQuad(width, height).flat());
  const M = cv.getPerspectiveTransform(src, dst);
  const warped = new cv.Mat();
  cv.warpPerspective(
    frame, warped, M, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE,
  );
  src.delete();
  dst.delete();
  M.delete();
  return warped;
}

function matToCanvas(mat) {
  const canvas = document.createElement("canvas");
  cv.imshow(canvas, mat);
  return canvas;
}

function cropCanvas(frame, quad, turn) {
  const ordered = turn ? [...quad.slice(2), ...quad.slice(0, 2)] : quad;
  const warped = warpQuad(frame, ordered, REF_WIDTH, REF_HEIGHT);
  const canvas = matToCanvas(warped);
  warped.delete();
  return canvas;
}

/**
 * Searches the whole frame for cards whose outlines couldn't be segmented.
 * Matches every feature against the full deck at once, then repeatedly takes the
 * best-supported card and discards the features inside it.
 */
function searchWholeFrame(frame, excludedQuads, excludedCards, maxCards) {
  const scale = Math.min(1, FRAME_MAX_DIM / Math.max(frame.cols, frame.rows));
  const small = new cv.Mat();
  cv.resize(frame, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
  const gray = toGray(small);
  const mask = new cv.Mat(gray.rows, gray.cols, cv.CV_8U, new cv.Scalar(255));
  for (const quad of excludedQuads) {
    const scaled = quad.flatMap(([x, y]) => [Math.round(x * scale), Math.round(y * scale)]);
    const pts = cv.matFromArray(4, 1, cv.CV_32SC2, scaled);
    const polys = new cv.MatVector();
    polys.push_back(pts);
    cv.fillPoly(mask, polys, new cv.Scalar(0));
    polys.delete();
    pts.delete();
  }
  const query = computeFeatures(state.frameOrb, gray, mask);
  const { cols: width, rows: height } = gray;
  [small, gray, mask].forEach((m) => m.delete());

  // The ratio test compares against the nearest feature from a *different* card, so
  // repeating patterns within one card (like the backs) don't cancel themselves out.
  const groups = new Map();
  if (query.descriptors.rows >= 2) {
    const knn = new cv.DMatchVectorVector();
    state.bf.knnMatch(query.descriptors, state.allDescriptors, knn, 3);
    for (let i = 0; i < knn.size(); i++) {
      const neighbours = knn.get(i);
      const best = neighbours.get(0);
      const refIndex = state.rowToRef[best.trainIdx];
      let rival = null;
      for (let k = 1; k < neighbours.size() && !rival; k++) {
        const other = neighbours.get(k);
        if (state.rowToRef[other.trainIdx] !== refIndex) rival = other;
      }
      neighbours.delete();
      if (rival ? best.distance < RATIO_TEST * rival.distance : best.distance < 50) {
        if (!groups.has(refIndex)) groups.set(refIndex, []);
        groups.get(refIndex).push([best.queryIdx, state.rowToPoint[best.trainIdx]]);
      }
    }
    knn.delete();
  }
  query.descriptors.delete();

  const found = [];
  const used = new Set();
  while (found.length < maxCards) {
    const candidates = [...groups.entries()]
      .filter(([refIndex]) => {
        const { card } = state.refs[refIndex];
        return card.isBack || !excludedCards.has(card.id);
      })
      .map(([refIndex, pairs]) => [refIndex, pairs.filter(([q]) => !used.has(q))])
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, HOMOGRAPHY_CANDIDATES);

    const ranked = [];
    for (const [refIndex, pairs] of candidates) {
      const ref = state.refs[refIndex];
      const src = pairs.flatMap(([, r]) => [ref.points[2 * r], ref.points[2 * r + 1]]);
      const dst = pairs.flatMap(([q]) => [query.points[2 * q], query.points[2 * q + 1]]);
      const match = verify(ref, src, dst, width, height);
      if (match) ranked.push(match);
    }
    ranked.sort((a, b) => b.inliers - a.inliers);
    const best = ranked[0];
    if (!best || best.inliers < MIN_INLIERS) break;

    // Drop every feature that falls inside the card we just found.
    for (let q = 0; q < query.points.length / 2; q++) {
      if (containsPoint(best.corners, [query.points[2 * q], query.points[2 * q + 1]])) used.add(q);
    }
    const toFrame = ([x, y]) => [x / scale, y / scale];
    const results = ranked.map((m) => placeMatch(m, toFrame));
    found.push({ outline: results[0].corners, ranked: results, best: results[0] });
    if (!best.card.isBack) excludedCards.add(best.card.id);
  }
  return found;
}

/**
 * Finds up to `count` cards in the canvas and identifies them, ordered left to right.
 */
export function analyzeFrame(canvas, count = 3) {
  if (!state.refs.length) throw new Error("References are not loaded yet");
  const started = performance.now();
  const frame = cv.imread(canvas);

  try {
    const outlined = detectCardQuads(frame).map((quad) => {
      const warped = warpQuad(frame, quad, WARP_WIDTH, WARP_HEIGHT);
      const toFrame = perspectiveMap(rectQuad(WARP_WIDTH, WARP_HEIGHT), quad);
      const ranked = identifyWarped(warped).map((m) => placeMatch(m, toFrame));
      warped.delete();
      return { outline: quad, ranked, best: null };
    });

    // A deck holds one copy of each face, so give each card to its strongest slot.
    const options = outlined.flatMap((slot) =>
      slot.ranked.filter((m) => m.inliers >= MIN_INLIERS).map((match) => ({ slot, match })),
    );
    options.sort((a, b) => b.match.inliers - a.match.inliers);
    const usedCards = new Set();
    for (const { slot, match } of options) {
      if (slot.best || (usedCards.has(match.card.id) && !match.card.isBack)) continue;
      slot.best = match;
      usedCards.add(match.card.id);
    }

    // A detected outline can hold more than one card (e.g. two touching cards), so
    // from here on a matched card is outlined by where its reference landed.
    const slots = outlined
      .filter((s) => s.best)
      .sort((a, b) => b.best.inliers - a.best.inliers)
      .slice(0, count);
    for (const slot of slots) slot.outline = slot.best.corners;
    const byOutline = slots.length;

    if (slots.length < count) {
      slots.push(
        ...searchWholeFrame(frame, slots.map((s) => s.outline), usedCards, count - slots.length),
      );
    }
    const unmatched = outlined
      .filter((s) => !s.best)
      .filter((s) => !slots.some((m) => containsPoint(m.outline, centroid(s.outline))))
      .slice(0, count - slots.length);
    slots.push(...unmatched);

    for (const slot of slots) {
      // Matched outlines start at the reference's top-left corner, so a reversed card
      // is turned back to show it the way the camera sees it.
      slot.crop = cropCanvas(frame, slot.outline, slot.best?.reversed);
      // Alternatives that landed on a neighbouring card aren't alternatives.
      if (slot.best) {
        slot.ranked = slot.ranked.filter(
          (m) => m === slot.best || containsPoint(slot.outline, centroid(m.corners)),
        );
      }
    }
    slots.sort((a, b) => centroid(a.outline)[0] - centroid(b.outline)[0]);

    return {
      slots,
      byOutline,
      bySearch: slots.filter((s) => s.best).length - byOutline,
      elapsedMs: performance.now() - started,
    };
  } finally {
    frame.delete();
  }
}
