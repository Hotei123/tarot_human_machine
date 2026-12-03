const STORAGE_KEY = "tarot.lang";

const dictionaries = {
  en: {
    title: "Tarot Card Reader",
    langLabel: "Language",
    identify: "Identify cards",
    photo: "Use a photo",
    "hint.before": "Lay three cards side by side on a dark surface, fill the frame, then press ",
    "hint.after": " or the space bar.",
    addReading: "Add reading",
    summarize: "Summarize",
    exportPdf: "Export PDF",
    reset: "Reset",
    summary: "Summary",
    "caption.camera": "Camera",
    "caption.match": "Match",
    cardSelectLabel: "Identified card",
    reversed: "Reversed",
    noMatch: "No confident match",
    "position.past": "Past",
    "position.present": "Present",
    "position.future": "Future",
    "suit.major": "Major Arcana",
    "suit.wands": "Wands",
    "suit.cups": "Cups",
    "suit.swords": "Swords",
    "suit.pentacles": "Pentacles",
    "rank.1": "Ace",
    "rank.2": "Two",
    "rank.3": "Three",
    "rank.4": "Four",
    "rank.5": "Five",
    "rank.6": "Six",
    "rank.7": "Seven",
    "rank.8": "Eight",
    "rank.9": "Nine",
    "rank.10": "Ten",
    "rank.11": "Page",
    "rank.12": "Knight",
    "rank.13": "Queen",
    "rank.14": "King",
    "major.0": "The Fool",
    "major.1": "The Magician",
    "major.2": "The High Priestess",
    "major.3": "The Empress",
    "major.4": "The Emperor",
    "major.5": "The Hierophant",
    "major.6": "The Lovers",
    "major.7": "The Chariot",
    "major.8": "Strength",
    "major.9": "The Hermit",
    "major.10": "Wheel of Fortune",
    "major.11": "Justice",
    "major.12": "The Hanged Man",
    "major.13": "Death",
    "major.14": "Temperance",
    "major.15": "The Devil",
    "major.16": "The Tower",
    "major.17": "The Star",
    "major.18": "The Moon",
    "major.19": "The Sun",
    "major.20": "Judgement",
    "major.21": "The World",
    "card.of": "{rank} of {suit}",
    "card.back": "Card back",
    "card.backRare": "Card back (rare)",
    "status.loadingOpenCv": "Loading OpenCV…",
    "status.fileProtocol":
      "This app must be served over HTTP: run `python3 tools/serve.py` in the app folder, then open http://localhost:8080.",
    "status.matching": "Matching cards…",
    "status.ready": "Ready.",
    "status.loadingRefs": "Loading reference cards…",
    "status.loadingRefsProgress": "Loading reference cards ({done}/{total})…",
    "status.matchFailed": "Matching failed: {message}",
    "status.startupFailed": "Startup failed: {message}",
    "camera.menu": "Camera",
    "camera.unsupported": "This browser doesn't support camera access.",
    "camera.insecure":
      "Camera access needs a secure page: open {url} on this computer, or serve the app over HTTPS.",
    "camera.failed": "Couldn't open the camera ({name}). You can still use a photo.",
    "camera.fallback": "Camera {n}",
    "match.noneDetected": "No card detected here. Choose it from the list.",
    "match.tryAgain": "Try better lighting, less glare, or moving closer.",
    "match.closest": "Closest: {name} ({points}, need {min})",
    "match.points.one": "{n} matching point",
    "match.points.many": "{n} matching points",
    "match.next": " · next best: {name} ({points})",
    "match.manualWithPoints": "{points} · chosen manually",
    "match.manual": "Chosen manually",
    "summary.found": "Identified {found} of {total} cards in {seconds} s",
    "summary.outline": "{n} from card outlines",
    "summary.search": "{n} by searching the whole image",
    "reading.needCards":
      "Identify all three cards (Past, Present, and Future) before adding a reading.",
    "reading.asking": "Asking LM Studio for a reading…",
    "reading.failed": "Couldn't load reading: {message}",
    "reading.needOne": "Add at least one reading before summarizing.",
    "reading.askingSummary": "Asking LM Studio for a summary…",
    "reading.summaryFailed": "Couldn't summarize: {message}",
    "pdf.title": "Tarot reading",
    "pdf.generated": "Generated {date}",
    "pdf.readings": "Readings",
    "pdf.reading": "Reading {n}",
    "pdf.needReading": "Add a reading before exporting.",
    "pdf.failed": "Couldn't create the PDF: {message}",
    "error.missingMeaning": "Missing meaning file for {id}",
    "error.lmFailed": "LM Studio request failed ({status})",
    "error.lmEmpty": "LM Studio returned an empty reading",
    "error.unknownCard": "Unknown card: {id}",
    "prompt.reading":
      "You are an insightful tarot reader. Write one coherent paragraph for a Past-Present-Future spread. Use only the upright meanings provided. Do not mention the words upright or reversed, do not list the cards as bullet points, and do not add a title. Weave past, present, and future into a natural reading. Write in English.",
    "prompt.readingUser": "Create a reading for this spread:\n\n{spread}",
    "prompt.summary":
      "You are an insightful tarot reader. Summarize the given readings into one coherent paragraph. Preserve the Past-Present-Future arc. Do not add a title or bullet points. Write in English.",
    "prompt.summaryUser": "Summarize these readings:\n\n{listed}",
    "prompt.readingLabel": "Reading {n}",
  },
  es: {
    title: "Lector de cartas del tarot",
    langLabel: "Idioma",
    identify: "Identificar cartas",
    photo: "Usar una foto",
    "hint.before":
      "Coloca tres cartas lado a lado sobre una superficie oscura, llena el encuadre y pulsa ",
    "hint.after": " o la barra espaciadora.",
    addReading: "Agregar lectura",
    summarize: "Resumir",
    exportPdf: "Exportar PDF",
    reset: "Reiniciar",
    summary: "Resumen",
    "caption.camera": "Cámara",
    "caption.match": "Coincidencia",
    cardSelectLabel: "Carta identificada",
    reversed: "Invertida",
    noMatch: "Sin coincidencia clara",
    "position.past": "Pasado",
    "position.present": "Presente",
    "position.future": "Futuro",
    "suit.major": "Arcanos mayores",
    "suit.wands": "Bastos",
    "suit.cups": "Copas",
    "suit.swords": "Espadas",
    "suit.pentacles": "Oros",
    "rank.1": "As",
    "rank.2": "Dos",
    "rank.3": "Tres",
    "rank.4": "Cuatro",
    "rank.5": "Cinco",
    "rank.6": "Seis",
    "rank.7": "Siete",
    "rank.8": "Ocho",
    "rank.9": "Nueve",
    "rank.10": "Diez",
    "rank.11": "Sota",
    "rank.12": "Caballero",
    "rank.13": "Reina",
    "rank.14": "Rey",
    "major.0": "El Loco",
    "major.1": "El Mago",
    "major.2": "La Sacerdotisa",
    "major.3": "La Emperatriz",
    "major.4": "El Emperador",
    "major.5": "El Hierofante",
    "major.6": "Los Enamorados",
    "major.7": "El Carro",
    "major.8": "La Fuerza",
    "major.9": "El Ermitaño",
    "major.10": "La Rueda de la Fortuna",
    "major.11": "La Justicia",
    "major.12": "El Colgado",
    "major.13": "La Muerte",
    "major.14": "La Templanza",
    "major.15": "El Diablo",
    "major.16": "La Torre",
    "major.17": "La Estrella",
    "major.18": "La Luna",
    "major.19": "El Sol",
    "major.20": "El Juicio",
    "major.21": "El Mundo",
    "card.of": "{rank} de {suit}",
    "card.back": "Dorso",
    "card.backRare": "Dorso (raro)",
    "status.loadingOpenCv": "Cargando OpenCV…",
    "status.fileProtocol":
      "Esta aplicación debe servirse por HTTP: ejecuta `python3 tools/serve.py` en la carpeta de la aplicación y abre http://localhost:8080.",
    "status.matching": "Identificando cartas…",
    "status.ready": "Listo.",
    "status.loadingRefs": "Cargando cartas de referencia…",
    "status.loadingRefsProgress": "Cargando cartas de referencia ({done}/{total})…",
    "status.matchFailed": "Falló la identificación: {message}",
    "status.startupFailed": "Falló el inicio: {message}",
    "camera.menu": "Cámara",
    "camera.unsupported": "Este navegador no permite acceder a la cámara.",
    "camera.insecure":
      "Para usar la cámara hace falta una página segura: abre {url} en esta computadora, o sirve la aplicación por HTTPS.",
    "camera.failed": "No se pudo abrir la cámara ({name}). Todavía puedes usar una foto.",
    "camera.fallback": "Cámara {n}",
    "match.noneDetected": "No se detectó una carta aquí. Elígela en la lista.",
    "match.tryAgain": "Prueba con mejor luz, menos reflejos o acércate más.",
    "match.closest": "La más cercana: {name} ({points}, se necesitan {min})",
    "match.points.one": "{n} punto coincidente",
    "match.points.many": "{n} puntos coincidentes",
    "match.next": " · siguiente: {name} ({points})",
    "match.manualWithPoints": "{points} · elegida manualmente",
    "match.manual": "Elegida manualmente",
    "summary.found": "Se identificaron {found} de {total} cartas en {seconds} s",
    "summary.outline": "{n} por el contorno de las cartas",
    "summary.search": "{n} buscando en toda la imagen",
    "reading.needCards":
      "Identifica las tres cartas (pasado, presente y futuro) antes de agregar una lectura.",
    "reading.asking": "Consultando a LM Studio para una lectura…",
    "reading.failed": "No se pudo cargar la lectura: {message}",
    "reading.needOne": "Agrega al menos una lectura antes de resumir.",
    "reading.askingSummary": "Consultando a LM Studio para un resumen…",
    "reading.summaryFailed": "No se pudo resumir: {message}",
    "pdf.title": "Lectura de tarot",
    "pdf.generated": "Generada el {date}",
    "pdf.readings": "Lecturas",
    "pdf.reading": "Lectura {n}",
    "pdf.needReading": "Agrega una lectura antes de exportar.",
    "pdf.failed": "No se pudo crear el PDF: {message}",
    "error.missingMeaning": "Falta el archivo de significado de {id}",
    "error.lmFailed": "Falló la solicitud a LM Studio ({status})",
    "error.lmEmpty": "LM Studio devolvió una lectura vacía",
    "error.unknownCard": "Carta desconocida: {id}",
    "prompt.reading":
      "You are an insightful tarot reader. Write one coherent paragraph for a Past-Present-Future spread. The card meanings are in English; write the reading entirely in Spanish, using the Spanish card and position names from the spread. Use only those meanings. Do not mention upright or reversed, do not list the cards as bullet points, and do not add a title. Weave past, present, and future into a natural reading.",
    "prompt.readingUser": "Crea una lectura para esta tirada:\n\n{spread}",
    "prompt.summary":
      "You are an insightful tarot reader. Summarize the given readings into one coherent paragraph. Preserve the Past-Present-Future arc. Do not add a title or bullet points. Write entirely in Spanish.",
    "prompt.summaryUser": "Resume estas lecturas:\n\n{listed}",
    "prompt.readingLabel": "Lectura {n}",
  },
};

function detectLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "es") return saved;
  } catch {
    // Private mode can block storage; fall through to the browser language.
  }
  const list = navigator.languages?.length ? navigator.languages : [navigator.language || "en"];
  return list.some((code) => String(code).toLowerCase().startsWith("es")) ? "es" : "en";
}

let lang = detectLang();
const listeners = new Set();

function format(text, vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

function t(key, vars) {
  const text = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
  return format(text, vars);
}

function apply(root) {
  const scope = root ?? document;
  if (scope === document) document.documentElement.lang = lang;
  scope.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  scope.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
  });
  if (scope === document) {
    const template = document.getElementById("card-template");
    if (template?.content) apply(template.content);
    const language = document.getElementById("language");
    if (language) language.value = lang;
  }
}

function setLang(next) {
  if (next !== "en" && next !== "es") return;
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Ignore storage failures; the choice still applies for this visit.
  }
  for (const listener of listeners) listener(lang);
}

function getLang() {
  return lang;
}

function onLangChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

document.documentElement.lang = lang;

window.tarotI18n = { t, apply, setLang, getLang, onLangChange };
