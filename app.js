import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  serverTimestamp, query, where,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const standaloneUrl = new URL(window.location.href);
if (standaloneUrl.hostname === "127.0.0.1") {
  standaloneUrl.hostname = "localhost";
  window.location.replace(standaloneUrl.toString());
}

const ADMIN_EMAIL = "rkha04213@gmail.com";
const SHOP_WHATSAPP = "01745885098";

const firebaseConfig = {
  apiKey: "AIzaSyBIvZSKivhVzSfBvsxgzJ5bUlokFuQ3vo4",
  appId: "1:888156848499:web:a4120f5982ad58ae4b8506",
  authDomain: "hidef-repeater-htpdm.firebaseapp.com",
  messagingSenderId: "888156848499",
  projectId: "hidef-repeater-htpdm",
  projectNumber: "888156848499",
  storageBucket: "hidef-repeater-htpdm.firebasestorage.app",
  version: "2",
  firestoreDatabaseId: "tak-bd-laksam-db",
};
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const fsDb = getFirestore(fbApp, firebaseConfig.firestoreDatabaseId);

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeImg = (v) => (/^(https:\/\/|data:image\/)/.test(String(v || "")) ? String(v) : "");
const tk = (n) => "৳" + Number(n || 0).toLocaleString("en-IN");
const mem = {};
const ls = {
  get(k, d) { try { const v = localStorage.getItem("lsb_" + k); return v ? JSON.parse(v) : (mem[k] ?? d); } catch { return mem[k] ?? d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem("lsb_" + k, JSON.stringify(v)); } catch {} },
};

function toast(m) {
  const t = $("#toast");
  t.textContent = m;
  t.style.display = "block";
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { t.style.display = "none"; }, 3500);
}

function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid, email: u?.email, emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous, tenantId: u?.tenantId,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const DEFAULTS = {
  name: "Laksam TAK",
  tagline: "লাকসামের সবকিছু, এখন অনলাইনে!",
  color: "#f26b1d",
  logo: "",
  header: "",
  banners: [],
  notice: "",
  phone: SHOP_WHATSAPP,
  whatsapp: SHOP_WHATSAPP,
  messenger: "",
  delivery: 40,
  bkash: "",
  nagad: "",
};

const STATUS = ["নতুন", "গ্রহণ করা হয়েছে", "ডেলিভারিতে", "ডেলিভারি সম্পন্ন", "বাতিল"];
const POPUP_FALLBACK_CODES = ["auth/popup-blocked", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/unauthorized-domain"];

let S = { ...DEFAULTS };
let cats = [];
let prods = [];
let orders = [];
let cart = ls.get("cart", {});
let favs = ls.get("favs", []);
const initProdId = new URLSearchParams(location.search).get("product");
let view = initProdId ? "product" : "home";
let arg = initProdId || null;
let queryText = "";
let isAdmin = false;
let authMsg = "";
let tab = "dash";
let editing = null;
let draftImgs = [];
let waLink = "";

const isAdminUser = (u) => !!u && u.email === ADMIN_EMAIL && u.emailVerified === true;

const waNum = () => String(S.whatsapp || SHOP_WHATSAPP)
  .replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d))
  .replace(/\D/g, "")
  .replace(/^0/, "880");

function waOrder(no, d, items) {
  const fee = Number(S.delivery || 0);
  const total = items.reduce((a, i) => a + Number(i.p.price) * i.qty, 0) + fee;
  const pay = { cod: "ক্যাশ অন ডেলিভারি", bkash: "bKash", nagad: "Nagad" }[d.payment] || d.payment;
  const text = [
    `🛒 *নতুন অর্ডার* — ${S.name}`,
    `অর্ডার নং: #${no}`,
    "",
    `👤 নাম: ${d.name}`,
    `📞 মোবাইল: ${d.phone}`,
    `📍 ঠিকানা: ${d.address}`,
    "",
    "📦 *অর্ডারকৃত পণ্য:*",
    ...items.map((i) => {
      let line = `• ${i.p.name} × ${i.qty} = ${tk(Number(i.p.price) * i.qty)}`;
      if (i.p.image && String(i.p.image).startsWith("https://")) line += `\n  ছবি: ${i.p.image}`;
      return line;
    }),
    "",
    `ডেলিভারি চার্জ: ${tk(fee)}`,
    `💰 *মোট বিল: ${tk(total)}*`,
    `পেমেন্ট: ${pay}`,
    ...(d.trx ? [`TrxID: ${d.trx}`] : []),
  ].join("\n");
  return waNum() ? `https://wa.me/${waNum()}?text=${encodeURIComponent(text)}` : "";
}

const DEFAULT_CATS = [
  { id: "c0", name: "মুদি বাজার", icon: "🛒", image: "" },
  { id: "c1", name: "শাক-সবজি", icon: "🥬", image: "" },
  { id: "c2", name: "ফল", icon: "🍎", image: "" },
  { id: "c3", name: "মাছ-মাংস", icon: "🐟", image: "" },
  { id: "c4", name: "ইলেকট্রনিক্স", icon: "📱", image: "" },
  { id: "c5", name: "পোশাক", icon: "👕", image: "" },
];

const DEFAULT_PRODS = [
  { id: "p0", name: "মিনিকেট চাল ৫ কেজি", category_id: "c0", price: 390, old_price: 420, description: "নমুনা পণ্য — অ্যাডমিন থেকে বদলান বা মুছুন", image: "", in_stock: true },
  { id: "p1", name: "সয়াবিন তেল ১ লিটার", category_id: "c0", price: 180, old_price: 190, description: "নমুনা পণ্য — অ্যাডমিন থেকে বদলান বা মুছুন", image: "", in_stock: true },
  { id: "p2", name: "টাটকা আলু ১ কেজি", category_id: "c1", price: 30, old_price: 0, description: "নমুনা পণ্য — অ্যাডমিন থেকে বদলান বা মুছুন", image: "", in_stock: true },
  { id: "p3", name: "দেশি ডিম ১২টি", category_id: "c3", price: 180, old_price: 200, description: "নমুনা পণ্য — অ্যাডমিন থেকে বদলান বা মুছুন", image: "", in_stock: true },
];

