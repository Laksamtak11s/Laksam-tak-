import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore, collection, doc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc,
  serverTimestamp, query, where,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// Firebase Auth pre-authorizes "localhost", not "127.0.0.1".
const standaloneUrl = new URL(window.location.href);
if (standaloneUrl.hostname === '127.0.0.1') {
  standaloneUrl.hostname = 'localhost';
  window.location.replace(standaloneUrl.toString());
}

const ADMIN_EMAIL = 'rkha04213@gmail.com';

const firebaseConfig = await (await fetch('./firebase-applet-config.json')).json();
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const DEFAULT_THEME = {
  primaryColor: '#0f766e',
  accentColor: '#f59e0b',
  bgColor: '#f3f4f6',
  cardColor: '#ffffff',
  textColor: '#111827',
  orderBtnColor: '#16a34a',
  cardRadius: 'rounded',
  gridCols: '2',
  heroStyle: 'gradient',
  fontStyle: 'modern',
  showHero: true,
};

const THEME_PRESETS = [
  { name: 'টিল ক্ল্যাসিক', theme: { ...DEFAULT_THEME } },
  { name: 'রয়্যাল ব্লু', theme: { ...DEFAULT_THEME, primaryColor: '#1d4ed8', accentColor: '#f59e0b', bgColor: '#eff6ff', cardColor: '#ffffff', textColor: '#0f172a', orderBtnColor: '#16a34a' } },
  { name: 'ক্রিমসন লাল', theme: { ...DEFAULT_THEME, primaryColor: '#be123c', accentColor: '#fbbf24', bgColor: '#fff1f2', cardColor: '#ffffff', textColor: '#1f2937', orderBtnColor: '#15803d' } },
  { name: 'এমারেল্ড গ্রিন', theme: { ...DEFAULT_THEME, primaryColor: '#047857', accentColor: '#eab308', bgColor: '#ecfdf5', cardColor: '#ffffff', textColor: '#064e3b', orderBtnColor: '#059669' } },
  { name: 'লাক্সারি ডার্ক', theme: { ...DEFAULT_THEME, primaryColor: '#d97706', accentColor: '#f59e0b', bgColor: '#111827', cardColor: '#1f2937', textColor: '#f9fafb', orderBtnColor: '#16a34a', heroStyle: 'solid' } },
  { name: 'পার্পল মডার্ন', theme: { ...DEFAULT_THEME, primaryColor: '#6d28d9', accentColor: '#ec4899', bgColor: '#f5f3ff', cardColor: '#ffffff', textColor: '#1e1b4b', orderBtnColor: '#16a34a', cardRadius: 'pill' } },
];

const DEFAULT_SETTINGS = {
  storeName: 'TAK BD Laksam',
  heroTitle: 'লাকসামের বিশ্বস্ত অনলাইন শপ',
  heroSubtitle: 'ঘরে বসে অর্ডার করুন, ক্যাশ অন ডেলিভারিতে পণ্য হাতে পেয়ে টাকা পরিশোধ করুন।',
  announcement: '🔥 লাকসাম ও আশেপাশে দ্রুত হোম ডেলিভারি! অর্ডার করতে প্রোডাক্টে চাপ দিন।',
  phone: '01745885098',
  heroImage: '',
  theme: { ...DEFAULT_THEME },
};

const DEMO_PRODUCTS = [
  { name: 'প্রিমিয়াম কটন পাঞ্জাবি', price: 1250, category: 'পোশাক', desc: 'আরামদায়ক সুতি কাপড়, আধুনিক ডিজাইন।', image: 'https://placehold.co/400x400/0f766e/ffffff?text=Panjabi' },
  { name: 'ওয়্যারলেস ইয়ারবাডস', price: 890, category: 'ইলেকট্রনিক্স', desc: 'ক্লিয়ার সাউন্ড ও দীর্ঘস্থায়ী ব্যাটারি ব্যাকআপ।', image: 'https://placehold.co/400x400/1e293b/ffffff?text=Earbuds' },
  { name: 'স্মার্ট ওয়াচ (Waterproof)', price: 1450, category: 'ইলেকট্রনিক্স', desc: 'কল ও মেসেজ নোটিফিকেশন, ফিটনেস ট্র্যাকার।', image: 'https://placehold.co/400x400/b45309/ffffff?text=Smart+Watch' },
];

