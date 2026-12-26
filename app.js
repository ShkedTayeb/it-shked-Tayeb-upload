(() => {
  window.addEventListener("error", (e) => {
    const m = document.getElementById("msg");
    if (m) { m.className = "bad"; m.textContent = "خطأ بالصفحة: " + (e.message || "غير معروف"); }
  });
  const C = window.ST_CONFIG;
  const API = `https://${C.projectRef}.supabase.co/functions/v1/ingest`;
  const TUS = `https://${C.projectRef}.storage.supabase.co/storage/v1/upload/resumable/sign`;
  const $ = (id) => document.getElementById(id);
  const LS = { pass: "st_pass", pid: "st_project", files: "st_files" };
  let uploading = 0;

  const STATUS = {
    RECEIVING: "يستقبل الملفات", READY: "بالانتظار للمونتاج", PROCESSING: "قيد المونتاج",
    QUALITY_CHECK: "فحص الجودة", REVIEW: "جاهز للمراجعة", FAILED: "فشل، راجع التقرير", ON_HOLD: "موقوف", ARCHIVED: "مؤرشف",
  };

  function msg(t, cls = "muted") { $("msg").className = cls; $("msg").textContent = t || ""; }
  function show(ids) { ["login", "newShoot", "uploader", "recent"].forEach((i) => $(i).classList.toggle("hidden", !ids.includes(i))); }

  async function api(action, extra = {}) {
    const r = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: C.publishableKey },
      body: JSON.stringify({ action, passphrase: localStorage.getItem(LS.pass) || "", ...extra }),
    });
    let data = {};
    try { data = await r.json(); } catch (_) {}
    if (r.status === 401) { localStorage.removeItem(LS.pass); show(["login"]); }
    if (!r.ok) throw Object.assign(new Error(data.message || data.error || `خطأ ${r.status}`), { data, status: r.status });
    return data;
  }

  function fileKey(f) { return [f.name, f.size, f.lastModified].join("|"); }
  function savedFiles() { try { return JSON.parse(localStorage.getItem(LS.files) || "{}"); } catch (_) { return {}; } }
  function saveFile(k, v) { const s = savedFiles(); s[k] = v; localStorage.setItem(LS.files, JSON.stringify(s)); }

  function row(f) {
    const d = document.createElement("div");
    d.className = "file";
    d.innerHTML = `<div class="name"></div><div class="bar"><div></div></div><div class="st muted">بالانتظار</div>`;
    d.querySelector(".name").textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`;
    $("list").appendChild(d);
    return { bar: d.querySelector(".bar > div"), st: d.querySelector(".st") };
  }

  async function uploadOne(f) {
    const pid = localStorage.getItem(LS.pid);
    const ui = row(f);
    const k = pid + "|" + fileKey(f);
    let meta = savedFiles()[k];
    try {
      if (!meta) {
        meta = await api("sign_upload", { project_id: pid, file_name: f.name, size: f.size, mime: f.type });
        saveFile(k, meta);
      }
      // Big videos go up in parts (each under the storage per-file limit); finished parts are remembered.
      const total = f.size || 1;
      meta.done = meta.done || [];
      const doneBytes = () => meta.uploads.filter((_, i) => meta.done.includes(i)).reduce((a, u) => a + (u.end - u.start), 0);
      for (let i = 0; i < meta.uploads.length; i++) {
        if (meta.done.includes(i)) continue;
        const u = meta.uploads[i];
        const blob = meta.uploads.length === 1 ? f : f.slice(u.start, u.end, f.type);
        await new Promise((resolve, reject) => {
          const up = new tus.Upload(blob, {
            endpoint: TUS,
            retryDelays: [0, 3000, 5000, 10000, 20000, 40000, 60000],
            headers: { apikey: C.publishableKey, "x-signature": u.token },
            uploadDataDuringCreation: true,
            removeFingerprintOnSuccess: true,
            metadata: { bucketName: meta.bucket, objectName: u.object, contentType: f.type || "application/octet-stream", cacheControl: "3600" },
            chunkSize: 6 * 1024 * 1024,
            onError: reject,
            onProgress: (a) => { const p = 100 * (doneBytes() + a) / total; ui.bar.style.width = `${p.toFixed(1)}%`; ui.st.textContent = `${p.toFixed(0)}%`; },
            onSuccess: resolve,
          });
          up.findPreviousUploads().then((prev) => { if (prev.length) up.resumeFromPreviousUpload(prev[0]); up.start(); });
        });
        meta.done.push(i);
        saveFile(k, meta);
      }
      await api("file_done", { project_id: pid, file_id: meta.file_id });
      ui.st.textContent = "اكتمل ✓"; ui.st.className = "st ok";
    } catch (e) {
      const expired = /signature|expired|403|401/i.test(String(e && e.message));
      if (expired) { const s = savedFiles(); delete s[k]; localStorage.setItem(LS.files, JSON.stringify(s)); }
      ui.st.textContent = "ما اكتمل: " + (e.message || e) + " — اختر الملف مرة ثانية"; ui.st.className = "st bad";
      $("dropBtn").classList.remove("hidden");
    }
  }

  async function handleFiles(list) {
    const files = Array.from(list);
    if (!files.length) return;
    $("doneBtn").disabled = true;
    uploading += files.length;
    msg("جاري الرفع... خل الصفحة مفتوحة");
    for (const f of files) { await uploadOne(f); uploading--; }  // one at a time: steadier on mobile data
    $("doneBtn").disabled = uploading > 0;
    msg(uploading ? "" : "خلص الرفع. اضغط «تم الرفع» إذا ماكو مقاطع ثانية.");
  }

  async function refresh() {
    try {
      const { projects } = await api("list");
      const box = $("projects");
      box.innerHTML = "";
      if (!projects.length) { box.textContent = "ماكو تجارب بعد"; return; }
      for (const p of projects) {
        const d = document.createElement("div");
        d.className = "proj";
        const t = document.createElement("div");
        t.textContent = `${p.project_name || p.id} · ${STATUS[p.status] || p.status}`;
        const s = document.createElement("div"); s.className = "muted"; s.textContent = p.id;
        d.append(t, s);
        const names = { vertical: "الفيديو العمودي", horizontal: "الفيديو الأفقي", thumbnail: "الغلاف" };
        for (const [kind, url] of Object.entries(p.links || {})) {
          if (!names[kind]) continue;
          const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
          a.textContent = names[kind]; a.style.marginLeft = "12px";
          d.appendChild(a);
        }
        box.appendChild(d);
      }
    } catch (e) { $("projects").textContent = e.message; }
  }

  function enterApp() {
    const pid = localStorage.getItem(LS.pid);
    if (pid) { $("shootTitle").textContent = `رفع المقاطع · ${pid}`; show(["uploader", "recent"]); }
    else show(["newShoot", "recent"]);
    refresh();
  }

  $("loginBtn").onclick = async () => {
    localStorage.setItem(LS.pass, $("pass").value);
    try { await api("login"); $("pass").value = ""; msg(""); enterApp(); }
    catch (e) { localStorage.removeItem(LS.pass); msg(e.message, "bad"); }
  };
  $("startBtn").onclick = async () => {
    $("startBtn").disabled = true;
    try {
      const r = await api("new_shoot", { restaurant_name: $("rest").value, meal_name: $("meal").value, price_iqd: $("price").value, notes: $("notes").value });
      localStorage.setItem(LS.pid, r.project_id);
      ["rest", "meal", "price", "notes"].forEach((i) => ($(i).value = ""));
      $("list").innerHTML = ""; msg("");
      enterApp();
    } catch (e) { msg(e.message, "bad"); }
    $("startBtn").disabled = false;
  };
  // iOS: after "Add", the phone may first prepare/compress the videos before the page receives them.
  $("files").addEventListener("click", () => msg("بعد ما تختار المقاطع وتضغط إضافة، الموبايل ممكن ياخذ شوية وقت يجهزها، خل الصفحة مفتوحة."));
  const onPick = async (e) => {
    const list = Array.from(e.target.files || []);
    e.target.value = "";  // allow picking the same files again after a failure
    if (!list.length) { msg("ما وصل أي ملف من الموبايل، جرّب تختار مرة ثانية.", "bad"); return; }
    msg(`وصلت ${list.length} ملفات، جاري الرفع...`);
    try { await handleFiles(list); } catch (err) { msg("صار خطأ: " + (err.message || err), "bad"); }
  };
  $("files").addEventListener("change", onPick);
  $("doneBtn").onclick = async () => {
    $("doneBtn").disabled = true;
    try {
      const r = await api("finish", { project_id: localStorage.getItem(LS.pid) });
      msg(r.started ? "تمام! بدأ المونتاج، والنتيجة تطلع هنا بقائمة آخر التجارب." : "تمام! التجربة دخلت الطابور، وتبدأ أول ما يكون المونتاج متاح.", "ok");
      localStorage.removeItem(LS.pid); localStorage.removeItem(LS.files);
      $("list").innerHTML = "";
      enterApp();
    } catch (e) { msg(e.message, "bad"); $("doneBtn").disabled = false; }
  };
  $("dropBtn").onclick = async () => {
    try { const r = await api("drop_pending", { project_id: localStorage.getItem(LS.pid) }); msg(`تجاهلت ${r.dropped} ملف ما كمل (محفوظ بالسجل)`); $("dropBtn").classList.add("hidden"); $("doneBtn").disabled = false; }
    catch (e) { msg(e.message, "bad"); }
  };
  $("newBtn").onclick = () => { if (confirm("تبدأ تجربة جديدة؟ التجربة الحالية تبقى مفتوحة وتتجهز تلقائياً بعد ١٠ دقائق من آخر رفع.")) { localStorage.removeItem(LS.pid); localStorage.removeItem(LS.files); $("list").innerHTML = ""; enterApp(); } };
  $("refreshBtn").onclick = refresh;
  $("logoutBtn").onclick = () => { localStorage.clear(); show(["login"]); };

  if (localStorage.getItem(LS.pass)) enterApp(); else show(["login"]);
})();