function readOldIDB() {
  return new Promise((res) => {
    try {
      const req = indexedDB.open("lsb", 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains("kv")) req.result.createObjectStore("kv"); };
      req.onerror = () => res(null);
      req.onsuccess = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains("kv")) return res(null);
        const get = (k) => new Promise((r) => {
          const g = idb.transaction("kv").objectStore("kv").get(k);
          g.onsuccess = () => r(g.result);
          g.onerror = () => r(null);
        });
        Promise.all([get("categories"), get("products"), get("settings")])
          .then(([c, p, s]) => res({ cats: Array.isArray(c) ? c : [], prods: Array.isArray(p) ? p : [], settings: s || null }))
          .catch(() => res(null));
      };
    } catch { res(null); }
  });
}

function openFastCache() {
  return new Promise((res) => {
    try {
      const req = indexedDB.open("lsb_fast_cache", 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains("c")) req.result.createObjectStore("c"); };
      req.onerror = () => res(null);
      req.onsuccess = () => res(req.result);
    } catch { res(null); }
  });
}
async function readFastCache() {
  const idb = await openFastCache();
  if (!idb) return null;
  return new Promise((res) => {
    try {
      const g = idb.transaction("c").objectStore("c").get("shop");
      g.onsuccess = () => res(g.result || null);
      g.onerror = () => res(null);
    } catch { res(null); }
  });
}
async function writeFastCache(data) {
  const idb = await openFastCache();
  if (!idb) return;
  try {
    const clean = (arr) => arr.map((x) => {
      const o = { ...x };
      delete o.createdAt;
      delete o.updatedAt;
      return o;
    });
    const sClean = { ...data.S };
    delete sClean.updatedAt;
    idb.transaction("c", "readwrite").objectStore("c").put({ S: sClean, cats: clean(data.cats), prods: clean(data.prods) }, "shop");
  } catch {}
}

let autoSyncRan = false;
let firestoreHasData = false;
let isLoading = true;
let themeReady = false;