const PLACEHOLDER_IMG = 'https://placehold.co/400x400/0f766e/ffffff?text=Product';
const ORDER_STATUSES = ['Pending', 'Confirmed', 'Delivered', 'Cancelled'];

let settings = { ...DEFAULT_SETTINGS, theme: { ...DEFAULT_THEME } };
let products = [];
let orders = [];
let cart = [];
let selectedCategory = 'সব';
let currentUploadedImage = '';
let currentHeroImage = '';
let unsubOrders = null;

const $ = (id) => document.getElementById(id);

/* ---------- Helpers ---------- */
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeImg(src) {
  const s = String(src || '');
  return /^(https:\/\/|data:image\/)/.test(s) ? s : PLACEHOLDER_IMG;
}
function isAdminUser(user) {
  return !!user && user.email === ADMIN_EMAIL && user.emailVerified === true;
}
function showBanner(html) {
  const el = $('alertBanner');
  el.innerHTML = html;
  el.classList.add('show');
}
function hideBanner() { $('alertBanner').classList.remove('show'); }

function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid, email: u?.email, emailVerified: u?.emailVerified, isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function reportError(err, fallbackMsg) {
  console.error(err);
  let msg = fallbackMsg;
  try { const info = JSON.parse(err.message); if (info?.error) msg += `\n(${info.error})`; } catch (_) { /* not JSON */ }
  alert(msg);
}

/* ---------- Sign-in ---------- */
const POPUP_FALLBACK_CODES = ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'];

function showOpenInBrowser() {
  showBanner(`সাইন ইন উইন্ডো খোলা যায়নি। <a href="${esc(standaloneUrl.toString())}" target="_blank" rel="noopener noreferrer">Open in Browser to Sign In</a>`);
}

async function ensureSignedIn() {
  if (auth.currentUser) return auth.currentUser;
  if (window.self !== window.top) { showOpenInBrowser(); return null; }
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    hideBanner();
    return cred.user;
  } catch (err) {
    if (POPUP_FALLBACK_CODES.includes(err?.code)) showOpenInBrowser();
    else alert('সাইন ইন করা যায়নি। আবার চেষ্টা করুন।');
    console.error(err);
    return null;
  }
}

/* ---------- Public data (catalog + settings) ---------- */
onSnapshot(doc(db, 'settings', 'store'), (snap) => {
  const raw = snap.exists() ? snap.data() : {};
  settings = {
    ...DEFAULT_SETTINGS,
    ...raw,
    theme: { ...DEFAULT_THEME, ...(raw.theme && typeof raw.theme === 'object' ? raw.theme : {}) },
  };
  renderSettings();
}, (err) => { try { handleFirestoreError(err, 'get', 'settings/store'); } catch (e) { console.error(e); } });

onSnapshot(collection(db, 'products'), (snap) => {
  products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  products.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  renderCategories();
  renderProducts();
  renderAdminProducts();
}, (err) => {
  $('productGrid').innerHTML = '<div class="empty">প্রোডাক্ট লোড করা যায়নি। পেজটি রিলোড করুন।</div>';
  try { handleFirestoreError(err, 'list', 'products'); } catch (e) { console.error(e); }
});

/* ---------- Auth state ---------- */
onAuthStateChanged(auth, (user) => {
  unsubOrders?.();
  unsubOrders = null;
  orders = [];
  $('userInfo').textContent = user ? `👤 ${user.displayName || user.email}` : '';
  $('signOutBtn').style.display = user ? 'inline-block' : 'none';
  if (user && !$('custName').value && user.displayName) $('custName').value = user.displayName;

  if (isAdminUser(user)) {
    unsubOrders = onSnapshot(collection(db, 'orders'), (snap) => {
      orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      orders.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      renderAdminOrders();
    }, (err) => { try { handleFirestoreError(err, 'list', 'orders'); } catch (e) { console.error(e); } });
  }
  renderAdminOrders();
});

