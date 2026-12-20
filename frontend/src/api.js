import { trackExternalPageView, trackExternalEvent } from './analytics';

// ─── Customer Storefront API Client ──────────────────────────────────
function getApiBase() {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && envUrl.trim() !== '') {
    const clean = envUrl.trim().replace(/\/+$/, '');
    return clean.endsWith('/api') ? clean : `${clean}/api`;
  }
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5000/api';
  }
  return 'https://alrafaroastery.onrender.com/api';
}

const API_ROOT = getApiBase();
const API_BASE = `${API_ROOT}/Products`;

export function normalizeProduct(p) {
  if (!p) return null;
  const id = p.id !== undefined ? p.id : (p.Id !== undefined ? p.Id : Date.now());
  const name = p.name || p.Name || '';
  const nameAr = p.nameAr || p.NameAr || '';
  const category = p.category || p.Category || 'Specialty Roastery';
  const description = p.description || p.Description || '';
  const descriptionAr = p.descriptionAr || p.DescriptionAr || '';
  const variants = p.prodVarients_Pricing || p.ProdVarients_Pricing || p.prodVariants_Pricing || p.ProdVariants_Pricing || p.weightPrices || p.WeightPrices || '';
  const img = p.prodImg || p.ProdImg || p.imageUrl || p.ImageUrl || '/logo-circle.png';
  const highlight = p.highlight || p.Highlight || p.tag || p.Tag || '';
  const price = p.price !== undefined ? p.price : (p.Price !== undefined ? p.Price : 35);
  const origPrice = p.originalPrice !== undefined ? p.originalPrice : (p.OriginalPrice !== undefined ? p.OriginalPrice : null);
  const stock = p.stockQuantity !== undefined ? p.stockQuantity : (p.StockQuantity !== undefined ? p.StockQuantity : 0);
  const weight = p.weight || p.Weight || '';
  const isAvailable = p.isAvailable !== undefined ? p.isAvailable : (p.IsAvailable !== undefined ? p.IsAvailable : true);

  return {
    ...p,
    id,
    Id: id,
    name,
    Name: name,
    nameAr,
    NameAr: nameAr,
    category,
    Category: category,
    description,
    Description: description,
    descriptionAr,
    DescriptionAr: descriptionAr,
    prodVarients_Pricing: variants,
    ProdVarients_Pricing: variants,
    prodVariants_Pricing: variants,
    ProdVariants_Pricing: variants,
    weightPrices: variants,
    WeightPrices: variants,
    prodImg: img,
    ProdImg: img,
    imageUrl: img,
    ImageUrl: img,
    highlight,
    Highlight: highlight,
    tag: highlight,
    Tag: highlight,
    price,
    Price: price,
    originalPrice: origPrice,
    OriginalPrice: origPrice,
    stockQuantity: stock,
    StockQuantity: stock,
    weight,
    Weight: weight,
    isAvailable,
    IsAvailable: isAvailable,
  };
}

function getStoredOverrides() {
  try {
    const raw = localStorage.getItem('alrafa_products_override');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// ─── Products API ────────────────────────────────────────────────────

export async function fetchProducts() {
  let backendProducts = [];
  let backendOk = false;
  try {
    const response = await fetch(API_BASE);
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        backendProducts = data.map(normalizeProduct);
        backendOk = true;
      }
    }
  } catch (err) {
    console.warn('API products fetch warning, loading local sync cache:', err.message);
  }

  if (backendOk) {
    try {
      const backendIdSet = new Set(backendProducts.map(p => p.id));
      const overrides = getStoredOverrides();
      const validOverrides = overrides.filter(o => backendIdSet.has(o.id));
      localStorage.setItem('alrafa_products_override', JSON.stringify(validOverrides));
    } catch {}

    return backendProducts;
  }

  const overrides = getStoredOverrides();
  return overrides.length > 0 ? overrides : backendProducts;
}

export async function fetchProduct(id) {
  try {
    const response = await fetch(`${API_BASE}/${id}`);
    if (response.ok) {
      const data = await response.json();
      return normalizeProduct(data);
    }
  } catch {
    // Fall back to local overrides
  }
  const overrides = getStoredOverrides();
  const found = overrides.find(p => p.id === Number(id));
  if (found) return found;
  throw new Error(`Product #${id} not found.`);
}

export async function checkBackendStatus() {
  try {
    const res = await fetch(API_BASE, { method: 'GET' });
    return res.ok;
  } catch {
    return false;
  }
}

const CATEGORIES_BASE = `${API_ROOT}/categories`;

