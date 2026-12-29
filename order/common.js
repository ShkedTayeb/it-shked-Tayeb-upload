// Shared helpers for the ordering pages.
const API = window.ORDER_CONFIG.api;

async function api(body) {
  try {
    const res = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({ result: "error" }));
    return data;
  } catch {
    return { result: "offline" };
  }
}

const iqd = (n) => Number(n || 0).toLocaleString("en-US") + " دينار";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, root = document) => root.querySelector(sel);

function toast(msg, ms = 3000) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

const STATUS_AR = {
  DRAFT: "قيد الإرسال",
  WAITING_RESTAURANT: "نبحث عن أقرب مطعم",
  ACCEPTED: "المطعم قبل الطلب",
  PREPARING: "قيد التجهيز",
  READY: "جاهز",
  OUT_FOR_DELIVERY: "خرج للتوصيل",
  DELIVERED: "سلّمه المطعم",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغى",
  NO_RESTAURANT: "ما لگينا مطعم متاح",
  DISPUTED: "قيد المراجعة",
};

const RESULT_AR = {
  offline: "ماكو اتصال بالإنترنت، جرّب مرة ثانية.",
  error: "صار خطأ، جرّب مرة ثانية.",
  bad_request: "الطلب غير صحيح.",
  no_session: "الرابط غير صالح أو انتهى.",
  bad_phone: "اكتب رقم عراقي صحيح، مثل 07701234567.",
  bad_name: "اكتب الاسم من حرفين إلى 40 حرف.",
  blocked: "نعتذر، ما نگدر نستقبل طلب من هذا الرقم حاليًا.",
  outside_area: "نعتذر منك، خدمتنا متوفرة حاليًا داخل محافظة البصرة فقط.",
  daily_limit: "وصلت للحد اليومي للطلبات. نتشرف بطلبك باچر إن شاء الله.",
  item_unavailable: "بعض الأصناف خلصت هسه، شلناها من سلتك.",
  empty: "سلتك فارغة.",
  bad_location: "ما وصلنا موقعك، اضغط «مشاركة موقعي» مرة ثانية.",
  not_allowed: "ما نگدر نسوي هذا هسه.",
  not_yours: "هذا الطلب مو إلكم.",
  expired: "انتهت المهلة وانتقل الطلب لمطعم ثاني.",
  closed: "هذا الطلب ما عاد متاح.",
  already: "مسجلة مسبقًا.",
  invalid: "ما نگدر نسجل هذه الخطوة هسه.",
};
const say = (r) => RESULT_AR[r] || r;

function tokenFromHash(key) {
  const m = location.hash.match(/t=([A-Za-z0-9]+)/);
  if (m) {
    localStorage.setItem(key, m[1]);
    history.replaceState(null, "", location.pathname);
  }
  return localStorage.getItem(key);
}

let audioCtx = null;
function enableSound() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx.resume();
}
function beep(times = 3) {
  if (!audioCtx) return;
  for (let i = 0; i < times; i++) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    o.connect(g);
    g.connect(audioCtx.destination);
    const t = audioCtx.currentTime + i * 0.45;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.start(t);
    o.stop(t + 0.4);
  }
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}

function mapLink(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