/* ---------- Theme & Storefront rendering ---------- */
const RADIUS_MAP = { sharp: '4px', rounded: '12px', pill: '20px' };
const FONT_MAP = {
  modern: "'Segoe UI', system-ui, -apple-system, sans-serif",
  clean: "'Inter', 'Roboto', Arial, sans-serif",
  classic: "Georgia, 'Times New Roman', serif",
};

function applyTheme(t = DEFAULT_THEME) {
  const th = { ...DEFAULT_THEME, ...t };
  const root = document.documentElement.style;
  root.setProperty('--primary', th.primaryColor);
  root.setProperty('--primary-dark', th.primaryColor);
  root.setProperty('--accent', th.accentColor);
  root.setProperty('--bg', th.bgColor);
  root.setProperty('--card', th.cardColor);
  root.setProperty('--text', th.textColor);
  root.setProperty('--wa', th.orderBtnColor);
  root.setProperty('--card-radius', RADIUS_MAP[th.cardRadius] || '12px');
  root.setProperty('--font-family', FONT_MAP[th.fontStyle] || FONT_MAP.modern);

  const heroSec = $('heroSection');
  const heroBox = $('heroBox');
  if (heroSec) heroSec.style.display = th.showHero === false ? 'none' : '';
  if (heroBox) {
    heroBox.classList.remove('hero-solid', 'hero-minimal');
    if (th.heroStyle === 'solid') heroBox.classList.add('hero-solid');
    else if (th.heroStyle === 'minimal') heroBox.classList.add('hero-minimal');
  }
  const grid = $('productGrid');
  if (grid) grid.classList.toggle('cols-1', th.gridCols === '1');
}

function applyHeroImage(imgSrc) {
  const heroBox = $('heroBox');
  const heroImg = $('heroBannerImg');
  const overlay = $('heroOverlay');
  const valid = typeof imgSrc === 'string' && /^(https:\/\/|data:image\/)/.test(imgSrc);
  if (heroImg && heroBox) {
    if (valid) {
      heroImg.src = imgSrc;
      heroImg.style.display = 'block';
      heroBox.classList.add('has-image');
    } else {
      heroImg.removeAttribute('src');
      heroImg.style.display = 'none';
      heroBox.classList.remove('has-image');
    }
  }
  if (overlay) {
    const hasText = Boolean((settings.heroTitle || '').trim() || (settings.heroSubtitle || '').trim());
    overlay.classList.toggle('empty-text', !hasText);
  }
}

function renderSettings() {
  document.title = settings.storeName;
  $('storeNameDisplay').textContent = settings.storeName;
  $('heroTitleDisplay').textContent = settings.heroTitle;
  $('heroSubtitleDisplay').textContent = settings.heroSubtitle;
  $('announcementDisplay').textContent = settings.announcement;
  $('footerInfo').textContent = `© ${new Date().getFullYear()} ${settings.storeName} | WhatsApp: ${settings.phone}`;
  applyTheme(settings.theme);
  applyHeroImage(settings.heroImage || '');
}

