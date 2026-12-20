import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageCircle, Send, Users, Sparkles, Search, RefreshCw,
  CheckCircle, AlertCircle, Phone, Mail, ShoppingBag, Clock,
  Copy, ExternalLink, Plus, X, History, Zap, MapPin, Edit2
} from 'lucide-react';
import {
  fetchOfferAudience,
  fetchCustomers,
  updateOfferRecipientPhone,
  updateCustomer,
  logManualWhatsAppOffer,
  sendCloudWhatsAppOffers,
  fetchWhatsAppOfferHistory,
} from '../api';

const OFFER_TEMPLATES = [
  {
    id: 'flash-sale',
    label: 'Weekend Flash Offer (20% OFF)',
    title: 'Weekend Flash Sale - 20% OFF',
    promoCode: 'RAFA20',
    message:
      'Assalamu Alaikum {firstName}! ☕✨\n\n*Al Rafa Roastery Weekend Special:* Enjoy *20% OFF* on all fresh Arabic Coffee, Belgian Chocolates & Gourmet Nuts!\n\nUse code *RAFA20* when ordering.\nOrder now: {storeUrl}',
  },
  {
    id: 'fresh-roast',
    label: 'Fresh Roast Drop',
    title: 'Freshly Roasted Emirati & Single Origin Drop',
    promoCode: '',
    message:
      'Hello {firstName}! 🔥☕\n\nA fresh batch of *Emirati Heritage Arabic Coffee* and *Ethiopian Yirgacheffe* just came off our roaster in Ras Al Khaimah!\n\nReply here with your weight preference (250g / 500g / 1kg) or browse: {storeUrl}',
  },
  {
    id: 'vip-gifts',
    label: 'Luxury Gift Boxes & Dates',
    title: 'Luxury Chocolates & Stuffed Dates Offer',
    promoCode: 'VIPGIFT',
    message:
      'Hi {firstName}! 🎁🍫\n\nTreat yourself or someone special with *free gift wrapping* + *15% OFF* on our Luxury Belgian Chocolate & Royal Stuffed Dates boxes (Code: *VIPGIFT*).\n\nExplore here: {storeUrl}',
  },
  {
    id: 'winback',
    label: 'VIP Welcome Back Treat',
    title: 'Exclusive VIP Customer Treat',
    promoCode: 'WELCOMEBACK',
    message:
      'Hello {firstName}! 🌟\n\nThank you for being part of *Al Rafa Roastery*! As a valued member, enjoy a special *AED 15 OFF* your next order over AED 100 with code *WELCOMEBACK*.\n\nShop anytime: {storeUrl}',
  },
];

function personalizeMessage(template, recipient, storeUrl) {
  const fullName = (recipient?.fullName || 'Valued Customer').trim();
  const firstName = fullName.split(/\s+/)[0] || fullName;
  return (template || '')
    .replace(/\{name\}/gi, fullName)
    .replace(/\{firstName\}/gi, firstName)
    .replace(/\{storeUrl\}/gi, storeUrl);
}

function normalizeWhatsAppDigitsClient(rawPhone) {
  if (!rawPhone || typeof rawPhone !== 'string') return '';
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('05')) digits = `971${digits.slice(1)}`;
  else if (digits.length === 9 && digits.startsWith('5')) digits = `971${digits}`;
  if (digits.length < 7 || digits.length > 15) return '';
  return digits;
}