function revealStore() {
  themeReady = true;
  document.body.classList.remove("loading");
  try { if (/^#[0-9a-f]{6}$/i.test(S.color)) localStorage.setItem("lsb_theme_color", S.color); } catch {}
}

/* ---------- Firestore Data Layer ---------- */
const db = {
  async loadOrders() {
    if (isAdmin) {
      try {
        const oSnap = await getDocs(collection(fsDb, "lt_orders"));
        orders = oSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      } catch (err) {
        orders = [];
        try { handleFirestoreError(err, "list", "lt_orders"); } catch (_) {}
      }
    } else if (auth.currentUser) {
      try {
        const oSnap = await getDocs(query(collection(fsDb, "lt_orders"), where("ownerId", "==", auth.currentUser.uid)));
        orders = oSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      } catch (err) {
        orders = [];
        try { handleFirestoreError(err, "list", "lt_orders"); } catch (_) {}
      }
    } else {
      orders = [];
    }
  },

  async load(progressive = false) {
    try {
      const sP = getDoc(doc(fsDb, "lt_settings", "main"));
      const cP = getDocs(collection(fsDb, "lt_categories"));
      const pP = getDocs(collection(fsDb, "lt_products"));

      if (progressive) {
        Promise.all([sP, cP]).then(([sSnap, cSnap]) => {
          const rawS = sSnap.exists() ? sSnap.data() : {};
          S = { ...DEFAULTS, ...rawS, banners: Array.isArray(rawS.banners) ? rawS.banners : [] };
          const fsCats = cSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
          if (fsCats.length) cats = fsCats;
          revealStore();
          render();
        }).catch(() => {});
      }

      const [sSnap, cSnap, pSnap] = await Promise.all([sP, cP, pP]);
      const rawS = sSnap.exists() ? sSnap.data() : {};
      S = { ...DEFAULTS, ...rawS, banners: Array.isArray(rawS.banners) ? rawS.banners : [] };
      const fsCats = cSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
      const fsProds = pSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

      firestoreHasData = fsCats.length > 0 || fsProds.length > 0;
      if (firestoreHasData) {
        cats = fsCats;
        prods = fsProds;
        writeFastCache({ S, cats, prods });
      } else {
        const old = await readOldIDB();
        cats = old?.cats?.length ? old.cats : DEFAULT_CATS;
        prods = old?.prods?.length ? old.prods : DEFAULT_PRODS;
        if (isAdmin && !autoSyncRan) {
          autoSyncRan = true;
          await this.syncInitialToFirestore(cats, prods, old?.settings);
          return this.load(false);
        }
      }
    } catch (err) {
      handleFirestoreError(err, "list", "lt_settings/lt_categories/lt_products");
    }

    await this.loadOrders();
  },

  async syncInitialToFirestore(srcCats, srcProds, oldSettings) {
    const idMap = {};
    for (const c of srcCats) {
      const img = safeImg(c.image);
      const ref = await addDoc(collection(fsDb, "lt_categories"), {
        name: String(c.name || "ক্যাটাগরি").slice(0, 80),
        icon: String(c.icon || "📦").slice(0, 10),
        image: img.length <= 450000 ? img : "",
        createdAt: serverTimestamp(),
      });
      idMap[c.id] = ref.id;
    }
    for (const p of srcProds) {
      const img = safeImg(p.image);
      await addDoc(collection(fsDb, "lt_products"), {
        name: String(p.name || "পণ্য").slice(0, 150),
        category_id: idMap[p.category_id] || "",
        price: Math.max(0, Number(p.price || 0)),
        old_price: Math.max(0, Number(p.old_price || 0)),
        description: String(p.description || "").slice(0, 1000),
        image: img.length <= 450000 ? img : "",
        in_stock: p.in_stock !== false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (oldSettings && typeof oldSettings === "object") {
      await this.settings({ ...DEFAULTS, ...oldSettings, whatsapp: oldSettings.whatsapp || SHOP_WHATSAPP });
    }
  },

  async save(colName, row) {
    const { id, ...rest } = row;
    try {
      if (id) {
        if (colName === "lt_products") {
          await updateDoc(doc(fsDb, colName, id), { ...rest, updatedAt: serverTimestamp() });
        } else {
          await updateDoc(doc(fsDb, colName, id), rest);
        }
      } else {
        const payload = colName === "lt_products"
          ? { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }
          : { ...rest, createdAt: serverTimestamp() };
        await addDoc(collection(fsDb, colName), payload);
      }
    } catch (err) {
      handleFirestoreError(err, id ? "update" : "create", id ? `${colName}/${id}` : colName);
    }
  },

  async remove(colName, id) {
    try {
      await deleteDoc(doc(fsDb, colName, id));
    } catch (err) {
      handleFirestoreError(err, "delete", `${colName}/${id}`);
    }
  },

  async settings(data) {
    const payload = {
      name: String(data.name || DEFAULTS.name).slice(0, 100),
      tagline: String(data.tagline || "").slice(0, 200),
      color: /^#[0-9a-f]{6}$/i.test(data.color || "") ? data.color : DEFAULTS.color,
      logo: safeImg(data.logo),
      header: safeImg(data.header),
      banners: (Array.isArray(data.banners) ? data.banners : []).map(safeImg).filter(Boolean).slice(0, 4),
      notice: String(data.notice || "").slice(0, 300),
      phone: String(data.phone || "").slice(0, 20),
      whatsapp: String(data.whatsapp || "").slice(0, 20),
      messenger: String(data.messenger || "").slice(0, 80),
      delivery: Math.max(0, Math.min(100000, Number(data.delivery || 0))),
      bkash: String(data.bkash || "").slice(0, 20),
      nagad: String(data.nagad || "").slice(0, 20),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(fsDb, "lt_settings", "main"), payload);
    } catch (err) {
      handleFirestoreError(err, "write", "lt_settings/main");
    }
  },

  async order(o, chosen) {
    const items = chosen.slice(0, 50).map((i) => ({
      name: String(i.p.name).slice(0, 150),
      price: Number(i.p.price),
      qty: Number(i.qty),
    }));
    const total = items.reduce((a, i) => a + i.price * i.qty, 0) + Number(S.delivery || 0);
    let no = String(Date.now()).slice(-6);
    if (auth.currentUser) {
      try {
        const ref = await addDoc(collection(fsDb, "lt_orders"), {
          ownerId: auth.currentUser.uid,
          no,
          name: String(o.name).slice(0, 100),
          phone: String(o.phone).slice(0, 20),
          address: String(o.address).slice(0, 400),
          payment: ["cod", "bkash", "nagad"].includes(o.payment) ? o.payment : "cod",
          trx: String(o.trx || "").slice(0, 50),
          items,
          total,
          status: STATUS[0],
          createdAt: serverTimestamp(),
        });
        no = ref.id.slice(0, 6).toUpperCase();
      } catch (err) {
        try { handleFirestoreError(err, "create", "lt_orders"); } catch (_) {}
      }
    }
    return no;
  },

  async seedDemo() {
    const C = [
      ["মুদি বাজার", "🛒"], ["শাক-সবজি", "🥬"], ["ফল", "🍎"],
      ["মাছ-মাংস", "🐟"], ["ইলেকট্রনিক্স", "📱"], ["পোশাক", "👕"],
    ];
    const createdCats = [];
    for (const [name, icon] of C) {
      const ref = await addDoc(collection(fsDb, "lt_categories"), { name, icon, image: "", createdAt: serverTimestamp() });
      createdCats.push(ref.id);
    }
    const P = [
      ["মিনিকেট চাল ৫ কেজি", 0, 390, 420],
      ["সয়াবিন তেল ১ লিটার", 0, 180, 190],
      ["টাটকা আলু ১ কেজি", 1, 30, 0],
      ["দেশি ডিম ১২টি", 3, 180, 200],
    ];
    for (const [name, ci, price, old_price] of P) {
      await addDoc(collection(fsDb, "lt_products"), {
        name,
        category_id: createdCats[ci] || "",
        price,
        old_price,
        description: "নমুনা পণ্য — অ্যাডমিন থেকে বদলান বা মুছুন",
        image: "",
        in_stock: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  },
};

/* ---------- Image compression (stays within Firestore limits) ---------- */
function shrink(file, max = 900, maxBytes = 180000) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.8;
      let out = c.toDataURL("image/jpeg", q);
      while (out.length > maxBytes && q > 0.25) {
        q -= 0.1;
        out = c.toDataURL("image/jpeg", q);
      }
      res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("এই ছবিটি খোলা যাচ্ছে না, অন্য ছবি দিন")); };
    img.src = url;
  });
}

const picker = (name, current, label) => `<label>${label}<input type="file" accept="image/*" name="${name}"></label>
  ${safeImg(current) ? `<img src="${esc(safeImg(current))}" style="max-height:110px;border-radius:8px;align-self:flex-start">` : ""}`;

async function fileFrom(form, name, max, maxBytes) {
  const f = form.elements[name]?.files[0];
  return f ? shrink(f, max, maxBytes) : null;
}

/* ---------- Storefront views ---------- */
const pic = (img, icon = "📦", cls = "") => (safeImg(img)
  ? `<img class="pic ${cls}" src="${esc(safeImg(img))}" alt="" loading="lazy" decoding="async">`
  : `<div class="pic ${cls}">${esc(icon)}</div>`);

const catIcon = (id) => cats.find((c) => c.id === id)?.icon || "📦";

const safeUrl = (v) => (/^https?:\/\/\S+$/i.test(String(v || "").trim()) ? String(v).trim() : "");
const prodImgs = (p) => {
  const arr = Array.isArray(p?.images) ? p.images.map(safeImg).filter(Boolean) : [];
  if (arr.length) return arr.slice(0, 5);
  const single = safeImg(p?.image);
  return single ? [single] : [];
};

const card = (p) => {
  const aff = safeUrl(p.affiliateLink);
  const imgs = prodImgs(p);
  return `<div class="card">
  <div data-a="open" data-id="${esc(p.id)}" style="cursor:pointer;position:relative">${pic(imgs[0], catIcon(p.category_id))}${imgs.length > 1 ? `<span class="imgcnt">📷 ${imgs.length}</span>` : ""}</div>
  ${p.old_price > p.price ? `<span class="off">${tk(p.old_price - p.price)} ছাড়!</span>` : ""}
  <button class="heart" data-a="fav" data-id="${esc(p.id)}" aria-label="পছন্দ">${favs.includes(p.id) ? "♥" : "♡"}</button>
  <div style="flex:1">${esc(p.name)}</div>
  <div class="price"><b>${tk(p.price)}</b>${p.old_price > p.price ? `<s>${tk(p.old_price)}</s>` : ""}</div>
  ${aff
    ? `<a class="btn" href="${esc(aff)}" target="_blank" rel="noopener noreferrer">Buy on Daraz</a>`
    : `${p.in_stock ? `<button class="btn wa" data-a="buy" data-id="${esc(p.id)}">📲 অর্ডার করুন</button>` : `<button class="btn" disabled>স্টকে নেই</button>`}
  ${p.in_stock ? `<button class="btn alt" data-a="add" data-id="${esc(p.id)}">ঝুড়িতে নিন</button>` : ""}`}
  ${isAdmin ? `<button class="btn alt" data-a="share" data-id="${esc(p.id)}">📤 শেয়ার</button>` : ""}
</div>`;
};

const grid = (list, empty = "কোনো পণ্য পাওয়া যায়নি") => (list.length
  ? `<div class="grid">${list.map(card).join("")}</div>`
  : `<p class="center muted">${empty}</p>`);

function header() {
  const u = auth.currentUser;
  const authLabel = isAdmin
    ? "⚙️ অ্যাডমিন"
    : u
      ? `👤 ${esc((u.displayName || "প্রোফাইল").split(" ")[0])}`
      : "লগইন / রেজিস্ট্রেশন";
  return `<header style="${safeImg(S.header) ? `background-image:url('${esc(safeImg(S.header))}')` : ""}">
    <div class="hdr-top">
      <div class="brand" data-a="go" data-v="home">${safeImg(S.logo) ? `<img src="${esc(safeImg(S.logo))}" alt="">` : "🛍️"}<span>${esc(S.name)}</span></div>
      <button class="auth-pill" data-a="go" data-v="account">${authLabel}</button>
    </div>
    ${S.tagline ? `<h2><span>${esc(S.tagline)}</span></h2>` : ""}
    <form class="search" id="search"><input name="q" placeholder="পণ্য খুঁজুন…" value="${esc(queryText)}"><button aria-label="খুঁজুন">🔍</button></form></header>
    ${S.notice ? `<div class="notice">${esc(S.notice)}</div>` : ""}`;
}

const cartItems = () => Object.entries(cart)
  .map(([id, qty]) => ({ p: prods.find((x) => x.id === id), qty }))
  .filter((i) => i.p && i.p.in_stock);

const pages = {
  home: () => `<div class="banner" id="heroBanner">${S.banners.length
    ? S.banners.map((b) => `<img src="${esc(safeImg(b))}" alt="অফার">`).join("")
    : `<div class="hero"><h1>ঘরে বসে বাজার করুন</h1><p>অর্ডার করুন, পৌঁছে দেওয়ার দায়িত্ব আমাদের</p></div>`}</div>
    <div class="title">সব ক্যাটাগরি</div>
    <div class="cats">${cats.map((c) => `<div class="cat" data-a="cat" data-id="${esc(c.id)}">${pic(c.image, c.icon || "📦")}<span>${esc(c.name)}</span></div>`).join("") || `<p class="muted" style="grid-column:1/-1;text-align:center">${isLoading ? "ক্যাটাগরি লোড হচ্ছে…" : "শীঘ্রই ক্যাটাগরি আসছে"}</p>`}</div>
    <h3 class="sec">জনপ্রিয় পণ্য</h3>${grid(prods.slice(0, 20), isLoading ? "পণ্য লোড হচ্ছে…" : "শীঘ্রই পণ্য আসছে")}`,

  all: () => `<h3 class="sec">${esc(arg ? cats.find((c) => c.id === arg)?.name : "সব পণ্য")}</h3>${grid(prods.filter((p) => !arg || p.category_id === arg))}`,

  search: () => `<h3 class="sec">খোঁজার ফলাফল</h3>${grid(prods.filter((p) => (p.name + " " + (p.description || "")).toLowerCase().includes(queryText.toLowerCase())))}`,

  favs: () => `<h3 class="sec">পছন্দের পণ্য</h3>${grid(prods.filter((p) => favs.includes(p.id)), "♡ চিহ্নে চাপ দিলে পণ্য এখানে জমা হবে")}`,

  product: () => {
    const p = prods.find((x) => x.id === arg);
    if (!p) return pages.all();
    const aff = safeUrl(p.affiliateLink);
    const imgs = prodImgs(p);
    const mediaHtml = !imgs.length
      ? pic("", catIcon(p.category_id))
      : imgs.length === 1
        ? `<img src="${esc(imgs[0])}" alt="" style="width:100%;border-radius:12px">`
        : `<div class="pgal" id="pgal">${imgs.map((src) => `<img src="${esc(src)}" alt="">`).join("")}</div>
           <div class="pthumbs">${imgs.map((src, i) => `<img src="${esc(src)}" alt="" class="${i === 0 ? "on" : ""}" data-a="pimg" data-n="${i}">`).join("")}</div>`;
    return `<div class="box">${mediaHtml}
      <h2>${esc(p.name)}</h2><div class="price"><b>${tk(p.price)}</b>${p.old_price > p.price ? `<s>${tk(p.old_price)}</s>` : ""}</div>
      <p style="white-space:pre-wrap">${esc(p.description)}</p>
      ${aff
        ? `<a class="btn" href="${esc(aff)}" target="_blank" rel="noopener noreferrer">Buy on Daraz</a>`
        : `${p.in_stock ? `<button class="btn wa" data-a="buy" data-id="${esc(p.id)}">📲 অর্ডার করুন</button>` : `<button class="btn" disabled>স্টকে নেই</button>`}
      ${p.in_stock ? `<button class="btn alt" data-a="add" data-id="${esc(p.id)}">ঝুড়িতে নিন</button>` : ""}`}
      ${isAdmin ? `<button class="btn alt" data-a="share" data-id="${esc(p.id)}">📤 শেয়ার</button>` : ""}</div>`;
  },

  cart: () => {
    const it = cartItems();
    if (!it.length) return `<p class="center muted">আপনার ঝুড়ি খালি</p>`;
    const sub = it.reduce((a, i) => a + Number(i.p.price) * i.qty, 0);
    const d = Number(S.delivery || 0);
    return `<div class="box">${it.map(({ p, qty }) => `<div class="row">${pic(p.image, catIcon(p.category_id), "thumb")}
      <div class="grow">${esc(p.name)}<br><b>${tk(Number(p.price) * qty)}</b></div>
      <div class="qty row"><button type="button" data-a="qty" data-id="${esc(p.id)}" data-n="-1">−</button>${qty}<button type="button" data-a="qty" data-id="${esc(p.id)}" data-n="1">+</button></div></div>`).join("")}
      <div>পণ্য: ${tk(sub)} · ডেলিভারি: ${tk(d)}<br><b>মোট: ${tk(sub + d)}</b></div></div>
    <form class="box" id="checkout"><h3>ডেলিভারির ঠিকানা</h3>
      <label>আপনার নাম<input name="name" value="${esc(auth.currentUser?.displayName || "")}" required maxlength="80"></label>
      <label>মোবাইল নম্বর<input name="phone" required inputmode="tel" pattern="01[0-9]{9}" maxlength="11" placeholder="01XXXXXXXXX"></label>
      <label>পুরো ঠিকানা<textarea name="address" required maxlength="300" rows="3"></textarea></label>
      <label>পেমেন্ট<select name="payment"><option value="cod">ক্যাশ অন ডেলিভারি</option>${S.bkash ? '<option value="bkash">bKash</option>' : ""}${S.nagad ? '<option value="nagad">Nagad</option>' : ""}</select></label>
      <div id="payinfo"></div>
      <button class="btn wa">📲 অর্ডার করুন (WhatsApp)</button></form>`;
  },

  done: () => `<div class="box center"><h1>✅</h1><h2>অর্ডার প্রস্তুত!</h2><p>অর্ডার নম্বর: <b>#${esc(arg)}</b></p>${waLink
    ? `<a class="btn wa" href="${esc(waLink)}" target="_blank" rel="noopener">📲 WhatsApp-এ অর্ডার পাঠান</a><p><b>WhatsApp খুলে Send ➤ চাপলে আপনার অর্ডার সরাসরি চলে যাবে।</b></p>`
    : `<p>দোকানের WhatsApp নম্বর এখনো বসানো হয়নি।</p>`}
    <p class="muted">আমরা ফোন করে নিশ্চিত করব।</p><button class="btn" data-a="go" data-v="home">আরও কেনাকাটা</button></div>`,

  account: () => admin(),
};

/* ---------- Customer Account & Hidden Admin Panel (rkha04213@gmail.com only) ---------- */
function admin() {
  const u = auth.currentUser;
  if (!u) {
    return `<div class="box">
      <h2>👤 লগইন / রেজিস্ট্রেশন করুন</h2>
      <p class="muted">আপনার Gmail (Google অ্যাকাউন্ট) দিয়ে সহজেই অ্যাকাউন্ট খুলুন বা লগইন করুন। লগইন ছাড়াই আপনি সব পণ্য দেখতে ও অর্ডার করতে পারবেন।</p>
      ${authMsg ? `<div class="err-box">${authMsg}</div>` : ""}
      <button class="btn" data-a="glogin">Google (Gmail) দিয়ে লগইন / রেজিস্ট্রেশন করুন</button>
    </div>`;
  }
  if (!isAdmin) {
    return `<div class="box">
      <h2>👤 আমার অ্যাকাউন্ট</h2>
      <div><b>${esc(u.displayName || "গ্রাহক")}</b><br><span class="muted">${esc(u.email || "")}</span></div>
      <button class="btn alt" data-a="logout">লগ আউট</button>
    </div>
    <h3 class="sec">আমার অর্ডারসমূহ</h3>
    ${orders.map((o) => `<div class="box"><b>#${esc(o.no)} · ${tk(o.total)} · ${esc(o.status)}</b>
      <span class="muted">${esc(o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString("bn-BD") : "")}</span>
      <div>${(Array.isArray(o.items) ? o.items : []).map((i) => `${esc(i.name)} × ${esc(i.qty)} = ${tk(Number(i.price) * Number(i.qty))}`).join("<br>")}</div>
      <div class="muted">📍 ${esc(o.address)}</div></div>`).join("") || `<p class="center muted">আপনার এখনো কোনো অর্ডার নেই।</p>`}`;
  }
  const tabs = [["dash", "হিসাব"], ["products", "পণ্য"], ["categories", "ক্যাটাগরি"], ["orders", "অর্ডার"], ["design", "থিম ও ব্যানার"], ["info", "দোকানের তথ্য"]];
  return `<div class="tabs">${tabs.map(([k, n]) => `<button class="${tab === k ? "on" : ""}" data-a="tab" data-v="${k}">${n}</button>`).join("")}<button data-a="logout">বের হোন</button></div>${panels[tab]()}`;
}

const field = (l, name, val, extra = "") => `<label>${l}<input name="${name}" value="${esc(val)}" ${extra}></label>`;
const listRow = (table, x, sub, icon) => `<div class="row">${pic(x.image, icon, "thumb")}<div class="grow">${esc(x.name)}<br><span class="muted">${sub}</span></div>
  <button data-a="edit" data-id="${esc(x.id)}">✏️</button><button data-a="del" data-t="${table}" data-id="${esc(x.id)}">🗑️</button></div>`;

const panels = {
  dash: () => {
    const good = orders.filter((o) => o.status !== "বাতিল");
    return `<div class="stats">
      <div><b>${prods.length}</b>পণ্য</div>
      <div><b>${orders.length}</b>মোট অর্ডার</div>
      <div><b>${orders.filter((o) => o.status === STATUS[0]).length}</b>নতুন অর্ডার</div>
      <div><b>${tk(good.filter((o) => o.status === STATUS[3]).reduce((a, o) => a + Number(o.total), 0))}</b>সম্পন্ন বিক্রি</div>
    </div>
    ${!cats.length && !prods.length ? `<div class="box"><p class="muted">দোকান এখন খালি। চাইলে এক ক্লিকে নমুনা ক্যাটাগরি ও পণ্য যোগ করতে পারেন:</p><button class="btn" data-a="seed">➕ নমুনা ক্যাটাগরি ও পণ্য যোগ করুন</button></div>` : ""}`;
  },

  products: () => {
    const p = prods.find((x) => x.id === editing) || { in_stock: true };
    const thumbsHtml = draftImgs.map((src, i) => `<div class="pimg-item"><img src="${esc(src)}" alt=""><button type="button" data-a="rmpimg" data-n="${i}" aria-label="মুছুন">×</button></div>`).join("");
    return `<form class="box" id="product"><h3>${editing ? "পণ্য সম্পাদনা" : "নতুন পণ্য যোগ করুন"}</h3>
      <label>📷 গ্যালারি থেকে ছবি (সর্বোচ্চ ৫টি · <span id="pimgCount">${draftImgs.length}</span>/৫)<input type="file" accept="image/*" name="images" multiple></label>
      <div class="pimgs" id="pimgsPreview">${thumbsHtml}</div>
      ${field("পণ্যের নাম", "name", p.name ?? "", "required maxlength=\"150\"")}
      <label>ক্যাটাগরি<select name="category_id"><option value="">ক্যাটাগরি বেছে নিন</option>${cats.map((c) => `<option value="${esc(c.id)}" ${c.id === p.category_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      ${field("বিক্রয় মূল্য (৳)", "price", p.price ?? "", 'type="number" min="0" step="any" required')}
      ${field("আগের দাম (ছাড় দেখাতে চাইলে)", "old_price", p.old_price || "", 'type="number" min="0" step="any"')}
      <label>বিবরণ<textarea name="description" rows="3" maxlength="1000">${esc(p.description)}</textarea></label>
      ${field("Daraz Affiliate Link (Optional)", "affiliateLink", p.affiliateLink ?? "", 'type="url" maxlength="2048" placeholder="https://www.daraz.com.bd/..."')}
      <label>স্টক<select name="in_stock"><option value="1">আছে</option><option value="0" ${p.in_stock ? "" : "selected"}>নেই</option></select></label>
      <button class="btn">সেভ করুন</button>${editing ? `<button type="button" class="btn alt" data-a="cancel">বাতিল</button>` : ""}</form>
    <div class="box">${prods.map((x) => listRow("lt_products", x, tk(x.price) + (x.in_stock ? "" : " · স্টকে নেই"), catIcon(x.category_id))).join("") || "কোনো পণ্য নেই"}</div>`;
  },

  categories: () => {
    const c = cats.find((x) => x.id === editing) || {};
    return `<form class="box" id="category"><h3>${editing ? "ক্যাটাগরি সম্পাদনা" : "নতুন ক্যাটাগরি"}</h3>
      ${picker("image", c.image, "📷 গ্যালারি থেকে ছবি")}
      ${field("নাম", "name", c.name ?? "", "required maxlength=\"80\"")}
      ${field("ইমোজি (ছবি না দিলে)", "icon", c.icon ?? "📦", "maxlength=\"10\"")}
      <button class="btn">সেভ করুন</button>${editing ? `<button type="button" class="btn alt" data-a="cancel">বাতিল</button>` : ""}</form>
    <div class="box">${cats.map((x) => listRow("lt_categories", x, "", x.icon)).join("") || "কোনো ক্যাটাগরি নেই"}</div>`;
  },

  orders: () => orders.map((o) => `<div class="box"><b>#${esc(o.no)} · ${tk(o.total)}</b>
      <span class="muted">${esc(o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString("bn-BD") : "")}</span>
      <div>${esc(o.name)} · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a><br>${esc(o.address)}</div>
      <div>${(Array.isArray(o.items) ? o.items : []).map((i) => `${esc(i.name)} × ${esc(i.qty)} = ${tk(Number(i.price) * Number(i.qty))}`).join("<br>")}</div>
      <div>পেমেন্ট: ${esc(o.payment)} ${o.trx ? "· TrxID: " + esc(o.trx) : ""}</div>
      <select data-status="${esc(o.id)}">${STATUS.map((s) => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>`).join("") || `<p class="center muted">এখনো কোনো অর্ডার নেই</p>`,

  design: () => `<form class="box" id="design"><h3>থিম</h3>
      <label>থিমের রং<input type="color" name="color" value="${esc(S.color)}"></label>
      ${picker("logo", S.logo, "📷 লোগো")}${safeImg(S.logo) ? '<label class="row"><input type="checkbox" name="nologo" style="width:auto">লোগো সরিয়ে দিন</label>' : ""}
      ${picker("header", S.header, "📷 উপরের থিমের ছবি (হেডার)")}${safeImg(S.header) ? '<label class="row"><input type="checkbox" name="noheader" style="width:auto">হেডারের ছবি সরিয়ে দিন</label>' : ""}
      <label>📷 নতুন ব্যানার (সর্বোচ্চ ৪টি, চওড়া ২:১ ছবি ভালো)<input type="file" accept="image/*" name="banners" multiple></label>
      <button class="btn">সেভ করুন</button></form>
    <div class="box"><h3>বর্তমান ব্যানার</h3>${S.banners.map((b, i) => `<div class="row"><img src="${esc(safeImg(b))}" class="grow" style="max-height:100px;object-fit:cover" alt=""><button data-a="delbanner" data-n="${i}">🗑️</button></div>`).join("") || '<span class="muted">কোনো ব্যানার নেই</span>'}</div>`,

  info: () => `<form class="box" id="info">
      ${field("দোকানের নাম", "name", S.name, "required maxlength=\"100\"")}
      ${field("স্লোগান", "tagline", S.tagline, "maxlength=\"200\"")}
      ${field("নোটিশ (খালি রাখলে দেখাবে না)", "notice", S.notice, "maxlength=\"300\"")}
      ${field("ফোন নম্বর", "phone", S.phone, 'inputmode="tel" maxlength="20"')}
      ${field("WhatsApp নম্বর (01XXXXXXXXX)", "whatsapp", S.whatsapp, 'inputmode="tel" maxlength="20"')}
      ${field("Messenger ইউজারনেম (m.me/ এর পরের অংশ)", "messenger", S.messenger, "maxlength=\"80\"")}
      ${field("ডেলিভারি চার্জ (৳)", "delivery", S.delivery, 'type="number" min="0"')}
      ${field("bKash নম্বর", "bkash", S.bkash, 'inputmode="tel" maxlength="20"')}
      ${field("Nagad নম্বর", "nagad", S.nagad, 'inputmode="tel" maxlength="20"')}
      <button class="btn">সেভ করুন</button></form>`,
};

let bannerTimer = null;
function startBannerAutoSlide() {
  clearInterval(bannerTimer);
  bannerTimer = null;
  if (view !== "home") return;
  const el = $("#heroBanner");
  if (!el || el.children.length < 2) return;
  let paused = false;
  const step = () => {
    if (paused || !document.body.contains(el)) return;
    const slides = [...el.children];
    const w = slides[0].offsetWidth || el.clientWidth || 1;
    const cur = Math.round(el.scrollLeft / (w + 10));
    const next = (cur + 1) % slides.length;
    el.scrollTo({ left: slides[next].offsetLeft - el.offsetLeft, behavior: "smooth" });
  };
  el.addEventListener("touchstart", () => { paused = true; }, { passive: true });
  el.addEventListener("pointerdown", () => { paused = true; }, { passive: true });
  const resume = () => { paused = false; };
  el.addEventListener("touchend", resume, { passive: true });
  el.addEventListener("pointerup", resume, { passive: true });
  el.addEventListener("pointercancel", resume, { passive: true });
  bannerTimer = setInterval(step, 3500);
}

function updatePageSEO() {
  const baseName = S.name || "Laksam TAK";
  let title = `${baseName} (লাকসাম TAK) — ${S.tagline || "লাকসামের বিশ্বস্ত অনলাইন শপ"}`;
  let desc = `${baseName} — লাকসাম, কুমিল্লার বিশ্বস্ত অনলাইন শপ। ঘরে বসে অর্ডার করুন, দ্রুত হোম ডেলিভারি পান।`;
  if (view === "all") {
    const catName = arg ? cats.find((c) => c.id === arg)?.name : "সব পণ্য";
    title = `${catName || "সব পণ্য"} | ${baseName}`;
    desc = `${baseName}-এ ${catName || "সব পণ্য"} দেখুন ও ঘরে বসে অর্ডার করুন।`;
  } else if (view === "product") {
    const p = prods.find((x) => x.id === arg);
    if (p) {
      title = `${p.name} (${tk(p.price)}) | ${baseName}`;
      desc = `${p.name} — দাম ${tk(p.price)}। ${(p.description || "").slice(0, 120)} ${baseName}-এ অর্ডার করুন।`;
    }
  } else if (view === "search") {
    title = `"${queryText}" খোঁজার ফলাফল | ${baseName}`;
  } else if (view === "favs") {
    title = `পছন্দের পণ্য | ${baseName}`;
  } else if (view === "cart") {
    title = `অর্ডার ও ঝুড়ি | ${baseName}`;
  } else if (view === "account") {
    title = isAdmin ? `অ্যাডমিন প্যানেল | ${baseName}` : `লগইন ও অ্যাকাউন্ট | ${baseName}`;
  }
  document.title = title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute("content", desc);
  if (typeof window.gtag === "function" && window.GA_MEASUREMENT_ID) {
    window.gtag("event", "page_view", { page_title: title, page_path: `/${view}${arg ? "/" + arg : ""}` });
  }
}

/* ---------- Render & Events ---------- */
function render() {
  updatePageSEO();
  document.documentElement.style.setProperty("--c", /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : DEFAULTS.color);
  $("#app").innerHTML = (view === "account" ? "" : header()) + pages[view]() +
    (view === "home" && S.phone ? `<p class="center">📞 <a href="tel:${esc(S.phone)}">${esc(S.phone)}</a></p>` : "");
  const n = cartItems().reduce((a, i) => a + i.qty, 0);
  $("#nav").innerHTML = [
    ["account", "👤", isAdmin ? "অ্যাডমিন" : auth.currentUser ? "প্রোফাইল" : "লগইন"],
    ["all", "🛍️", "সব পণ্য"],
    ["home", "🏠", "হোম"],
    ["favs", "♡", "পছন্দ", favs.length],
    ["cart", "🛒", "ঝুড়ি", n],
  ].map(([v, i, l, b]) => `<button data-a="go" data-v="${v}"><i>${i}</i>${l}${b !== undefined ? `<span class="badge">${b}</span>` : ""}</button>`).join("");
  const wa = waNum();
  $("#float").innerHTML = view === "account" ? "" :
    (S.messenger ? `<a style="background:#0a7cff" href="https://m.me/${encodeURIComponent(S.messenger)}" target="_blank" rel="noopener">💬</a>` : "") +
    (wa ? `<a style="background:#25d366" href="https://wa.me/${wa}" target="_blank" rel="noopener">WA</a>` : "");
  startBannerAutoSlide();
}

function go(v, a = null) { view = v; arg = a; editing = null; render(); scrollTo(0, 0); }

async function run(fn, ok) {
  try {
    await fn();
    await db.load();
    render();
    if (ok) toast(ok);
  } catch (e) {
    console.error(e);
    const msg = String(e?.message || e);
    toast(msg.includes("Quota limit") ? "আজকের ফ্রি ডাটাবেস লিমিট শেষ হয়েছে — দৈনিক রিসেটের পর আবার চালু হবে" : "সমস্যা: " + msg);
  }
}

function sure(el) {
  if (el.dataset.sure) return true;
  el.dataset.sure = 1;
  toast("মুছতে চাইলে আবার 🗑️ চাপুন");
  setTimeout(() => delete el.dataset.sure, 3500);
  return false;
}

async function googleAdminLogin() {
  authMsg = "";
  if (window.self !== window.top) {
    authMsg = `লগইন উইন্ডো খোলা যায়নি। <a href="${esc(standaloneUrl.toString())}" target="_blank" rel="noopener noreferrer" style="color:#991b1b;text-decoration:underline">Open in Browser to Sign In</a>`;
    render();
    return;
  }
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    isAdmin = isAdminUser(cred.user);
    await db.load();
    render();
    toast(isAdmin ? "অ্যাডমিন লগইন সফল ✅" : "লগইন সফল হয়েছে ✅");
  } catch (err) {
    console.error(err);
    if (POPUP_FALLBACK_CODES.includes(err?.code)) {
      authMsg = `লগইন উইন্ডো ব্লক হয়েছে। <a href="${esc(standaloneUrl.toString())}" target="_blank" rel="noopener noreferrer" style="color:#991b1b;text-decoration:underline">Open in Browser to Sign In</a>`;
    } else {
      authMsg = "লগইন করা যায়নি। আবার চেষ্টা করুন।";
    }
    render();
  }
}

function refreshDraftImgsUI() {
  const box = $("#pimgsPreview");
  const cnt = $("#pimgCount");
  if (cnt) cnt.textContent = String(draftImgs.length);
  if (box) {
    box.innerHTML = draftImgs.map((src, i) => `<div class="pimg-item"><img src="${esc(src)}" alt=""><button type="button" data-a="rmpimg" data-n="${i}" aria-label="মুছুন">×</button></div>`).join("");
  }
}

async function shareProduct(id) {
  if (!isAdmin) return;
  const p = prods.find((x) => x.id === id);
  if (!p) return;
  const url = `${location.origin}${location.pathname}?product=${encodeURIComponent(p.id)}`;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      toast("প্রোডাক্টের লিংক কপি হয়েছে ✅");
      return;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = url;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;left:-9999px";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    toast("প্রোডাক্টের লিংক কপি হয়েছে ✅");
  } catch {
    toast("লিংক: " + url);
  }
}

document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-a]");
  if (!el) return;
  const { a, id, v, n, t } = el.dataset;
  if (a === "go") { draftImgs = []; go(v); }
  else if (a === "cat") go("all", id);
  else if (a === "open") go("product", id);
  else if (a === "share") { await shareProduct(id); }
  else if (a === "pimg") {
    const gal = $("#pgal");
    const idx = Number(n);
    if (gal && gal.children[idx]) gal.children[idx].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    document.querySelectorAll(".pthumbs img").forEach((im, i) => im.classList.toggle("on", i === idx));
  }
  else if (a === "rmpimg") { draftImgs.splice(Number(n), 1); refreshDraftImgsUI(); }
  else if (a === "add") { cart[id] = Math.min(99, (cart[id] || 0) + 1); ls.set("cart", cart); render(); toast("ঝুড়িতে যোগ হয়েছে"); }
  else if (a === "buy") { cart[id] = cart[id] || 1; ls.set("cart", cart); go("cart"); }
  else if (a === "qty") { cart[id] = Math.min(99, (cart[id] || 0) + Number(n)); if (cart[id] <= 0) delete cart[id]; ls.set("cart", cart); render(); }
  else if (a === "fav") { favs = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]; ls.set("favs", favs); render(); }
  else if (a === "tab") { tab = v; editing = null; draftImgs = []; render(); }
  else if (a === "edit") {
    editing = id;
    draftImgs = tab === "products" ? prodImgs(prods.find((x) => x.id === id)) : [];
    render();
    scrollTo(0, 0);
  }
  else if (a === "cancel") { editing = null; draftImgs = []; render(); }
  else if (a === "del") { if (sure(el)) run(() => db.remove(t, id), "মুছে ফেলা হয়েছে"); }
  else if (a === "delbanner") { if (sure(el)) run(() => db.settings({ ...S, banners: S.banners.filter((_, i) => i !== Number(n)) }), "মুছে ফেলা হয়েছে"); }
  else if (a === "glogin") { await googleAdminLogin(); }
  else if (a === "seed") { run(() => db.seedDemo(), "নমুনা ক্যাটাগরি ও পণ্য যোগ হয়েছে ✅"); }
  else if (a === "logout") { await signOut(auth); isAdmin = false; orders = []; authMsg = ""; draftImgs = []; go("home"); }
});

document.addEventListener("change", async (e) => {
  if (e.target.name === "images" && e.target.closest("#product")) {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    if (draftImgs.length >= 5) { toast("সর্বোচ্চ ৫টি ছবি যোগ করা যাবে"); e.target.value = ""; return; }
    toast("ছবি যোগ হচ্ছে…");
    for (const file of files) {
      if (draftImgs.length >= 5) { toast("সর্বোচ্চ ৫টি ছবি যোগ করা হয়েছে"); break; }
      try { draftImgs.push(await shrink(file, 720, 120000)); } catch (err) { toast(err.message || "ছবি পড়া যায়নি"); }
    }
    e.target.value = "";
    refreshDraftImgsUI();
    return;
  }
  if (e.target.name === "payment") {
    const m = e.target.value;
    const num = S[m];
    $("#payinfo").innerHTML = m === "cod" ? "" : `<p><b>${esc(num)}</b> নম্বরে Send Money করুন, তারপর Transaction ID লিখুন।</p><label>Transaction ID<input name="trx" required maxlength="40"></label>`;
  }
  const oid = e.target.dataset.status;
  if (oid) run(() => db.save("lt_orders", { id: oid, status: e.target.value }), "অর্ডারের অবস্থা বদলেছে");
});

document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const d = Object.fromEntries([...new FormData(f)].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, v.trim()]));
  if (f.id === "search") { queryText = d.q; return go(queryText ? "search" : "home"); }
  const btn = f.querySelector("button:not([type=button])");
  if (btn) btn.disabled = true;
  try {
    if (f.id === "checkout") {
      const chosen = cartItems();
      if (!chosen.length) return;
      const no = await db.order({ ...d, trx: d.trx || "" }, chosen);
      waLink = waOrder(no, d, chosen);
      cart = {};
      ls.set("cart", cart);
      go("done", no);
      if (waLink && window.self === window.top) location.href = waLink;
      db.load().catch(() => {});
    } else if (f.id === "product") {
      toast("সেভ হচ্ছে…");
      const imgs = draftImgs.slice(0, 5);
      const row = {
        name: d.name,
        category_id: d.category_id || "",
        price: Number(d.price),
        old_price: Number(d.old_price || 0),
        description: d.description || "",
        affiliateLink: safeUrl(d.affiliateLink),
        in_stock: d.in_stock === "1",
        image: imgs[0] || "",
        images: imgs,
      };
      if (editing) row.id = editing;
      await db.save("lt_products", row);
      editing = null;
      draftImgs = [];
      await db.load();
      render();
      toast("সেভ হয়েছে ✅");
    } else if (f.id === "category") {
      toast("সেভ হচ্ছে…");
      const row = { name: d.name, icon: d.icon || "📦" };
      const img = await fileFrom(f, "image", 800, 300000);
      if (img) row.image = img;
      else if (!editing) row.image = "";
      if (editing) row.id = editing;
      await db.save("lt_categories", row);
      editing = null;
      await db.load();
      render();
      toast("সেভ হয়েছে ✅");
    } else if (f.id === "design") {
      toast("ছবি সেভ হচ্ছে…");
      const next = { ...S, color: d.color };
      const logo = await fileFrom(f, "logo", 320, 90000);
      const head = await fileFrom(f, "header", 900, 140000);
      if (d.nologo) next.logo = "";
      if (logo) next.logo = logo;
      if (d.noheader) next.header = "";
      if (head) next.header = head;
      const added = [];
      for (const file of f.elements.banners.files) {
        if (S.banners.length + added.length >= 4) break;
        added.push(await shrink(file, 960, 140000));
      }
      next.banners = [...S.banners, ...added].slice(0, 4);
      await db.settings(next);
      await db.load();
      render();
      toast("থিম সেভ হয়েছে ✅");
    } else if (f.id === "info") {
      await db.settings({ ...S, ...d, delivery: Number(d.delivery || 0) });
      await db.load();
      render();
      toast("সেভ হয়েছে ✅");
    }
  } catch (err) {
    console.error(err);
    toast("সমস্যা: " + (err.message || "আবার চেষ্টা করুন"));
  } finally {
    if (btn) btn.disabled = false;
  }
});

/* ---------- Boot without old-theme flash ---------- */
(async () => {
  const cached = await readFastCache();
  if (cached) {
    S = { ...DEFAULTS, ...(cached.S || {}), banners: Array.isArray(cached.S?.banners) ? cached.S.banners : [] };
    if (Array.isArray(cached.cats) && cached.cats.length) cats = cached.cats;
    if (Array.isArray(cached.prods) && cached.prods.length) prods = cached.prods;
    isLoading = false;
    revealStore();
    render();
  }
  try {
    await db.load(true);
  } catch (e) {
    console.error(e);
    if (!cats.length) cats = DEFAULT_CATS;
    if (!prods.length) prods = DEFAULT_PRODS;
  } finally {
    isLoading = false;
    revealStore();
    render();
  }
})();

onAuthStateChanged(auth, async (user) => {
  isAdmin = isAdminUser(user);
  if (user) authMsg = "";
  try {
    await db.loadOrders();
    if (themeReady) render();
  } catch (e) {
    console.error(e);
  }
});