function renderCategories() {
  const cats = ['সব', ...new Set(products.map((p) => p.category))];
  if (!cats.includes(selectedCategory)) selectedCategory = 'সব';
  $('categoryTabs').innerHTML = cats.map((c) =>
    `<button class="cat-btn ${selectedCategory === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
  ).join('');
}

function renderProducts() {
  const q = $('searchInput').value.trim().toLowerCase();
  const filtered = products.filter((p) => {
    const matchCat = selectedCategory === 'সব' || p.category === selectedCategory;
    const matchQ = (p.name || '').toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  const grid = $('productGrid');
  if (!filtered.length) {
    grid.innerHTML = '<div class="empty">কোনো প্রোডাক্ট পাওয়া যায়নি।</div>';
    return;
  }
  grid.innerHTML = filtered.map((p) => `
    <div class="card">
      <div class="card-img-wrap">
        <img class="card-img" src="${esc(safeImg(p.image))}" alt="${esc(p.name)}" loading="lazy" />
        <span class="badge">${esc(p.category)}</span>
      </div>
      <div class="card-body">
        <div class="card-title">${esc(p.name)}</div>
        <div class="card-desc">${esc(p.desc)}</div>
        <div class="card-price">৳${esc(p.price)}</div>
        <button class="btn btn-wa" data-order="${esc(p.id)}">📲 অর্ডার করুন</button>
      </div>
    </div>
  `).join('');
}

/* ---------- Order / Cart ---------- */
function orderNow(id) {
  const prod = products.find((p) => p.id === id);
  if (!prod) return;
  const existing = cart.find((i) => i.id === id);
  if (!existing) {
    cart.push({ id: prod.id, name: prod.name, price: Number(prod.price), qty: 1, image: prod.image || '' });
  }
  updateCartBadge();
  openCart();
}

function updateCartBadge() {
  $('cartCount').textContent = cart.reduce((sum, i) => sum + i.qty, 0);
}

function openCart() {
  const itemsEl = $('cartItems');
  if (!cart.length) {
    itemsEl.innerHTML = '<div class="empty">কোনো প্রোডাক্ট নির্বাচন করা হয়নি।</div>';
    $('cartTotal').textContent = '';
    $('checkoutForm').style.display = 'none';
  } else {
    $('checkoutForm').style.display = 'block';
    let total = 0;
    itemsEl.innerHTML = cart.map((item, idx) => {
      const line = item.price * item.qty;
      total += line;
      return `
        <div class="cart-item">
          <div>
            <strong>${esc(item.name)}</strong><br/>
            <small>৳${item.price} × ${item.qty} = ৳${line}</small>
          </div>
          <div class="qty-ctrl">
            <button type="button" class="qty-btn" data-dec="${idx}">−</button>
            <span>${item.qty}</span>
            <button type="button" class="qty-btn" data-inc="${idx}">+</button>
            <button type="button" class="btn btn-danger btn-sm" data-remove="${idx}">মুছুন</button>
          </div>
        </div>`;
    }).join('');
    $('cartTotal').textContent = `মোট বিল: ৳${total}`;
  }
  openModal('cartModal');
}

function formatWaNumber(num) {
  let clean = (num || '').replace(/\D/g, '');
  if (clean.startsWith('01')) clean = '88' + clean;
  return clean;
}

async function submitOrder(e) {
  e.preventDefault();
  if (!cart.length) return;
  const btn = $('checkoutBtn');
  btn.disabled = true;
  try {
    const name = $('custName').value.trim();
    const phone = $('custPhone').value.trim();
    const address = $('custAddress').value.trim();
    const items = cart.slice(0, 50).map(({ id, name, price, qty }) => ({ id, name, price, qty }));
    const total = items.reduce((s, i) => s + i.price * i.qty, 0);

    let orderId = 'ORD-' + Date.now().toString().slice(-6);
    if (auth.currentUser) {
      try {
        const ref = await addDoc(collection(db, 'orders'), {
          ownerId: auth.currentUser.uid,
          customerName: name,
          phone,
          address,
          items,
          total,
          status: 'Pending',
          createdAt: serverTimestamp(),
        });
        orderId = 'ORD-' + ref.id.slice(0, 6).toUpperCase();
      } catch (err) {
        try { handleFirestoreError(err, 'create', 'orders'); } catch (_) { /* continue to WhatsApp */ }
      }
    }

    const itemsText = cart.map((it, i) => {
      let line = `${i + 1}. ${it.name} — ৳${it.price} × ${it.qty} = ৳${it.price * it.qty}`;
      if (it.image && it.image.startsWith('http')) line += `\n   ছবি: ${it.image}`;
      return line;
    }).join('\n');

    const waMessage =
`🛍️ *নতুন অর্ডার - ${settings.storeName}*
🆔 অর্ডার নং: #${orderId}

👤 *কাস্টমারের নাম:* ${name}
📞 *মোবাইল:* ${phone}
📍 *ঠিকানা:* ${address}

📦 *অর্ডারকৃত পণ্য:*
${itemsText}

💰 *মোট বিল:* ৳${total} (ক্যাশ অন ডেলিভারি)`;

    const waUrl = `https://wa.me/${formatWaNumber(settings.phone)}?text=${encodeURIComponent(waMessage)}`;
    $('waLink').href = waUrl;
    $('successOrderId').textContent = `অর্ডার নং: #${orderId}`;

    cart = [];
    updateCartBadge();
    $('checkoutForm').reset();
    closeModal('cartModal');
    openModal('successModal');
    window.location.href = waUrl;
  } catch (err) {
    reportError(err, 'অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।');
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Admin ---------- */
async function openAdmin() {
  const user = await ensureSignedIn();
  if (!user) return;
  if (!isAdminUser(user)) {
    alert('এই Google অ্যাকাউন্টটি অ্যাডমিন নয়।');
    return;
  }
  renderAdminProducts();
  renderAdminOrders();
  fillSettingsForm();
  renderThemePresets();
  fillThemeForm();
  openModal('adminModal');
}

function switchTab(tabId, btn) {
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
  $(tabId).classList.add('active');
  btn.classList.add('active');
}

function handleImageUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxSize = 600;
      let w = img.width, h = img.height;
      if (w > h && w > maxSize) { h *= maxSize / w; w = maxSize; }
      else if (h > maxSize) { w *= maxSize / h; h = maxSize; }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      let quality = 0.8;
      let data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 450000 && quality > 0.3) {
        quality -= 0.1;
        data = canvas.toDataURL('image/jpeg', quality);
      }
      currentUploadedImage = data;
      const preview = $('prodImgPreview');
      preview.src = currentUploadedImage;
      preview.style.display = 'block';
    };
    img.src = evt.target.result;
  };
  reader.readAsDataURL(file);
}

