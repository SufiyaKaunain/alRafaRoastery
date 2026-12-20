import React, { useState, useEffect, useRef } from 'react';
import {
  customerLogin,
  customerSignup,
  customerGoogleAuth,
  fetchAuthConfig,
  isValidGoogleClientId,
  trackVisitorEvent,
} from '../api';

let gsiScriptPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      gsiScriptPromise = null;
      reject(new Error('Timed out loading Google Sign-In script.'));
    }, 10000);

    const finishResolve = () => {
      clearTimeout(timeoutId);
      resolve();
    };

    const finishReject = (err) => {
      clearTimeout(timeoutId);
      gsiScriptPromise = null;
      reject(err);
    };

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (window.google?.accounts?.id) {
        finishResolve();
        return;
      }
      if (existing.getAttribute('data-gsi-error') === 'true') {
        existing.remove();
      } else {
        existing.addEventListener('load', finishResolve, { once: true });
        existing.addEventListener(
          'error',
          () => {
            existing.setAttribute('data-gsi-error', 'true');
            finishReject(new Error('Failed to load Google Sign-In script.'));
          },
          { once: true }
        );
        return;
      }
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = finishResolve;
    script.onerror = () => {
      script.setAttribute('data-gsi-error', 'true');
      finishReject(new Error('Failed to load Google Sign-In script.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export default function AuthPanel({
  initialMode = 'login',
  lang = 'en',
  onSuccess = () => {},
  onClose = null,
}) {
  const isAr = lang === 'ar';
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleReady, setGoogleReady] = useState(false);
  const [googleLoadError, setGoogleLoadError] = useState('');

  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const initialClientId = isValidGoogleClientId(envClientId) ? envClientId : '';
  const [googleClientId, setGoogleClientId] = useState(initialClientId);
  const [configResolved, setConfigResolved] = useState(Boolean(initialClientId));

  const googleBtnRef = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  const isArRef = useRef(isAr);
  const initializedClientIdRef = useRef('');

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    isArRef.current = isAr;
  }, [isAr]);

  useEffect(() => {
    if (initialClientId) return;

    let cancelled = false;
    fetchAuthConfig().then((cfg) => {
      if (cancelled) return;
      if (cfg.googleClientId) {
        setGoogleClientId(cfg.googleClientId);
      }
      setConfigResolved(true);
    });

    return () => {
      cancelled = true;
    };
  }, [initialClientId]);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) {
      return;
    }

    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;

        setGoogleLoadError('');

        if (initializedClientIdRef.current !== googleClientId) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: async (response) => {
              if (!response?.credential) {
                setError(
                  isArRef.current
                    ? 'لم يتم استلام رمز Google.'
                    : 'No credential received from Google.'
                );
                return;
              }
              setError('');
              setGoogleLoading(true);
              try {
                const authData = await customerGoogleAuth(response.credential);
                trackVisitorEvent({
                  language: isArRef.current ? 'ar' : 'en',
                  eventType: 'GoogleSignIn',
                  eventDetails: `Google (${authData.email})`,
                  customerName: authData.fullName || '',
                });
                onSuccessRef.current(authData);
              } catch (err) {
                setError(
                  err.message ||
                    (isArRef.current ? 'فشل تسجيل الدخول عبر Google.' : 'Google Sign-In failed.')
                );
              } finally {
                setGoogleLoading(false);
              }
            },
          });
          initializedClientIdRef.current = googleClientId;
        }

        googleBtnRef.current.innerHTML = '';
        const containerWidth =
          googleBtnRef.current.parentElement?.clientWidth ||
          googleBtnRef.current.clientWidth ||
          340;
        const btnWidth = Math.min(360, Math.max(220, containerWidth));
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          width: btnWidth,
          text: mode === 'signup' ? 'signup_with' : 'signin_with',
          locale: isAr ? 'ar' : 'en',
        });
        setGoogleReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setGoogleReady(false);
          setGoogleLoadError(
            err?.message ||
              (isAr
                ? 'تعذر تحميل خدمة Google Sign-In. يرجى التحقق من الاتصال بالإنترنت أو تعطيل مانع الإعلانات.'
                : 'Could not load Google Sign-In. Please check your internet connection or ad blocker.')
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, mode, isAr]);

  const handleFallbackGoogleClick = async () => {
    if (!configResolved) {
      const cfg = await fetchAuthConfig();
      if (cfg.googleClientId) {
        setGoogleClientId(cfg.googleClientId);
        setConfigResolved(true);
        return;
      }
      setConfigResolved(true);
    }

    if (googleLoadError) {
      setError(googleLoadError);
      return;
    }

    setError(
      isAr
        ? 'تسجيل الدخول عبر Google غير مُعد بعد. أضف GOOGLE_CLIENT_ID و VITE_GOOGLE_CLIENT_ID (معرّف عميل OAuth من Google Cloud) في ملف .env وأضف نطاق الموقع إلى Authorized JavaScript origins.'
        : 'Google Sign-In is not configured yet. Add your Google Cloud OAuth Web Client ID to GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID in .env (and allow this origin in Authorized JavaScript origins).'
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setError(isAr ? 'الاسم الكامل مطلوب.' : 'Full name is required.');
        return;
      }
      if (password.length < 6) {
        setError(isAr ? 'يجب أن تكون كلمة المرور 6 أحرف على الأقل.' : 'Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const data =
        mode === 'signup'
          ? await customerSignup(fullName.trim(), email.trim(), password, phone.trim())
          : await customerLogin(email.trim(), password);
      trackVisitorEvent({
        language: isAr ? 'ar' : 'en',
        eventType: mode === 'signup' ? 'CustomerSignup' : 'CustomerLogin',
        eventDetails: `${data.authProvider || 'Local'} (${data.email})`,
        customerName: data.fullName || fullName.trim(),
      });
      onSuccess(data);
    } catch (err) {
      setError(err.message || (isAr ? 'تعذر إتمام العملية.' : 'Authentication failed.'));
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '11px 14px',
    borderRadius: '10px',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid var(--shop-border-strong)',
    color: '#fff',
    fontSize: '0.92rem',
    outline: 'none',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.8rem',
    fontWeight: 600,
    color: 'var(--shop-text-muted)',
    marginBottom: '6px',
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '430px',
        backgroundColor: 'var(--shop-card)',
        border: '1px solid var(--shop-border-strong)',
        borderRadius: '18px',
        padding: '28px 26px',
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        position: 'relative',
      }}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            position: 'absolute',
            top: '16px',
            right: isAr ? 'auto' : '16px',
            left: isAr ? '16px' : 'auto',
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            backgroundColor: 'rgba(255,255,255,0.08)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.1rem',
          }}
        >
          ×
        </button>
      )}

      {/* Title */}
      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '46px',
            height: '46px',
            borderRadius: '50%',
            backgroundColor: 'rgba(200, 155, 92, 0.16)',
            border: '1px solid rgba(200, 155, 92, 0.4)',
            color: 'var(--shop-primary)',
            marginBottom: '10px',
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </div>
        <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#fff', marginBottom: '4px' }}>
          {mode === 'signup'
            ? (isAr ? 'إنشاء حساب جديد' : 'Create Your Account')
            : (isAr ? 'مرحباً بعودتك' : 'Welcome Back')}
        </h2>
        <p style={{ fontSize: '0.84rem', color: 'var(--shop-text-muted)' }}>
          {mode === 'signup'
            ? (isAr ? 'سجل الآن لمتابعة طلباتك من محمص الرفاع' : 'Join Al Rafa Roastery for faster orders & saved details')
            : (isAr ? 'سجل الدخول إلى حسابك في محمص الرفاع' : 'Sign in to your Al Rafa Roastery account')}
        </p>
      </div>

      {/* Mode Switcher */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '6px',
          backgroundColor: 'rgba(0,0,0,0.22)',
          padding: '4px',
          borderRadius: '10px',
          border: '1px solid var(--shop-border)',
          marginBottom: '18px',
        }}
      >
        <button
          type="button"
          onClick={() => { setMode('login'); setError(''); }}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '0.86rem',
            fontWeight: 600,
            backgroundColor: mode === 'login' ? 'var(--shop-primary)' : 'transparent',
            color: mode === 'login' ? 'var(--shop-bg)' : 'var(--shop-text-muted)',
            transition: 'all 0.15s ease',
          }}
        >
          {isAr ? 'تسجيل الدخول' : 'Sign In'}
        </button>
        <button
          type="button"
          onClick={() => { setMode('signup'); setError(''); }}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '0.86rem',
            fontWeight: 600,
            backgroundColor: mode === 'signup' ? 'var(--shop-primary)' : 'transparent',
            color: mode === 'signup' ? 'var(--shop-bg)' : 'var(--shop-text-muted)',
            transition: 'all 0.15s ease',
          }}
        >
          {isAr ? 'حساب جديد' : 'Sign Up'}
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div
          style={{
            padding: '10px 13px',
            borderRadius: '10px',
            backgroundColor: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#fca5a5',
            fontSize: '0.83rem',
            marginBottom: '14px',
            lineHeight: 1.45,
          }}
        >
          {error}
        </div>
      )}

      {/* Google Sign-In Section */}
      <div style={{ marginBottom: '16px' }}>
        {googleClientId && !googleLoadError ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <div
              ref={googleBtnRef}
              style={{
                minHeight: '42px',
                display: 'flex',
                justifyContent: 'center',
                width: '100%',
                opacity: googleLoading ? 0.6 : 1,
                pointerEvents: googleLoading ? 'none' : 'auto',
              }}
            />
            {!googleReady && (
              <div style={{ fontSize: '0.8rem', color: 'var(--shop-text-faint)' }}>
                {isAr ? 'جاري تحميل زر Google...' : 'Loading Google Sign-In...'}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleFallbackGoogleClick}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: '9999px',
              backgroundColor: '#fff',
              color: '#1f2937',
              fontWeight: 600,
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.22 1.15-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.03 21.14 7.21 24 12 24Z" />
              <path fill="#FBBC05" d="M5.03 14c-.25-.72-.39-1.5-.39-2.3s.14-1.58.39-2.3V6.26H1.02A11.96 11.96 0 0 0 0 11.7c0 1.94.46 3.77 1.02 5.44l4.01-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.86 1.02 6.86l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z" />
            </svg>
            <span>{isAr ? 'المتابعة باستخدام Google' : 'Continue with Google'}</span>
          </button>
        )}
      </div>

      {/* Divider */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
        <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--shop-border-strong)' }} />
        <span style={{ fontSize: '0.76rem', color: 'var(--shop-text-faint)', textTransform: 'uppercase' }}>
          {isAr ? 'أو بالبريد الإلكتروني' : 'or with email'}
        </span>
        <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--shop-border-strong)' }} />
      </div>

      {/* Email / Password Form */}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {mode === 'signup' && (
          <div>
            <label style={labelStyle}>{isAr ? 'الاسم الكامل' : 'Full Name'}</label>
            <input
              type="text"
              required
              placeholder={isAr ? 'الاسم الكامل' : 'e.g. Rashid Al Maktoum'}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={inputStyle}
            />
          </div>
        )}

        <div>
          <label style={labelStyle}>{isAr ? 'البريد الإلكتروني' : 'Email Address'}</label>
          <input
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={inputStyle}
          />
        </div>

        {mode === 'signup' && (
          <div>
            <label style={labelStyle}>
              {isAr ? 'رقم الواتساب (اختياري للعروض الحصرية)' : 'WhatsApp Number (optional, for exclusive offers)'}
            </label>
            <input
              type="tel"
              placeholder="+971 50 123 4567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              style={inputStyle}
            />
          </div>
        )}

        <div>
          <label style={labelStyle}>{isAr ? 'كلمة المرور' : 'Password'}</label>
          <div style={{ position: 'relative' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={mode === 'signup' ? 6 : undefined}
              placeholder={mode === 'signup' ? (isAr ? '6 أحرف على الأقل' : 'At least 6 characters') : '••••••••'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ ...inputStyle, paddingRight: isAr ? '14px' : '60px', paddingLeft: isAr ? '60px' : '14px' }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              style={{
                position: 'absolute',
                top: '50%',
                right: isAr ? 'auto' : '12px',
                left: isAr ? '12px' : 'auto',
                transform: 'translateY(-50%)',
                fontSize: '0.76rem',
                fontWeight: 600,
                color: 'var(--shop-primary)',
              }}
            >
              {showPassword ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'إظهار' : 'Show')}
            </button>
          </div>
        </div>

        {mode === 'signup' && (
          <div>
            <label style={labelStyle}>{isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              style={inputStyle}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="btn-primary"
          style={{
            width: '100%',
            padding: '12px',
            marginTop: '4px',
            fontSize: '0.94rem',
            fontWeight: 700,
            opacity: loading || googleLoading ? 0.7 : 1,
          }}
        >
          {loading
            ? (isAr ? 'جاري المعالجة...' : 'Please wait...')
            : mode === 'signup'
              ? (isAr ? 'إنشاء حساب' : 'Create Account')
              : (isAr ? 'تسجيل الدخول' : 'Sign In')}
        </button>
      </form>
    </div>
  );
}