function mapCustomerFallbackToAudience(customers) {
  return (customers || []).map((c) => {
    const digits = normalizeWhatsAppDigitsClient(c.phone);
    return {
      key: `customer_${c.id}`,
      customerId: c.id,
      userId: null,
      fullName: c.fullName || 'Customer',
      email: c.email || null,
      phone: c.phone || null,
      whatsAppDigits: digits || null,
      hasPhone: Boolean(digits),
      deliveryAddress: c.deliveryAddress || null,
      notes: c.notes || null,
      segment: (c.totalOrders || 0) > 0 ? 'Previous Customer' : 'Customer Lead',
      source: c.source || 'Website',
      totalOrders: c.totalOrders || 0,
      totalSpent: Number(c.totalSpent || 0),
      lastOrderedItems: c.lastOrderedItems || null,
      lastOrderAt: c.lastOrderAt || null,
      lastActiveAt: c.lastActiveAt || c.lastOrderAt || c.updatedAt || c.createdAt,
      lastBrowser: c.lastBrowser || null,
      createdAt: c.createdAt || null,
      updatedAt: c.updatedAt || null,
    };
  });
}

export default function WhatsAppOffersManager() {
  const storeUrl =
    import.meta.env.VITE_STORE_URL || 'https://al-rafa-roastery-afhyb7jjp-sufiya3.vercel.app';

  const [loading, setLoading] = useState(true);
  const [audience, setAudience] = useState([]);
  const [summary, setSummary] = useState({
    totalAudience: 0,
    reachableCount: 0,
    missingPhoneCount: 0,
    previousCustomersCount: 0,
    loggedInUsersCount: 0,
    repeatBuyersCount: 0,
  });
  const [cloudApiConfigured, setCloudApiConfigured] = useState(false);
  const [history, setHistory] = useState([]);

  // Composer state
  const [offerTitle, setOfferTitle] = useState(OFFER_TEMPLATES[0].title);
  const [messageTemplate, setMessageTemplate] = useState(OFFER_TEMPLATES[0].message);

  // Audience filtering & selection
  const [segmentFilter, setSegmentFilter] = useState('ALL'); // ALL | REACHABLE | CUSTOMERS | LOGGED_IN | REPEAT | MISSING_PHONE
  const [search, setSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [sentKeysInSession, setSentKeysInSession] = useState([]);
  const [loadError, setLoadError] = useState('');

  // Sending & modal state
  const [sendingCloud, setSendingCloud] = useState(false);
  const [toast, setToast] = useState(null);
  const [editingPhoneTarget, setEditingPhoneTarget] = useState(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [audData, histData] = await Promise.all([
        fetchOfferAudience(),
        fetchWhatsAppOfferHistory(80).catch(() => []),
      ]);
      const list = Array.isArray(audData?.audience) ? audData.audience : [];
      setAudience(list);
      if (audData?.summary) setSummary(audData.summary);
      setCloudApiConfigured(Boolean(audData?.cloudApiConfigured));
      setHistory(Array.isArray(histData) ? histData : []);

      setSelectedKeys((prev) => {
        if (prev.length > 0) return prev;
        return list.filter((r) => r.hasPhone).map((r) => r.key);
      });
    } catch (primaryErr) {
      // Fallback directly to Customers table if /whatsapp-offers/audience fails
      try {
        const custRes = await fetchCustomers();
        const fallbackList = mapCustomerFallbackToAudience(custRes?.customers);
        setAudience(fallbackList);
        setSummary({
          totalAudience: fallbackList.length,
          reachableCount: fallbackList.filter((r) => r.hasPhone).length,
          missingPhoneCount: fallbackList.filter((r) => !r.hasPhone).length,
          previousCustomersCount: fallbackList.length,
          loggedInUsersCount: 0,
          repeatBuyersCount: fallbackList.filter((r) => r.totalOrders > 1).length,
        });
        setSelectedKeys((prev) => {
          if (prev.length > 0) return prev;
          return fallbackList.filter((r) => r.hasPhone).map((r) => r.key);
        });
      } catch {
        const msg = primaryErr.message || 'Failed to load offer audience.';
        setLoadError(msg);
        showToast(msg, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredAudience = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audience.filter((r) => {
      if (segmentFilter === 'REACHABLE' && !r.hasPhone) return false;
      if (segmentFilter === 'CUSTOMERS' && !r.customerId) return false;
      if (segmentFilter === 'LOGGED_IN' && !r.userId) return false;
      if (segmentFilter === 'REPEAT' && (r.totalOrders || 0) <= 1) return false;
      if (segmentFilter === 'MISSING_PHONE' && r.hasPhone) return false;

      if (!q) return true;
      return (
        (r.fullName || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q) ||
        (r.deliveryAddress || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q) ||
        (r.source || '').toLowerCase().includes(q) ||
        (r.segment || '').toLowerCase().includes(q) ||
        (r.lastOrderedItems || '').toLowerCase().includes(q)
      );
    });
  }, [audience, segmentFilter, search]);

  const selectedReachable = useMemo(() => {
    const selectedSet = new Set(selectedKeys);
    return audience.filter((r) => r.hasPhone && selectedSet.has(r.key));
  }, [audience, selectedKeys]);

  const unsentQueue = useMemo(() => {
    const sentSet = new Set(sentKeysInSession);
    return selectedReachable.filter((r) => !sentSet.has(r.key));
  }, [selectedReachable, sentKeysInSession]);

  const previewRecipient = selectedReachable[0] || audience[0] || { fullName: 'Rashid Al Maktoum' };
  const previewText = personalizeMessage(messageTemplate, previewRecipient, storeUrl);

  const toggleSelect = (key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectAllVisibleReachable = () => {
    const keys = filteredAudience.filter((r) => r.hasPhone).map((r) => r.key);
    setSelectedKeys((prev) => Array.from(new Set([...prev, ...keys])));
  };

  const clearSelection = () => {
    setSelectedKeys([]);
  };

  const applyTemplate = (tpl) => {
    setOfferTitle(tpl.title);
    setMessageTemplate(tpl.message);
    setSentKeysInSession([]);
  };

  const sendSingleViaWhatsAppWeb = async (recipient) => {
    if (!recipient?.whatsAppDigits) return;
    if (!messageTemplate.trim()) {
      showToast('Please enter an offer message before sending.', 'error');
      return;
    }

    const body = personalizeMessage(messageTemplate, recipient, storeUrl);
    const url = `https://wa.me/${recipient.whatsAppDigits}?text=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener,noreferrer');

    setSentKeysInSession((prev) => (prev.includes(recipient.key) ? prev : [...prev, recipient.key]));

    try {
      await logManualWhatsAppOffer({
        offerTitle: offerTitle.trim() || 'Special Offer',
        messageBody: body,
        recipient: {
          customerId: recipient.customerId,
          userId: recipient.userId,
          fullName: recipient.fullName,
          phone: recipient.whatsAppDigits,
          email: recipient.email,
          segment: recipient.segment,
        },
      });
      const updatedHist = await fetchWhatsAppOfferHistory(80);
      if (Array.isArray(updatedHist)) setHistory(updatedHist);
    } catch {
      // Non-blocking audit log
    }
  };

  const handleSendNextInQueue = async () => {
    if (unsentQueue.length === 0) {
      showToast('All selected recipients have already been opened in WhatsApp!', 'info');
      return;
    }
    await sendSingleViaWhatsAppWeb(unsentQueue[0]);
  };

  const handleCopyBroadcastNumbers = async () => {
    if (selectedReachable.length === 0) {
      showToast('Select at least one recipient with a WhatsApp number.', 'error');
      return;
    }
    const text = selectedReachable
      .map((r) => `${r.fullName} — +${r.whatsAppDigits}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${selectedReachable.length} WhatsApp contact(s) to clipboard.`, 'success');
    } catch {
      showToast('Unable to copy to clipboard.', 'error');
    }
  };

  const handleCloudBulkSend = async () => {
    if (selectedReachable.length === 0) {
      showToast('Select at least one recipient with a WhatsApp number.', 'error');
      return;
    }
    if (!messageTemplate.trim()) {
      showToast('Offer message cannot be empty.', 'error');
      return;
    }

    setSendingCloud(true);
    try {
      const res = await sendCloudWhatsAppOffers({
        offerTitle: offerTitle.trim() || 'Special Offer',
        messageTemplate,
        recipients: selectedReachable.map((r) => ({
          customerId: r.customerId,
          userId: r.userId,
          fullName: r.fullName,
          phone: r.whatsAppDigits,
          email: r.email,
          segment: r.segment,
        })),
      });
      showToast(
        `Cloud API broadcast complete: ${res.sentCount} sent, ${res.failedCount} failed.`,
        res.failedCount > 0 ? 'info' : 'success'
      );
      setSentKeysInSession((prev) =>
        Array.from(new Set([...prev, ...selectedReachable.map((r) => r.key)]))
      );
      await loadData();
    } catch (err) {
      showToast(err.message || 'Cloud API broadcast failed.', 'error');
    } finally {
      setSendingCloud(false);
    }
  };

  const openPhoneModal = (recipient) => {
    setEditingPhoneTarget(recipient);
    setPhoneInput(recipient.phone || '');
    setPhoneError('');
  };

  const handleSaveRecipientPhone = async (e) => {
    e.preventDefault();
    if (!editingPhoneTarget) return;
    setSavingPhone(true);
    setPhoneError('');
    try {
      try {
        await updateOfferRecipientPhone({
          customerId: editingPhoneTarget.customerId,
          userId: editingPhoneTarget.userId,
          email: editingPhoneTarget.email,
          phone: phoneInput.trim(),
        });
      } catch (err) {
        if (editingPhoneTarget.customerId) {
          await updateCustomer(editingPhoneTarget.customerId, {
            fullName: editingPhoneTarget.fullName,
            phone: phoneInput.trim(),
            email: editingPhoneTarget.email,
            deliveryAddress: editingPhoneTarget.deliveryAddress,
            notes: editingPhoneTarget.notes,
            source: editingPhoneTarget.source,
          });
        } else {
          throw err;
        }
      }
      showToast(`Saved WhatsApp number for ${editingPhoneTarget.fullName}.`, 'success');
      setEditingPhoneTarget(null);
      await loadData();
    } catch (err) {
      setPhoneError(err.message || 'Invalid phone number.');
    } finally {
      setSavingPhone(false);
    }
  };

  const formatDateTime = (iso) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div style={{ paddingBottom: '48px' }}>
      {/* Toast */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            right: '24px',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 20px',
            borderRadius: '12px',
            background: toast.type === 'error' ? '#EF4444' : toast.type === 'info' ? '#3B82F6' : '#10B981',
            color: '#FFFFFF',
            fontSize: '0.9rem',
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle size={18} />}
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div>
          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '1.75rem',
              fontWeight: 800,
              color: '#111827',
              marginBottom: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <MessageCircle size={25} color="#16A34A" /> WhatsApp Offers &amp; Promotions
          </h2>
          <p style={{ color: '#6B7280', fontSize: '0.92rem' }}>
            Send personalized WhatsApp offer messages to all previous customers and signed-in / registered users.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '9999px',
              border: '1px solid #D1D5DB',
              background: showHistory ? '#35251B' : '#FFFFFF',
              color: showHistory ? '#F7F1E8' : '#374151',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <History size={15} /> Sent History ({history.length})
          </button>

          <button
            type="button"
            onClick={loadData}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '9999px',
              border: '1px solid #D1D5DB',
              background: '#FFFFFF',
              color: '#374151',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: '#fff', borderRadius: '14px', padding: '18px 20px', border: '1px solid #E5E7EB' }}>
          <div style={{ fontSize: '0.78rem', color: '#6B7280', fontWeight: 600 }}>Total Customers &amp; Users</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#111827', marginTop: '4px' }}>
            {summary.totalAudience}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>
            {summary.previousCustomersCount} customers · {summary.loggedInUsersCount} registered users
          </div>
        </div>

        <div style={{ background: '#ECFDF5', borderRadius: '14px', padding: '18px 20px', border: '1px solid #A7F3D0' }}>
          <div style={{ fontSize: '0.78rem', color: '#065F46', fontWeight: 700 }}>Reachable on WhatsApp</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#059669', marginTop: '4px' }}>
            {summary.reachableCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#047857' }}>Ready to receive offers now</div>
        </div>

        <div style={{ background: '#FFF8F0', borderRadius: '14px', padding: '18px 20px', border: '1px solid #FDE68A' }}>
          <div style={{ fontSize: '0.78rem', color: '#92400E', fontWeight: 700 }}>Repeat VIP Buyers</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#B45309', marginTop: '4px' }}>
            {summary.repeatBuyersCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#B45309' }}>2+ previous orders</div>
        </div>

        <div style={{ background: '#fff', borderRadius: '14px', padding: '18px 20px', border: '1px solid #E5E7EB' }}>
          <div style={{ fontSize: '0.78rem', color: '#6B7280', fontWeight: 600 }}>Missing WhatsApp Number</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#374151', marginTop: '4px' }}>
            {summary.missingPhoneCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>Click &quot;+ Add Phone&quot; below anytime</div>
        </div>
      </div>

      {/* Composer + Live Preview Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '20px',
          marginBottom: '24px',
        }}
      >
        {/* Left: Offer Composer */}
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E5E7EB',
            padding: '22px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#111827', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <Sparkles size={18} color="#C89B6A" /> Compose Exciting Offer
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>
              Supports <code>{'{firstName}'}</code>, <code>{'{name}'}</code>, <code>{'{storeUrl}'}</code>
            </span>
          </div>

          {/* Quick Templates */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
            {OFFER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: offerTitle === tpl.title ? '1px solid #C89B6A' : '1px solid #E5E7EB',
                  background: offerTitle === tpl.title ? '#FFF8F0' : '#F9FAFB',
                  color: offerTitle === tpl.title ? '#92400E' : '#374151',
                }}
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#374151', marginBottom: '5px' }}>
              Campaign / Offer Title
            </label>
            <input
              type="text"
              value={offerTitle}
              onChange={(e) => setOfferTitle(e.target.value)}
              placeholder="e.g. Weekend Flash Sale - 20% OFF"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #D1D5DB',
                fontSize: '0.9rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#374151', marginBottom: '5px' }}>
              WhatsApp Offer Message
            </label>
            <textarea
              rows={6}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              placeholder="Write your exciting offer message..."
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #D1D5DB',
                fontSize: '0.9rem',
                lineHeight: 1.5,
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>
        </div>

        {/* Right: WhatsApp Preview & Campaign Launcher */}
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E5E7EB',
            padding: '22px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                Live Message Preview
              </h3>
              <span style={{ fontSize: '0.76rem', color: '#059669', fontWeight: 700 }}>
                Preview for: {previewRecipient.fullName}
              </span>
            </div>

            <div
              style={{
                background: '#ECE5DD',
                borderRadius: '12px',
                padding: '16px',
                border: '1px solid #D1D5DB',
              }}
            >
              <div
                style={{
                  background: '#DCF8C6',
                  color: '#111827',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  fontSize: '0.86rem',
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                }}
              >
                {previewText || 'Type your offer message to preview it here...'}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSendNextInQueue}
                disabled={selectedReachable.length === 0}
                style={{
                  flex: 1,
                  minWidth: '210px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '12px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: selectedReachable.length === 0 ? '#D1D5DB' : '#16A34A',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.92rem',
                  cursor: selectedReachable.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                <Send size={17} />
                {unsentQueue.length > 0
                  ? `Send Next in WhatsApp (${unsentQueue.length} of ${selectedReachable.length} left)`
                  : `All ${selectedReachable.length} Opened — Reset`}
              </button>

              {unsentQueue.length === 0 && selectedReachable.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSentKeysInSession([])}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid #D1D5DB',
                    background: '#F9FAFB',
                    color: '#374151',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Reset Queue
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyBroadcastNumbers}
                disabled={selectedReachable.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                  color: '#374151',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: selectedReachable.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                <Copy size={15} /> Copy List
              </button>
            </div>

            {cloudApiConfigured ? (
              <button
                type="button"
                onClick={handleCloudBulkSend}
                disabled={sendingCloud || selectedReachable.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '11px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#35251B',
                  color: '#F7F1E8',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  cursor: sendingCloud || selectedReachable.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                <Zap size={16} color="#C89B6A" />
                {sendingCloud
                  ? 'Sending via WhatsApp Cloud API...'
                  : `Send All (${selectedReachable.length}) via WhatsApp Cloud API`}
              </button>
            ) : (
              <div style={{ fontSize: '0.78rem', color: '#6B7280', background: '#F9FAFB', padding: '8px 12px', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
                <strong>WhatsApp Web mode active:</strong> Click <em>Send Next in WhatsApp</em> or any customer&apos;s <em>Send</em> button to open WhatsApp with the pre-filled personalized offer. (Optional: set <code>WHATSAPP_ACCESS_TOKEN</code> &amp; <code>WHATSAPP_PHONE_NUMBER_ID</code> in <code>.env</code> for automated Cloud API bulk sending.)
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Campaign History Drawer/Section */}
      {showHistory && (
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E5E7EB',
            padding: '20px',
            marginBottom: '24px',
          }}
        >
          <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#111827', marginBottom: '12px' }}>
            Recent WhatsApp Offer Sends
          </h3>
          {history.length === 0 ? (
            <div style={{ fontSize: '0.86rem', color: '#9CA3AF' }}>No offers sent yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                    <th style={{ padding: '10px 12px' }}>Recipient</th>
                    <th style={{ padding: '10px 12px' }}>Phone</th>
                    <th style={{ padding: '10px 12px' }}>Offer Title</th>
                    <th style={{ padding: '10px 12px' }}>Segment</th>
                    <th style={{ padding: '10px 12px' }}>Mode / Status</th>
                    <th style={{ padding: '10px 12px' }}>Sent At</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{h.recipientName}</td>
                      <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>+{h.recipientPhone}</td>
                      <td style={{ padding: '10px 12px' }}>{h.offerTitle}</td>
                      <td style={{ padding: '10px 12px' }}>{h.audienceSegment}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '9999px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: h.status === 'Failed' ? '#FEF2F2' : '#ECFDF5',
                            color: h.status === 'Failed' ? '#DC2626' : '#059669',
                          }}
                        >
                          {h.deliveryMode} · {h.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#6B7280' }}>{formatDateTime(h.sentAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Audience Filter Bar */}
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '14px',
          border: '1px solid #E5E7EB',
          padding: '14px 18px',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
          <Search
            size={17}
            color="#9CA3AF"
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            placeholder="Search customers & logged-in users by name, WhatsApp, email, address, notes, or items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 38px',
              borderRadius: '8px',
              border: '1px solid #D1D5DB',
              background: '#F9FAFB',
              fontSize: '0.88rem',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value)}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid #D1D5DB',
              background: '#FFFFFF',
              fontSize: '0.84rem',
              fontWeight: 600,
            }}
          >
            <option value="ALL">All Customers &amp; Users ({summary.totalAudience})</option>
            <option value="REACHABLE">Reachable on WhatsApp ({summary.reachableCount})</option>
            <option value="CUSTOMERS">Previous Customers ({summary.previousCustomersCount})</option>
            <option value="LOGGED_IN">Logged-In / Registered Users ({summary.loggedInUsersCount})</option>
            <option value="REPEAT">Repeat VIP Buyers ({summary.repeatBuyersCount})</option>
            <option value="MISSING_PHONE">Missing Phone ({summary.missingPhoneCount})</option>
          </select>

          <button
            type="button"
            onClick={selectAllVisibleReachable}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #D1D5DB',
              background: '#F9FAFB',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Select Visible
          </button>

          <button
            type="button"
            onClick={clearSelection}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #D1D5DB',
              background: '#FFFFFF',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {loadError && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '12px',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: '0.88rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadData}
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              border: '1px solid #FCA5A5',
              background: '#FFFFFF',
              color: '#B91C1C',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Audience Table */}
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid #E5E7EB',
          boxShadow: '0 4px 16px rgba(0,0,0,0.05)',
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                <th style={{ padding: '13px 16px', width: '40px' }}>Sel</th>
                <th style={{ padding: '13px 16px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>
                  Customer / User
                </th>
                <th style={{ padding: '13px 16px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>
                  Contact (WhatsApp &amp; Email)
                </th>
                <th style={{ padding: '13px 16px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>
                  Address &amp; Source
                </th>
                <th style={{ padding: '13px 16px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>
                  Orders, Items &amp; Notes
                </th>
                <th style={{ padding: '13px 16px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', textAlign: 'right' }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredAudience.map((r) => {
                const isSelected = selectedKeys.includes(r.key);
                const isSentInSession = sentKeysInSession.includes(r.key);
                return (
                  <tr key={r.key} style={{ borderBottom: '1px solid #F3F4F6' }}>
                    <td style={{ padding: '14px 16px' }}>
                      <input
                        type="checkbox"
                        disabled={!r.hasPhone}
                        checked={isSelected && r.hasPhone}
                        onChange={() => toggleSelect(r.key)}
                        style={{ accentColor: '#16A34A', width: '16px', height: '16px', cursor: r.hasPhone ? 'pointer' : 'not-allowed' }}
                      />
                    </td>

                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: 700, color: '#111827', fontSize: '0.92rem' }}>{r.fullName}</div>
                      <div style={{ fontSize: '0.74rem', color: '#9CA3AF', marginTop: '2px' }}>
                        {r.customerId ? `Customer #${r.customerId}` : `User #${r.userId}`}
                        {r.createdAt ? ` · Added ${formatDateTime(r.createdAt)}` : ''}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#6B7280', marginTop: '3px' }}>
                        <Clock size={11} style={{ display: 'inline', marginRight: '4px' }} />
                        Active: {formatDateTime(r.lastActiveAt)}
                        {r.lastBrowser ? ` · ${r.lastBrowser}` : ''}
                      </div>
                    </td>

                    <td style={{ padding: '14px 16px', fontSize: '0.84rem' }}>
                      {r.hasPhone ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#059669' }}>
                          <Phone size={13} />
                          <span>{r.phone || `+${r.whatsAppDigits}`}</span>
                          <button
                            type="button"
                            onClick={() => openPhoneModal(r)}
                            title="Edit WhatsApp number"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#6B7280',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'inline-flex',
                            }}
                          >
                            <Edit2 size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openPhoneModal(r)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            borderRadius: '9999px',
                            background: '#FEF3C7',
                            border: '1px solid #FDE68A',
                            color: '#92400E',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Plus size={12} /> Add Phone
                        </button>
                      )}
                      {r.email && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#6B7280', fontSize: '0.78rem', marginTop: '4px' }}>
                          <Mail size={12} /> {r.email}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '14px 16px', maxWidth: '230px' }}>
                      {r.deliveryAddress ? (
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', fontSize: '0.8rem', color: '#374151', marginBottom: '6px' }}>
                          <MapPin size={13} color="#C89B6A" style={{ flexShrink: 0, marginTop: '2px' }} />
                          <span>{r.deliveryAddress}</span>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.76rem', color: '#9CA3AF', marginBottom: '5px' }}>No delivery address</div>
                      )}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: '9999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: r.userId ? '#EFF6FF' : '#FFF8F0',
                            color: r.userId ? '#1D4ED8' : '#B45309',
                            border: '1px solid #E5E7EB',
                          }}
                        >
                          {r.segment}
                        </span>
                        {r.source && (
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              background: '#F3F4F6',
                              color: '#4B5563',
                            }}
                          >
                            {r.source}
                          </span>
                        )}
                      </div>
                      {r.lastOfferSentAt && (
                        <div style={{ fontSize: '0.72rem', color: '#059669', marginTop: '4px', fontWeight: 600 }}>
                          Last offer: {formatDateTime(r.lastOfferSentAt)}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '14px 16px', fontSize: '0.82rem', color: '#374151', maxWidth: '260px' }}>
                      <div style={{ fontWeight: 700, color: '#111827' }}>
                        {r.totalOrders || 0} order{r.totalOrders === 1 ? '' : 's'} · AED {Number(r.totalSpent || 0).toFixed(2)}
                      </div>
                      {r.lastOrderAt && (
                        <div style={{ fontSize: '0.74rem', color: '#6B7280', marginTop: '2px' }}>
                          Last order: {formatDateTime(r.lastOrderAt)}
                        </div>
                      )}
                      {r.lastOrderedItems && (
                        <div style={{ fontSize: '0.77rem', color: '#35251B', fontWeight: 600, marginTop: '3px' }}>
                          <ShoppingBag size={11} style={{ display: 'inline', marginRight: '4px' }} />
                          {r.lastOrderedItems}
                        </div>
                      )}
                      {r.notes && (
                        <div style={{ fontSize: '0.75rem', color: '#6B7280', fontStyle: 'italic', marginTop: '3px' }}>
                          “{r.notes}”
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                      {r.hasPhone ? (
                        <button
                          type="button"
                          onClick={() => sendSingleViaWhatsAppWeb(r)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 14px',
                            borderRadius: '8px',
                            border: 'none',
                            background: isSentInSession ? '#ECFDF5' : '#16A34A',
                            color: isSentInSession ? '#047857' : '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                          }}
                        >
                          {isSentInSession ? <CheckCircle size={14} /> : <ExternalLink size={14} />}
                          {isSentInSession ? 'Sent (Resend)' : 'Send Offer'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openPhoneModal(r)}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '8px',
                            border: '1px solid #D1D5DB',
                            background: '#F9FAFB',
                            color: '#374151',
                            fontWeight: 600,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          Set WhatsApp
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredAudience.length === 0 && !loading && (
          <div style={{ textAlign: 'center', padding: '48px 20px', color: '#6B7280' }}>
            <Users size={38} color="#D1D5DB" style={{ marginBottom: '10px' }} />
            <div style={{ fontWeight: 700, color: '#374151' }}>No matching customers or users found</div>
            <div style={{ fontSize: '0.85rem', color: '#9CA3AF', marginTop: '4px' }}>
              Try switching the filter to &quot;All Customers &amp; Users&quot; or &quot;Missing Phone&quot;.
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Phone Modal */}
      {editingPhoneTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px',
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '18px',
              width: '100%',
              maxWidth: '420px',
              padding: '24px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#111827' }}>
                Add WhatsApp Number
              </h3>
              <button
                type="button"
                onClick={() => setEditingPhoneTarget(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.86rem', color: '#6B7280', marginBottom: '14px' }}>
              Save a WhatsApp number for <strong>{editingPhoneTarget.fullName}</strong> so you can send them offer messages.
            </p>

            {phoneError && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: '#FEF2F2',
                  color: '#DC2626',
                  fontSize: '0.82rem',
                  marginBottom: '12px',
                }}
              >
                {phoneError}
              </div>
            )}

            <form onSubmit={handleSaveRecipientPhone}>
              <input
                type="tel"
                required
                placeholder="e.g. +971 50 123 4567"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '0.92rem',
                  boxSizing: 'border-box',
                  marginBottom: '16px',
                }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setEditingPhoneTarget(null)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '8px',
                    border: '1px solid #D1D5DB',
                    background: '#F9FAFB',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPhone}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#16A34A',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {savingPhone ? 'Saving...' : 'Save Number'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