async function saveProduct(e) {
  e.preventDefault();
  const id = $('editProductId').value;
  const data = {
    name: $('prodName').value.trim(),
    price: Number($('prodPrice').value),
    category: $('prodCat').value.trim(),
    desc: $('prodDesc').value.trim(),
    updatedAt: serverTimestamp(),
  };
  const btn = $('saveProdBtn');
  btn.disabled = true;
  try {
    if (id) {
      const existing = products.find((p) => p.id === id);
      data.image = currentUploadedImage || existing?.image || PLACEHOLDER_IMG;
      try { await updateDoc(doc(db, 'products', id), data); }
      catch (err) { handleFirestoreError(err, 'update', `products/${id}`); }
    } else {
      data.image = currentUploadedImage || PLACEHOLDER_IMG;
      data.createdAt = serverTimestamp();
      try { await addDoc(collection(db, 'products'), data); }
      catch (err) { handleFirestoreError(err, 'create', 'products'); }
    }
    resetProductForm();
    alert('প্রোডাক্ট সেভ হয়েছে!');
  } catch (err) {
    reportError(err, 'প্রোডাক্ট সেভ করা যায়নি।');
  } finally {
    btn.disabled = false;
  }
}

function editProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  $('editProductId').value = p.id;
  $('prodName').value = p.name;
  $('prodPrice').value = p.price;
  $('prodCat').value = p.category;
  $('prodDesc').value = p.desc || '';
  currentUploadedImage = '';
  const preview = $('prodImgPreview');
  preview.src = safeImg(p.image);
  preview.style.display = 'block';
  $('saveProdBtn').textContent = 'আপডেট করুন';
  $('productForm').scrollIntoView({ behavior: 'smooth' });
}

async function deleteProduct(id) {
  if (!confirm('এই প্রোডাক্টটি মুছে ফেলতে চান?')) return;
  try {
    try { await deleteDoc(doc(db, 'products', id)); }
    catch (err) { handleFirestoreError(err, 'delete', `products/${id}`); }
  } catch (err) {
    reportError(err, 'প্রোডাক্ট মুছে ফেলা যায়নি।');
  }
}