export async function fetchCategories() {
  try {
    const res = await fetch(CATEGORIES_BASE);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data;
    }
  } catch (err) {
    console.warn('Customer categories fetch note:', err.message);
  }

  return [
    { category_Id: 1, category_name: 'African Single Origin Roasts', category_nameAr: 'محامص إفريقية أحادية المصدر', name: 'African Single Origin Roasts' },
    { category_Id: 2, category_name: 'Arabic & Gulf Heritage Roasts', category_nameAr: 'تحميص التراث العربي والخليجي', name: 'Arabic & Gulf Heritage Roasts' },
    { category_Id: 3, category_name: 'Premium Arabic Sweets', category_nameAr: 'حلويات عربية فاخرة', name: 'Premium Arabic Sweets' },
    { category_Id: 4, category_name: 'Premium Chocolates', category_nameAr: 'شوكولاتة بلجيكية فاخرة', name: 'Premium Chocolates' },
    { category_Id: 5, category_name: 'Luxury Chocolates', category_nameAr: 'شوكولاتة فاخرة', name: 'Luxury Chocolates' },
    { category_Id: 6, category_name: 'Premium Dates', category_nameAr: 'تمور فاخرة ومحشوة', name: 'Premium Dates' },
    { category_Id: 7, category_name: 'Dates & Confections', category_nameAr: 'تمور وحلويات', name: 'Dates & Confections' },
    { category_Id: 8, category_name: 'Premium Nuts & Dry Fruits', category_nameAr: 'مكسرات وفواكه مجففة فاخرة', name: 'Premium Nuts & Dry Fruits' },
    { category_Id: 9, category_name: 'Premium Spices', category_nameAr: 'بهارات وتوابل فاخرة', name: 'Premium Spices' },
    { category_Id: 10, category_name: 'Turkish Specialty Roasts', category_nameAr: 'قهوة تركية مختصة', name: 'Turkish Specialty Roasts' },
    { category_Id: 11, category_name: 'Coffee Beans', category_nameAr: 'حبوب القهوة', name: 'Coffee Beans' },
    { category_Id: 12, category_name: 'Specialty Drinks', category_nameAr: 'مشروبات مختصة', name: 'Specialty Drinks' },
  ];
}

// ─── Visitors & External Analytics Tracking ──────────────────────────

const ACTIVITY_PING_KEY = 'alrafa_last_activity_ping';
const ACTIVITY_THROTTLE_MS = 20 * 60 * 1000; // 20 minutes per active session

export function getOrCreateVisitorSessionId() {
  try {
    let sid = localStorage.getItem('alrafa_visitor_session');
    if (!sid) {
      sid = `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('alrafa_visitor_session', sid);
    }
    return sid;
  } catch {
    return `vis_${Date.now().toString(36)}`;
  }
}

function shouldSendBackendActivityPing(sessionId, eventType, customerName) {
  if (eventType !== 'PageView') return true;
  try {
    const raw = localStorage.getItem(ACTIVITY_PING_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    if (parsed.sessionId !== sessionId) return true;
    if (customerName && parsed.customerName !== customerName) return true;
    return Date.now() - Number(parsed.timestamp || 0) >= ACTIVITY_THROTTLE_MS;
  } catch {
    return true;
  }
}

function markBackendActivityPing(sessionId, customerName) {
  try {
    localStorage.setItem(
      ACTIVITY_PING_KEY,
      JSON.stringify({ sessionId, customerName: customerName || '', timestamp: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

export async function trackVisitorEvent({
  pagePath,
  pageTitle,
  referrer,
  language = 'en',
  eventType = 'PageView',
  eventDetails = '',
  customerName = '',
} = {}) {
  const resolvedPath = pagePath || (typeof window !== 'undefined' ? window.location.pathname : '/');
  const resolvedTitle = pageTitle || (typeof document !== 'undefined' ? document.title : '');

  // Let external analytics (GA4 / Cloudflare) handle full session & pageview tracking
  if (eventType === 'PageView') {
    trackExternalPageView(resolvedPath, resolvedTitle);
  } else {
    trackExternalEvent(eventType, eventDetails, { page_path: resolvedPath, language });
  }

  const sessionId = getOrCreateVisitorSessionId();
  if (!shouldSendBackendActivityPing(sessionId, eventType, customerName)) {
    return;
  }

  try {
    const token = getCustomerToken();
    const headers = {
      'Content-Type': 'application/json',
      'X-Session-Id': sessionId,
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const payload = {
      sessionId,
      pagePath: resolvedPath,
      pageTitle: resolvedTitle,
      referrer: referrer !== undefined ? referrer : (typeof document !== 'undefined' ? document.referrer : ''),
      language,
      eventType,
      eventDetails,
      customerName,
    };

    const res = await fetch(`${API_ROOT}/visitors/track`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      keepalive: true,
    });
    if (res.ok && eventType === 'PageView') {
      markBackendActivityPing(sessionId, customerName);
    }
  } catch {
    // Non-blocking analytics
  }
}

export async function saveCustomerLead(customerData) {
  const res = await fetch(`${API_ROOT}/customers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(customerData),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || 'Failed to save customer details.');
  }
  return await res.json();
}

// ─── Customer Auth API (Email/Password + Google Sign-In) ─────────────

const CUSTOMER_TOKEN_KEY = 'alrafa_customer_token';
const CUSTOMER_USER_KEY = 'alrafa_customer_user';

