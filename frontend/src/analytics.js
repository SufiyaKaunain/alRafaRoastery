// External Web Analytics Integration (Google Analytics 4 & Cloudflare Web Analytics)
// Handles full visitor session & pageview tracking externally so the application DB
// does not insert a new row on every page load.

let analyticsInitialized = false;

function cleanConfigValue(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('your_') || lower.includes('xxxxxxxx')) return '';
  return trimmed;
}

export function getExternalAnalyticsConfig() {
  return {
    gaMeasurementId: cleanConfigValue(import.meta.env.VITE_GA_MEASUREMENT_ID),
    cloudflareToken: cleanConfigValue(import.meta.env.VITE_CLOUDFLARE_ANALYTICS_TOKEN),
  };
}

export function initExternalAnalytics() {
  if (analyticsInitialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  analyticsInitialized = true;

  const { gaMeasurementId, cloudflareToken } = getExternalAnalyticsConfig();

  if (gaMeasurementId) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaMeasurementId, {
      send_page_view: false,
      anonymize_ip: true,
    });

    if (!document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}"]`)) {
      const gaScript = document.createElement('script');
      gaScript.async = true;
      gaScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`;
      document.head.appendChild(gaScript);
    }
  }

  if (cloudflareToken && !document.querySelector('script[src*="static.cloudflareinsights.com/beacon.min.js"]')) {
    const cfScript = document.createElement('script');
    cfScript.defer = true;
    cfScript.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    cfScript.setAttribute('data-cf-beacon', JSON.stringify({ token: cloudflareToken }));
    document.head.appendChild(cfScript);
  }
}

export function trackExternalPageView(pagePath, pageTitle) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  const { gaMeasurementId } = getExternalAnalyticsConfig();
  if (!gaMeasurementId) return;

  window.gtag('event', 'page_view', {
    page_path: pagePath || window.location.pathname,
    page_title: pageTitle || document.title,
  });
}

export function trackExternalEvent(eventType, details = '', extra = {}) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  const { gaMeasurementId } = getExternalAnalyticsConfig();
  if (!gaMeasurementId) return;

  const eventMap = {
    ProductView: 'view_item',
    AddToCart: 'add_to_cart',
    WhatsAppOrder: 'purchase',
    ContactInquiry: 'generate_lead',
    CustomerSignup: 'sign_up',
    CustomerLogin: 'login',
    GoogleSignIn: 'login',
  };

  const gaEventName = eventMap[eventType] || 'custom_event';
  window.gtag('event', gaEventName, {
    event_category: eventType,
    event_label: details,
    ...extra,
  });
}