function resetProductForm() {
  $('productForm').reset();
  $('editProductId').value = '';
  currentUploadedImage = '';
  $('prodImgPreview').style.display = 'none';
  $('saveProdBtn').textContent = 'প্রোডাক্ট যোগ করুন';
}

function renderAdminProducts() {
  const el = $('adminProductList');
  if (!products.length) {
    el.innerHTML = '<div class="empty">কোনো প্রোডাক্ট নেই।</div>';
    return;
  }
  el.innerHTML = products.map((p) => `
    <div class="admin-item">
      <div style="display:flex; align-items:center; gap:10px;">
        <img src="${esc(safeImg(p.image))}" alt="" />
        <div>
          <strong>${esc(p.name)}</strong><br/>
          <small>৳${esc(p.price)} • ${esc(p.category)}</small>
        </div>
      </div>
      <div style="display:flex; gap:6px;">
        <button class="btn btn-secondary btn-sm" data-edit="${esc(p.id)}">এডিট</button>
        <button class="btn btn-danger btn-sm" data-delete="${esc(p.id)}">মুছুন</button>
      </div>
    </div>
  `).join('');
}

function renderAdminOrders() {
  const el = $('adminOrderList');
  if (!orders.length) {
    el.innerHTML = '<div class="empty">এখনো কোনো অর্ডার আসেনি।</div>';
    return;
  }
  el.innerHTML = orders.map((o) => {
    const date = o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString('bn-BD') : '';
    const items = Array.isArray(o.items) ? o.items : [];
    return `
    <div class="order-card">
      <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:6px;">
        <strong>#ORD-${esc(o.id.slice(0, 6).toUpperCase())} — ${esc(o.customerName)}</strong>
        <select data-status="${esc(o.id)}" style="padding:4px 6px; border-radius:6px;">
          ${ORDER_STATUSES.map((s) => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <small>📞 ${esc(o.phone)} | 📍 ${esc(o.address)} | 🕒 ${esc(date)}</small>
      <div style="margin-top:6px; font-size:0.9rem;">
        ${items.map((it) => `${esc(it.name)} (×${esc(it.qty)})`).join(', ')} — <strong>মোট: ৳${esc(o.total)}</strong>
      </div>
    </div>`;
  }).join('');
}

async function updateOrderStatus(id, status) {
  try {
    try { await updateDoc(doc(db, 'orders', id), { status }); }
    catch (err) { handleFirestoreError(err, 'update', `orders/${id}`); }
  } catch (err) {
    reportError(err, 'স্ট্যাটাস আপডেট করা যায়নি।');
  }
}

function fillSettingsForm() {
  $('setStoreName').value = settings.storeName;
  $('setHeroTitle').value = settings.heroTitle;
  $('setHeroSubtitle').value = settings.heroSubtitle;
  $('setAnnouncement').value = settings.announcement;
  $('setPhone').value = settings.phone;
}

function renderThemePresets() {
  const el = $('themePresets');
  if (!el) return;
  el.innerHTML = THEME_PRESETS.map((p, idx) => `
    <button type="button" class="preset-btn" data-preset="${idx}">
      <span class="preset-swatches">
        <span class="preset-dot" style="background:${esc(p.theme.primaryColor)}"></span>
        <span class="preset-dot" style="background:${esc(p.theme.accentColor)}"></span>
        <span class="preset-dot" style="background:${esc(p.theme.bgColor)}"></span>
      </span>
      <span>${esc(p.name)}</span>
    </button>
  `).join('');
}

function syncHeroImgPreview(imgSrc) {
  const preview = $('thHeroImgPreview');
  const removeBtn = $('removeHeroImgBtn');
  const valid = typeof imgSrc === 'string' && /^(https:\/\/|data:image\/)/.test(imgSrc);
  if (valid) {
    preview.src = imgSrc;
    preview.style.display = 'block';
    removeBtn.style.display = 'inline-block';
  } else {
    preview.removeAttribute('src');
    preview.style.display = 'none';
    removeBtn.style.display = 'none';
  }
}