export function getCustomerToken() {
  try {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getCustomerUser() {
  try {
    const raw = localStorage.getItem(CUSTOMER_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCustomerAuth(authData) {
  try {
    if (authData?.token) {
      localStorage.setItem(CUSTOMER_TOKEN_KEY, authData.token);
    }
    localStorage.setItem(
      CUSTOMER_USER_KEY,
      JSON.stringify({
        fullName: authData?.fullName || '',
        email: authData?.email || '',
        role: authData?.role || 'Customer',
        authProvider: authData?.authProvider || 'Local',
        avatarUrl: authData?.avatarUrl || null,
        phone: authData?.phone || '',
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearCustomerAuth() {
  try {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    localStorage.removeItem(CUSTOMER_USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isCustomerAuthenticated() {
  return !!getCustomerToken();
}

async function parseAuthError(res, fallback) {
  const text = await res.text().catch(() => '');
  if (text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed.message) return parsed.message;
      if (parsed.errors && typeof parsed.errors === 'object') {
        const details = Object.values(parsed.errors).flat().filter(Boolean).join(' ');
        if (details) return details;
      }
      if (parsed.title) return parsed.title;
    } catch {
      return text;
    }
  }
  return res.statusText || fallback;
}

export async function customerSignup(fullName, email, password, phone = '') {
  let res;
  try {
    res = await fetch(`${API_ROOT}/auth/customer/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Id': getOrCreateVisitorSessionId(),
      },
      body: JSON.stringify({ fullName, email, password, phone: phone || null }),
    });
  } catch {
    throw new Error(`Cannot reach backend API (${API_ROOT}). Please try again when the server is running.`);
  }
  if (!res.ok) {
    throw new Error(await parseAuthError(res, 'Failed to create account.'));
  }
  const data = await res.json();
  setCustomerAuth(data);
  return data;
}

export async function customerLogin(email, password) {
  let res;
  try {
    res = await fetch(`${API_ROOT}/auth/customer/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Id': getOrCreateVisitorSessionId(),
      },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error(`Cannot reach backend API (${API_ROOT}). Please try again when the server is running.`);
  }
  if (!res.ok) {
    throw new Error(await parseAuthError(res, 'Invalid email or password.'));
  }
  const data = await res.json();
  setCustomerAuth(data);
  return data;
}

export function isValidGoogleClientId(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('your_') || lower.includes('your_google_oauth')) return false;
  return true;
}

export async function fetchAuthConfig() {
  try {
    const res = await fetch(`${API_ROOT}/auth/config`);
    if (!res.ok) return { googleEnabled: false, googleClientId: '' };
    const data = await res.json();
    const clientId = isValidGoogleClientId(data?.googleClientId) ? data.googleClientId.trim() : '';
    return {
      googleEnabled: Boolean(data?.googleEnabled && clientId),
      googleClientId: clientId,
    };
  } catch {
    return { googleEnabled: false, googleClientId: '' };
  }
}

export async function customerGoogleAuth(credentialOrTokens) {
  const payload =
    typeof credentialOrTokens === 'string'
      ? { idToken: credentialOrTokens }
      : {
          idToken: credentialOrTokens?.idToken || credentialOrTokens?.credential || '',
          accessToken: credentialOrTokens?.accessToken || '',
        };

  let res;
  try {
    res = await fetch(`${API_ROOT}/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Id': getOrCreateVisitorSessionId(),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(`Cannot reach backend API (${API_ROOT}). Please try again when the server is running.`);
  }
  if (!res.ok) {
    throw new Error(await parseAuthError(res, 'Google sign-in failed.'));
  }
  const data = await res.json();
  setCustomerAuth(data);
  return data;
}

export async function refreshCustomerProfile() {
  const token = getCustomerToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_ROOT}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Session-Id': getOrCreateVisitorSessionId(),
      },
    });
    if (res.status === 401 || res.status === 404) {
      clearCustomerAuth();
      return null;
    }
    if (!res.ok) return getCustomerUser();
    const profile = await res.json();
    setCustomerAuth({ token, ...profile });
    return getCustomerUser();
  } catch {
    return getCustomerUser();
  }
}

export async function updateCustomerProfile({ fullName, phone }) {
  const token = getCustomerToken();
  if (!token) throw new Error('Please sign in first.');
  let res;
  try {
    res = await fetch(`${API_ROOT}/auth/me`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Session-Id': getOrCreateVisitorSessionId(),
      },
      body: JSON.stringify({ fullName, phone }),
    });
  } catch {
    throw new Error(`Cannot reach backend API (${API_ROOT}). Please try again when the server is running.`);
  }
  if (!res.ok) {
    throw new Error(await parseAuthError(res, 'Failed to update profile.'));
  }
  const profile = await res.json();
  setCustomerAuth({ token, ...profile });
  return getCustomerUser();
}

export function customerLogout() {
  clearCustomerAuth();
}