function fillThemeForm(t = settings.theme, heroImg = settings.heroImage || '') {
  const th = { ...DEFAULT_THEME, ...t };
  $('thPrimary').value = th.primaryColor;
  $('thAccent').value = th.accentColor;
  $('thBg').value = th.bgColor;
  $('thCard').value = th.cardColor;
  $('thText').value = th.textColor;
  $('thOrderBtn').value = th.orderBtnColor;
  $('thRadius').value = th.cardRadius;
  $('thGridCols').value = th.gridCols;
  $('thHeroStyle').value = th.heroStyle;
  $('thFont').value = th.fontStyle;
  $('thShowHero').checked = th.showHero !== false;
  if (heroImg !== null) {
    currentHeroImage = heroImg;
    $('thHeroImgInput').value = '';
    syncHeroImgPreview(currentHeroImage);
  }
}

function handleHeroImageUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxW = 1200;
      const maxH = 600;
      let w = img.width;
      let h = img.height;
      if (w > maxW) { h = Math.round(h * (maxW / w)); w = maxW; }
      if (h > maxH) { w = Math.round(w * (maxH / h)); h = maxH; }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      let quality = 0.82;
      let data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 450000 && quality > 0.3) {
        quality -= 0.1;
        data = canvas.toDataURL('image/jpeg', quality);
      }
      currentHeroImage = data;
      syncHeroImgPreview(currentHeroImage);
      applyHeroImage(currentHeroImage);
    };
    img.src = evt.target.result;
  };
  reader.readAsDataURL(file);
}

function removeHeroImage() {
  currentHeroImage = '';
  $('thHeroImgInput').value = '';
  syncHeroImgPreview('');
  applyHeroImage('');
}

function readThemeFromForm() {
  return {
    primaryColor: $('thPrimary').value,
    accentColor: $('thAccent').value,
    bgColor: $('thBg').value,
    cardColor: $('thCard').value,
    textColor: $('thText').value,
    orderBtnColor: $('thOrderBtn').value,
    cardRadius: $('thRadius').value,
    gridCols: $('thGridCols').value,
    heroStyle: $('thHeroStyle').value,
    fontStyle: $('thFont').value,
    showHero: $('thShowHero').checked,
  };
}

async function saveTheme(e) {
  e.preventDefault();
  const theme = readThemeFromForm();
  const data = {
    storeName: settings.storeName,
    heroTitle: settings.heroTitle,
    heroSubtitle: settings.heroSubtitle,
    announcement: settings.announcement,
    phone: settings.phone,
    heroImage: currentHeroImage || '',
    theme,
    updatedAt: serverTimestamp(),
  };
  const btn = $('saveThemeBtn');
  btn.disabled = true;
  try {
    try { await setDoc(doc(db, 'settings', 'store'), data); }
    catch (err) { handleFirestoreError(err, 'write', 'settings/store'); }
    alert('ওয়েবসাইটের থিম, ব্যানার ও ডিজাইন সেভ হয়েছে!');
  } catch (err) {
    reportError(err, 'থিম সেভ করা যায়নি।');
  } finally {
    btn.disabled = false;
  }
}

function resetThemeToDefault() {
  fillThemeForm(DEFAULT_THEME, '');
  applyTheme(DEFAULT_THEME);
  applyHeroImage('');
}

async function saveSettings(e) {
  e.preventDefault();
  const data = {
    storeName: $('setStoreName').value.trim(),
    heroTitle: $('setHeroTitle').value.trim(),
    heroSubtitle: $('setHeroSubtitle').value.trim(),
    announcement: $('setAnnouncement').value.trim(),
    phone: $('setPhone').value.trim(),
    heroImage: settings.heroImage || '',
    theme: { ...DEFAULT_THEME, ...(settings.theme || {}) },
    updatedAt: serverTimestamp(),
  };
  try {
    try { await setDoc(doc(db, 'settings', 'store'), data); }
    catch (err) { handleFirestoreError(err, 'write', 'settings/store'); }
    alert('ওয়েবসাইট ও WhatsApp নম্বর আপডেট হয়েছে!');
  } catch (err) {
    reportError(err, 'সেটিংস সেভ করা যায়নি।');
  }
}

function exportBackup() {
  const data = { settings, products, orders };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'tak-bd-laksam-backup.json';
  a.click();
}

async function seedDemoProducts() {
  if (!confirm('৩টি ডেমো প্রোডাক্ট যোগ করতে চান?')) return;
  try {
    for (const p of DEMO_PRODUCTS) {
      try { await addDoc(collection(db, 'products'), { ...p, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); }
      catch (err) { handleFirestoreError(err, 'create', 'products'); }
    }
  } catch (err) {
    reportError(err, 'ডেমো প্রোডাক্ট যোগ করা যায়নি।');
  }
}

function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) {
  $(id).classList.remove('open');
  if (id === 'adminModal') {
    applyTheme(settings.theme);
    applyHeroImage(settings.heroImage || '');
  }
}

/* ---------- Event wiring ---------- */
$('cartBtn').addEventListener('click', openCart);
$('searchInput').addEventListener('input', renderProducts);
$('adminBtn').addEventListener('click', openAdmin);
$('signOutBtn').addEventListener('click', () => { closeModal('adminModal'); signOut(auth); });
$('checkoutForm').addEventListener('submit', submitOrder);
$('productForm').addEventListener('submit', saveProduct);
$('resetProdBtn').addEventListener('click', resetProductForm);
$('prodImageInput').addEventListener('change', handleImageUpload);
$('settingsForm').addEventListener('submit', saveSettings);
$('themeForm').addEventListener('submit', saveTheme);
$('themeForm').addEventListener('input', () => applyTheme(readThemeFromForm()));
$('themeForm').addEventListener('change', () => applyTheme(readThemeFromForm()));
$('thHeroImgInput').addEventListener('change', handleHeroImageUpload);
$('removeHeroImgBtn').addEventListener('click', removeHeroImage);
$('resetThemeBtn').addEventListener('click', resetThemeToDefault);
$('themePresets').addEventListener('click', (e) => {
  const b = e.target.closest('[data-preset]');
  if (!b) return;
  const preset = THEME_PRESETS[Number(b.dataset.preset)];
  if (!preset) return;
  fillThemeForm(preset.theme, null);
  applyTheme(preset.theme);
});
$('exportBtn').addEventListener('click', exportBackup);
$('seedBtn').addEventListener('click', seedDemoProducts);

$('categoryTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  selectedCategory = b.dataset.cat;
  renderCategories();
  renderProducts();
});
$('productGrid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-order]');
  if (b) orderNow(b.dataset.order);
});
$('cartItems').addEventListener('click', (e) => {
  const inc = e.target.closest('[data-inc]');
  if (inc) {
    const i = Number(inc.dataset.inc);
    if (cart[i]) cart[i].qty += 1;
    updateCartBadge();
    return openCart();
  }
  const dec = e.target.closest('[data-dec]');
  if (dec) {
    const i = Number(dec.dataset.dec);
    if (cart[i]) {
      cart[i].qty -= 1;
      if (cart[i].qty <= 0) cart.splice(i, 1);
    }
    updateCartBadge();
    return openCart();
  }
  const b = e.target.closest('[data-remove]');
  if (!b) return;
  cart.splice(Number(b.dataset.remove), 1);
  updateCartBadge();
  openCart();
});
$('adminProductList').addEventListener('click', (e) => {
  const ed = e.target.closest('[data-edit]');
  if (ed) return editProduct(ed.dataset.edit);
  const del = e.target.closest('[data-delete]');
  if (del) deleteProduct(del.dataset.delete);
});
$('adminOrderList').addEventListener('change', (e) => {
  const s = e.target.closest('[data-status]');
  if (s) updateOrderStatus(s.dataset.status, s.value);
});
document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab, b)));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
document.querySelectorAll('.modal-backdrop').forEach((bd) => {
  bd.addEventListener('click', (e) => { if (e.target === bd) closeModal(bd.id); });
});

renderSettings();
