import React, { useState, useEffect } from 'react';
import {
  Users, Globe, Plus, Edit2, Trash2, Search, RefreshCw,
  AlertCircle, CheckCircle, Phone, Mail, MapPin, ShoppingBag,
  Monitor, Smartphone, Tablet, Eye, Clock, Download, X, Save,
  TrendingUp, Activity
} from 'lucide-react';
import {
  fetchCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  fetchVisitors,
  updateVisitorLog,
  updateVisitorSession,
  deleteVisitorLog,
  clearVisitorLogs,
} from '../api';

const SOURCE_OPTIONS = [
  'Website Signup',
  'Google Sign-In',
  'WhatsApp Checkout',
  'Contact Inquiry',
  'Admin Added',
  'Website',
];

const EMPTY_CUSTOMER_FORM = {
  fullName: '',
  phone: '',
  email: '',
  deliveryAddress: '',
  source: 'Admin Added',
  totalOrders: '0',
  totalSpent: '0',
  lastOrderedItems: '',
  notes: '',
};

export default function CustomersVisitorsManager() {
  const [subTab, setSubTab] = useState('customers'); // 'customers' | 'visitors'
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Customers state
  const [customers, setCustomers] = useState([]);
  const [customerSummary, setCustomerSummary] = useState({
    totalCustomers: 0,
    totalOrders: 0,
    totalRevenue: 0,
    repeatCustomers: 0,
  });
  const [customerSearch, setCustomerSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');

  // Customer Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(EMPTY_CUSTOMER_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Visitors state
  const [visitors, setVisitors] = useState([]);
  const [visitorSummary, setVisitorSummary] = useState({
    totalVisits: 0,
    uniqueVisitors: 0,
    todayVisits: 0,
    pageViews: 0,
    productViews: 0,
    whatsappOrders: 0,
    mobileCount: 0,
    desktopCount: 0,
    tabletCount: 0,
    topPages: [],
  });
  const [visitorSearch, setVisitorSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('ALL');
  const [deviceFilter, setDeviceFilter] = useState('ALL');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // Visitor Edit Modal state
  const [editingVisitor, setEditingVisitor] = useState(null);
  const [visitorForm, setVisitorForm] = useState({
    customerName: '',
    pagePath: '/',
    eventType: 'PageView',
    eventDetails: '',
    deviceType: 'Desktop',
    browser: 'Chrome',
    language: 'en',
    ipAddress: '',
    notes: '',
    applyToSession: false,
  });
  const [savingVisitor, setSavingVisitor] = useState(false);
  const [visitorFormError, setVisitorFormError] = useState('');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [custData, visData] = await Promise.all([
        fetchCustomers(),
        fetchVisitors({ limit: 300 }),
      ]);

      if (custData) {
        setCustomers(Array.isArray(custData.customers) ? custData.customers : []);
        if (custData.summary) setCustomerSummary(custData.summary);
      }

      if (visData) {
        setVisitors(Array.isArray(visData.visitors) ? visData.visitors : []);
        if (visData.summary) setVisitorSummary(visData.summary);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load customers & visitors.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Customer modal handlers
  const openAddModal = () => {
    setEditingCustomer(null);
    setForm(EMPTY_CUSTOMER_FORM);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (c) => {
    setEditingCustomer(c);
    setForm({
      fullName: c.fullName || '',
      phone: c.phone || '',
      email: c.email || '',
      deliveryAddress: c.deliveryAddress || '',
      source: c.source || 'Admin Added',
      totalOrders: String(c.totalOrders ?? 0),
      totalSpent: String(c.totalSpent ?? 0),
      lastOrderedItems: c.lastOrderedItems || '',
      notes: c.notes || '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCustomer(null);
    setFormError('');
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim()) {
      setFormError('Customer name is required.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        deliveryAddress: form.deliveryAddress.trim() || null,
        source: form.source || 'Admin Added',
        totalOrders: Math.trunc(Math.max(0, Number(form.totalOrders) || 0)),
        totalSpent: Math.max(0, Number(form.totalSpent) || 0),
        lastOrderedItems: form.lastOrderedItems.trim() || null,
        notes: form.notes.trim() || null,
        isOrder: false,
      };

      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, payload);
        showToast(`Customer "${payload.fullName}" updated successfully!`, 'success');
      } else {
        await createCustomer(payload);
        setSubTab('customers');
        showToast(`Customer "${payload.fullName}" added successfully!`, 'success');
      }

      closeModal();
      await loadAll();
    } catch (err) {
      setFormError(err.message || 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteCustomer = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCustomer(deleteTarget.id);
      showToast(`Customer "${deleteTarget.fullName}" deleted.`, 'info');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err.message || 'Failed to delete customer.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openEditVisitorModal = (v) => {
    setEditingVisitor(v);
    setVisitorForm({
      customerName: v.customerName || '',
      pagePath: v.pagePath || '/',
      eventType: v.eventType || 'PageView',
      eventDetails: v.eventDetails || '',
      deviceType: v.deviceType || 'Desktop',
      browser: v.browser || 'Unknown',
      language: v.language || 'en',
      ipAddress: v.ipAddress || '',
      notes: v.notes || '',
      applyToSession: false,
    });
    setVisitorFormError('');
  };

  const closeVisitorModal = () => {
    setEditingVisitor(null);
    setVisitorFormError('');
  };

  const handleSaveVisitor = async (e) => {
    e.preventDefault();
    if (!editingVisitor) return;

    setSavingVisitor(true);
    setVisitorFormError('');
    try {
      await updateVisitorLog(editingVisitor.id, {
        customerName: visitorForm.customerName.trim(),
        pagePath: visitorForm.pagePath.trim() || '/',
        eventType: visitorForm.eventType,
        eventDetails: visitorForm.eventDetails.trim(),
        deviceType: visitorForm.deviceType,
        browser: visitorForm.browser.trim() || 'Unknown',
        language: visitorForm.language,
        ipAddress: visitorForm.ipAddress.trim(),
        notes: visitorForm.notes.trim(),
      });

      if (visitorForm.applyToSession && editingVisitor.sessionId) {
        await updateVisitorSession(editingVisitor.sessionId, {
          customerName: visitorForm.customerName.trim(),
          notes: visitorForm.notes.trim(),
        });
      }

      showToast(`Visitor log #${editingVisitor.id} updated successfully!`, 'success');
      closeVisitorModal();
      await loadAll();
    } catch (err) {
      setVisitorFormError(err.message || 'Failed to update visitor log.');
    } finally {
      setSavingVisitor(false);
    }
  };

  const handleDeleteVisitor = async (id) => {
    try {
      await deleteVisitorLog(id);
      showToast('Visitor log removed.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err.message || 'Failed to delete visitor log.', 'error');
    }
  };

  const handleClearVisitors = async () => {
    try {
      await clearVisitorLogs();
      setClearConfirmOpen(false);
      showToast('All visitor logs cleared.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err.message || 'Failed to clear logs.', 'error');
    }
  };

  const handleExportCsv = () => {
    const headers = ['ID', 'Full Name', 'Phone', 'Email', 'Delivery Address', 'Source', 'Total Orders', 'Total Spent (AED)', 'Last Ordered Items', 'Notes', 'Created At'];
    const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredCustomers.map(c => [
      c.id,
      c.fullName,
      c.phone || '',
      c.email || '',
      c.deliveryAddress || '',
      c.source || '',
      c.totalOrders ?? 0,
      Number(c.totalSpent ?? 0).toFixed(2),
      c.lastOrderedItems || '',
      c.notes || '',
      c.createdAt ? new Date(c.createdAt).toISOString() : '',
    ].map(escape).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `alrafa-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredCustomers.length} customer record(s) to CSV.`, 'success');
  };

  // Filtered lists
  const filteredCustomers = customers.filter(c => {
    const matchesSource = sourceFilter === 'ALL' || (c.source || '').toLowerCase() === sourceFilter.toLowerCase();
    if (!matchesSource) return false;
    const s = customerSearch.toLowerCase().trim();
    if (!s) return true;
    return (
      (c.fullName || '').toLowerCase().includes(s) ||
      (c.phone || '').toLowerCase().includes(s) ||
      (c.email || '').toLowerCase().includes(s) ||
      (c.deliveryAddress || '').toLowerCase().includes(s) ||
      (c.notes || '').toLowerCase().includes(s) ||
      (c.lastOrderedItems || '').toLowerCase().includes(s)
    );
  });

  const filteredVisitors = visitors.filter(v => {
    const matchesEvent = eventFilter === 'ALL' || (v.eventType || '').toLowerCase() === eventFilter.toLowerCase();
    const matchesDevice = deviceFilter === 'ALL' || (v.deviceType || '').toLowerCase() === deviceFilter.toLowerCase();
    if (!matchesEvent || !matchesDevice) return false;
    const s = visitorSearch.toLowerCase().trim();
    if (!s) return true;
    return (
      (v.sessionId || '').toLowerCase().includes(s) ||
      (v.pagePath || '').toLowerCase().includes(s) ||
      (v.eventType || '').toLowerCase().includes(s) ||
      (v.eventDetails || '').toLowerCase().includes(s) ||
      (v.customerName || '').toLowerCase().includes(s) ||
      (v.notes || '').toLowerCase().includes(s) ||
      (v.ipAddress || '').toLowerCase().includes(s) ||
      (v.browser || '').toLowerCase().includes(s)
    );
  });

  const renderDeviceIcon = (device) => {
    const d = (device || '').toLowerCase();
    if (d === 'mobile') return <Smartphone size={14} color="#2563EB" />;
    if (d === 'tablet') return <Tablet size={14} color="#7C3AED" />;
    return <Monitor size={14} color="#059669" />;
  };

  const getEventBadgeStyle = (eventType) => {
    switch ((eventType || '').toLowerCase()) {
      case 'whatsapporder':
        return { bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' };
      case 'addtocart':
        return { bg: '#FFF8F0', color: '#B45309', border: '#FDE68A' };
      case 'productview':
        return { bg: '#EFF6FF', color: '#2563EB', border: '#BFDBFE' };
      case 'contactinquiry':
        return { bg: '#F5F3FF', color: '#7C3AED', border: '#DDD6FE' };
      case 'customersignup':
      case 'googlesignin':
        return { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' };
      case 'customerlogin':
        return { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE' };
      default:
        return { bg: '#F3F4F6', color: '#374151', border: '#E5E7EB' };
    }
  };

  const formatDateTime = (iso) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      {/* Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed',
          top: '24px',
          right: '24px',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 20px',
          borderRadius: '12px',
          background: toast.type === 'error' ? '#EF4444' : (toast.type === 'info' ? '#3B82F6' : '#10B981'),
          color: '#FFFFFF',
          fontSize: '0.9rem',
          fontWeight: 600,
          boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
        }}>
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle size={18} />}
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        marginBottom: '26px',
      }}>
        <div>
          <h2 style={{
            fontFamily: 'var(--font-serif)',
            fontSize: '1.75rem',
            fontWeight: 800,
            color: '#111827',
            marginBottom: '4px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}>
            <Users size={24} color="#C89B6A" /> Customers &amp; Website Visitors
          </h2>
          <p style={{ color: '#6B7280', fontSize: '0.92rem' }}>
            Track customer profiles, orders, and session activity (IPs masked, {visitorSummary.retentionDays || 60}-day log retention, GA4/Cloudflare ready).
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={loadAll}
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

          {subTab === 'customers' && (
            <button
              onClick={handleExportCsv}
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
              <Download size={15} /> Export CSV
            </button>
          )}

          <button
            onClick={openAddModal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 22px',
              borderRadius: '9999px',
              background: 'linear-gradient(135deg, #C89B6A, #A87747)',
              border: 'none',
              color: '#35251B',
              fontWeight: 700,
              fontSize: '0.9rem',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(200,155,106,0.35)',
            }}
          >
            <Plus size={18} strokeWidth={2.5} /> Add Customer
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '18px',
        marginBottom: '26px',
      }}>
        <div
          onClick={() => setSubTab('customers')}
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            padding: '20px 22px',
            border: `1.5px solid ${subTab === 'customers' ? '#C89B6A' : '#E5E7EB'}`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
            display: 'flex',
            alignItems: 'center',
            gap: '15px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: '#FFF8F0', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#C89B6A', flexShrink: 0,
          }}>
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1.1 }}>
              {customerSummary.totalCustomers}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '3px' }}>
              Saved Customers ({customerSummary.repeatCustomers} repeat)
            </div>
          </div>
        </div>

        <div style={{
          background: '#FFFFFF',
          borderRadius: '16px',
          padding: '20px 22px',
          border: '1px solid #E5E7EB',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          display: 'flex',
          alignItems: 'center',
          gap: '15px',
        }}>
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#059669', flexShrink: 0,
          }}>
            <ShoppingBag size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1.1 }}>
              AED {Number(customerSummary.totalRevenue || 0).toFixed(0)}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '3px' }}>
              {customerSummary.totalOrders} Tracked Order(s)
            </div>
          </div>
        </div>

        <div
          onClick={() => setSubTab('visitors')}
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            padding: '20px 22px',
            border: `1.5px solid ${subTab === 'visitors' ? '#C89B6A' : '#E5E7EB'}`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
            display: 'flex',
            alignItems: 'center',
            gap: '15px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#2563EB', flexShrink: 0,
          }}>
            <Globe size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1.1 }}>
              {visitorSummary.uniqueVisitors}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '3px' }}>
              Unique Website Visitors
            </div>
          </div>
        </div>

        <div
          onClick={() => setSubTab('visitors')}
          style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            padding: '20px 22px',
            border: '1px solid #E5E7EB',
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
            display: 'flex',
            alignItems: 'center',
            gap: '15px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: '#F5F3FF', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#7C3AED', flexShrink: 0,
          }}>
            <Activity size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1.1 }}>
              {visitorSummary.totalVisits}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '3px' }}>
              Total Events ({visitorSummary.todayVisits} today)
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div style={{
        display: 'inline-flex',
        background: '#FFFFFF',
        padding: '5px',
        borderRadius: '12px',
        border: '1px solid #E5E7EB',
        marginBottom: '20px',
        gap: '4px',
        boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
      }}>
        <button
          onClick={() => setSubTab('customers')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 18px',
            borderRadius: '8px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.88rem',
            background: subTab === 'customers' ? '#35251B' : 'transparent',
            color: subTab === 'customers' ? '#F7F1E8' : '#6B7280',
            transition: 'all 0.15s ease',
          }}
        >
          <Users size={16} color={subTab === 'customers' ? '#C89B6A' : '#6B7280'} />
          Customers ({customers.length})
        </button>

        <button
          onClick={() => setSubTab('visitors')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 18px',
            borderRadius: '8px',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.88rem',
            background: subTab === 'visitors' ? '#35251B' : 'transparent',
            color: subTab === 'visitors' ? '#F7F1E8' : '#6B7280',
            transition: 'all 0.15s ease',
          }}
        >
          <Globe size={16} color={subTab === 'visitors' ? '#C89B6A' : '#6B7280'} />
          Website Visitors ({visitors.length})
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* CUSTOMERS DIRECTORY VIEW                                */}
      {/* ═══════════════════════════════════════════════════════ */}
      {subTab === 'customers' && (
        <>
          {/* Filter Bar */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E5E7EB',
            padding: '14px 18px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={17} color="#9CA3AF" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search by customer name, phone, email, address, or items..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 38px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#F9FAFB',
                  color: '#111827',
                  fontSize: '0.9rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                style={{
                  padding: '9px 14px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                  color: '#374151',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  outline: 'none',
                }}
              >
                <option value="ALL">All Sources</option>
                {SOURCE_OPTIONS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <span style={{ fontSize: '0.84rem', color: '#6B7280', fontWeight: 600 }}>
                {filteredCustomers.length} record{filteredCustomers.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Customers Table */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E5E7EB',
            boxShadow: '0 4px 16px rgba(0,0,0,0.05)',
            overflow: 'hidden',
          }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Customer</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Contact</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Location</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Source</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Orders &amp; Spent</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Last Items / Notes</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCustomers.map(c => (
                    <tr
                      key={c.id}
                      style={{ borderBottom: '1px solid #F3F4F6' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#F9FAFB')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '15px 18px' }}>
                        <div style={{ fontWeight: 700, color: '#111827', fontSize: '0.94rem' }}>{c.fullName}</div>
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: '2px' }}>
                          #{c.id} · Added {formatDateTime(c.createdAt)}
                        </div>
                        {(c.lastActiveAt || c.lastBrowser) && (
                          <div style={{ fontSize: '0.74rem', color: '#6B7280', marginTop: '2px' }}>
                            Last active: {c.lastActiveAt ? formatDateTime(c.lastActiveAt) : '—'}
                            {c.lastBrowser ? ` · ${c.lastBrowser}` : ''}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '15px 18px', fontSize: '0.84rem', color: '#374151' }}>
                        {c.phone && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                            <Phone size={13} color="#059669" /> {c.phone}
                          </div>
                        )}
                        {c.email && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#6B7280', marginTop: '3px' }}>
                            <Mail size={13} color="#6B7280" /> {c.email}
                          </div>
                        )}
                        {!c.phone && !c.email && <span style={{ color: '#9CA3AF' }}>—</span>}
                      </td>

                      <td style={{ padding: '15px 18px', fontSize: '0.84rem', color: '#4B5563', maxWidth: '200px' }}>
                        {c.deliveryAddress ? (
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '5px' }}>
                            <MapPin size={14} color="#C89B6A" style={{ flexShrink: 0, marginTop: '2px' }} />
                            <span>{c.deliveryAddress}</span>
                          </div>
                        ) : (
                          <span style={{ color: '#9CA3AF' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '15px 18px' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '4px 10px',
                          borderRadius: '9999px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          background: c.source === 'WhatsApp Checkout' ? '#ECFDF5' : (c.source === 'Contact Inquiry' ? '#F5F3FF' : '#FFF8F0'),
                          color: c.source === 'WhatsApp Checkout' ? '#059669' : (c.source === 'Contact Inquiry' ? '#7C3AED' : '#B45309'),
                          border: '1px solid #E5E7EB',
                        }}>
                          {c.source || 'Website'}
                        </span>
                      </td>

                      <td style={{ padding: '15px 18px' }}>
                        <div style={{ fontWeight: 700, color: '#111827', fontSize: '0.9rem' }}>
                          AED {Number(c.totalSpent || 0).toFixed(2)}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#6B7280' }}>
                          {c.totalOrders || 0} order{c.totalOrders === 1 ? '' : 's'}
                        </div>
                      </td>

                      <td style={{ padding: '15px 18px', fontSize: '0.82rem', color: '#4B5563', maxWidth: '240px' }}>
                        {c.lastOrderedItems && (
                          <div style={{ fontWeight: 600, color: '#35251B', marginBottom: '2px' }}>
                            {c.lastOrderedItems}
                          </div>
                        )}
                        {c.notes && (
                          <div style={{ color: '#6B7280', fontStyle: 'italic' }}>
                            “{c.notes}”
                          </div>
                        )}
                        {!c.lastOrderedItems && !c.notes && <span style={{ color: '#9CA3AF' }}>—</span>}
                      </td>

                      <td style={{ padding: '15px 18px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => openEditModal(c)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '6px 11px',
                              borderRadius: '8px',
                              background: '#F3F4F6',
                              border: '1px solid #D1D5DB',
                              color: '#374151',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <Edit2 size={13} /> Edit
                          </button>
                          <button
                            onClick={() => setDeleteTarget(c)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '6px 11px',
                              borderRadius: '8px',
                              background: '#FEF2F2',
                              border: '1px solid #FECACA',
                              color: '#DC2626',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredCustomers.length === 0 && !loading && (
              <div style={{ textAlign: 'center', padding: '56px 20px', color: '#6B7280' }}>
                <Users size={40} color="#D1D5DB" style={{ marginBottom: '10px' }} />
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#374151', marginBottom: '4px' }}>
                  No customers recorded yet
                </div>
                <div style={{ fontSize: '0.86rem', color: '#9CA3AF', marginBottom: '16px' }}>
                  Customers appear automatically when visitors place WhatsApp orders, submit contact inquiries, or when added manually.
                </div>
                <button
                  onClick={openAddModal}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '9999px',
                    background: 'linear-gradient(135deg, #C89B6A, #A87747)',
                    border: 'none',
                    color: '#35251B',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  + Add Customer
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* WEBSITE VISITORS & TRAFFIC VIEW                         */}
      {/* ═══════════════════════════════════════════════════════ */}
      {subTab === 'visitors' && (
        <>
          {/* Traffic Insights Strip */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '18px',
            marginBottom: '20px',
          }}>
            <div style={{
              background: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E5E7EB',
              padding: '18px 20px',
            }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingUp size={16} color="#C89B6A" /> Top Visited Pages
              </div>
              {(!visitorSummary.topPages || visitorSummary.topPages.length === 0) ? (
                <div style={{ fontSize: '0.82rem', color: '#9CA3AF' }}>No page views tracked yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {visitorSummary.topPages.map(p => (
                    <div key={p.pagePath} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                      <code style={{ background: '#F3F4F6', padding: '2px 8px', borderRadius: '6px', color: '#35251B', fontWeight: 600 }}>
                        {p.pagePath}
                      </code>
                      <span style={{ fontWeight: 700, color: '#111827' }}>{p.views} views</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{
              background: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E5E7EB',
              padding: '18px 20px',
            }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Eye size={16} color="#2563EB" /> Engagement &amp; Devices
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.84rem' }}>
                <div style={{ padding: '8px 10px', background: '#F9FAFB', borderRadius: '8px' }}>
                  <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>Desktop / Mobile</div>
                  <div style={{ fontWeight: 700, color: '#111827' }}>
                    {visitorSummary.desktopCount} / {visitorSummary.mobileCount}
                  </div>
                </div>
                <div style={{ padding: '8px 10px', background: '#F9FAFB', borderRadius: '8px' }}>
                  <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>Product Views</div>
                  <div style={{ fontWeight: 700, color: '#2563EB' }}>{visitorSummary.productViews}</div>
                </div>
                <div style={{ padding: '8px 10px', background: '#F9FAFB', borderRadius: '8px' }}>
                  <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>WhatsApp Orders</div>
                  <div style={{ fontWeight: 700, color: '#059669' }}>{visitorSummary.whatsappOrders}</div>
                </div>
                <div style={{ padding: '8px 10px', background: '#F9FAFB', borderRadius: '8px' }}>
                  <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>Tablets</div>
                  <div style={{ fontWeight: 700, color: '#7C3AED' }}>{visitorSummary.tabletCount}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Visitors Filter Bar */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E5E7EB',
            padding: '14px 18px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <Search size={17} color="#9CA3AF" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search by session ID, page, product, IP, or browser..."
                value={visitorSearch}
                onChange={(e) => setVisitorSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 38px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#F9FAFB',
                  color: '#111827',
                  fontSize: '0.9rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                  color: '#374151',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                }}
              >
                <option value="ALL">All Events</option>
                <option value="PageView">PageView</option>
                <option value="ProductView">ProductView</option>
                <option value="AddToCart">AddToCart</option>
                <option value="WhatsAppOrder">WhatsAppOrder</option>
                <option value="ContactInquiry">ContactInquiry</option>
                <option value="CustomerSignup">CustomerSignup</option>
                <option value="CustomerLogin">CustomerLogin</option>
                <option value="GoogleSignIn">GoogleSignIn</option>
              </select>

              <select
                value={deviceFilter}
                onChange={(e) => setDeviceFilter(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                  color: '#374151',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                }}
              >
                <option value="ALL">All Devices</option>
                <option value="Desktop">Desktop</option>
                <option value="Mobile">Mobile</option>
                <option value="Tablet">Tablet</option>
              </select>

              {visitors.length > 0 && (
                <button
                  onClick={() => setClearConfirmOpen(true)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    color: '#DC2626',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Clear Logs
                </button>
              )}
            </div>
          </div>

          {/* Visitors Table */}
          <div style={{
            background: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E5E7EB',
            boxShadow: '0 4px 16px rgba(0,0,0,0.05)',
            overflow: 'hidden',
          }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Session / IP</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Device &amp; Browser</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Page Path</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Activity &amp; Details</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Lang</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase' }}>Last Active</th>
                    <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVisitors.map(v => {
                    const badge = getEventBadgeStyle(v.eventType);
                    return (
                      <tr
                        key={v.id}
                        style={{ borderBottom: '1px solid #F3F4F6' }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = '#F9FAFB')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                      >
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontFamily: 'monospace', fontSize: '0.82rem', fontWeight: 700, color: '#35251B' }}>
                            {v.sessionId}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#6B7280', marginTop: '2px' }}>
                            {v.ipAddress || 'Local'}
                            {v.customerName ? ` · ${v.customerName}` : ''}
                          </div>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 600, color: '#111827' }}>
                            {renderDeviceIcon(v.deviceType)}
                            {v.deviceType} · {v.browser}
                          </div>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <code style={{
                            background: '#F3F4F6',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            color: '#111827',
                            fontWeight: 600,
                          }}>
                            {v.pagePath}
                          </code>
                        </td>

                        <td style={{ padding: '14px 18px', maxWidth: '280px' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: '9999px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                          }}>
                            {v.eventType}
                          </span>
                          {v.eventDetails && (
                            <div style={{ fontSize: '0.8rem', color: '#4B5563', marginTop: '4px' }}>
                              {v.eventDetails}
                            </div>
                          )}
                          {v.notes && (
                            <div style={{ fontSize: '0.76rem', color: '#8C6D53', marginTop: '3px', fontStyle: 'italic' }}>
                              Note: {v.notes}
                            </div>
                          )}
                        </td>

                        <td style={{ padding: '14px 18px', fontSize: '0.8rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase' }}>
                          {v.language || 'en'}
                        </td>

                        <td style={{ padding: '14px 18px', fontSize: '0.8rem', color: '#6B7280' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Clock size={12} color="#9CA3AF" />
                            {formatDateTime(v.updatedAt || v.visitedAt)}
                          </div>
                        </td>

                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              onClick={() => openEditVisitorModal(v)}
                              title="Edit visitor entry"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                background: '#F3F4F6',
                                border: '1px solid #D1D5DB',
                                color: '#374151',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <Edit2 size={12} /> Edit
                            </button>
                            <button
                              onClick={() => handleDeleteVisitor(v.id)}
                              title="Delete visitor entry"
                              style={{
                                padding: '6px 9px',
                                borderRadius: '8px',
                                background: '#FEF2F2',
                                border: '1px solid #FECACA',
                                color: '#DC2626',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredVisitors.length === 0 && !loading && (
              <div style={{ textAlign: 'center', padding: '56px 20px', color: '#6B7280' }}>
                <Globe size={40} color="#D1D5DB" style={{ marginBottom: '10px' }} />
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#374151', marginBottom: '4px' }}>
                  No website visitor events logged yet
                </div>
                <div style={{ fontSize: '0.86rem', color: '#9CA3AF' }}>
                  Open the customer storefront and browse pages or products to see real-time visitor tracking appear here.
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Add / Edit Customer Modal ── */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '580px',
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
            border: '1px solid #E5E7EB',
          }}>
            <div style={{
              background: '#35251B',
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: '#FFFFFF',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '10px',
                  background: 'rgba(200,155,106,0.2)', border: '1px solid #C89B6A',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#C89B6A',
                }}>
                  <Users size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#F7F1E8' }}>
                    {editingCustomer ? `Edit Customer #${editingCustomer.id}` : 'Add New Customer'}
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: '#C89B6A' }}>
                    Saved directly in PostgreSQL Customers table
                  </div>
                </div>
              </div>

              <button
                onClick={closeModal}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#FFFFFF',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} style={{ padding: '24px' }}>
              {formError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  marginBottom: '16px',
                }}>
                  {formError}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Full Name <span style={{ color: '#EF4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rashid Al Maktoum"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +971 50 123 4567"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Email
                  </label>
                  <input
                    type="email"
                    placeholder="customer@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Delivery Address / Emirate
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Al Nakheel, Ras Al Khaimah, UAE"
                    value={form.deliveryAddress}
                    onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Lead Source
                  </label>
                  <select
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', background: '#FFF', boxSizing: 'border-box' }}
                  >
                    {SOURCE_OPTIONS.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                      Orders
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.totalOrders}
                      onChange={(e) => setForm({ ...form, totalOrders: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                      Spent (AED)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.totalSpent}
                      onChange={(e) => setForm({ ...form, totalSpent: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Ordered Items / Preferences
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Emirati Heritage Arabic Coffee (500g) × 2"
                    value={form.lastOrderedItems}
                    onChange={(e) => setForm({ ...form, lastOrderedItems: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Preferred roast level, delivery instructions, VIP preferences..."
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box', resize: 'vertical' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '18px' }}>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  style={{ padding: '10px 18px', borderRadius: '8px', background: '#F3F4F6', border: '1px solid #D1D5DB', color: '#374151', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 22px',
                    borderRadius: '8px',
                    background: '#35251B',
                    border: 'none',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    cursor: saving ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Save size={15} /> {saving ? 'Saving...' : (editingCustomer ? 'Update Customer' : 'Save Customer')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Delete Customer Modal ── */}
      {deleteTarget && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: '18px',
            width: '100%',
            maxWidth: '420px',
            padding: '24px',
            textAlign: 'center',
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          }}>
            <div style={{
              width: '50px', height: '50px', borderRadius: '50%',
              background: '#FEE2E2', color: '#DC2626',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 14px',
            }}>
              <Trash2 size={24} />
            </div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', marginBottom: '8px' }}>
              Delete Customer?
            </h3>
            <p style={{ color: '#6B7280', fontSize: '0.9rem', marginBottom: '20px' }}>
              Remove <strong style={{ color: '#111827' }}>"{deleteTarget.fullName}"</strong> permanently from the customers directory?
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                style={{ padding: '9px 18px', borderRadius: '8px', background: '#F3F4F6', border: '1px solid #D1D5DB', color: '#374151', fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteCustomer}
                disabled={deleting}
                style={{ padding: '9px 20px', borderRadius: '8px', background: '#DC2626', border: 'none', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
              >
                {deleting ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Clear Visitor Logs Modal ── */}
      {clearConfirmOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: '18px',
            width: '100%',
            maxWidth: '420px',
            padding: '24px',
            textAlign: 'center',
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', marginBottom: '8px' }}>
              Clear All Visitor Logs?
            </h3>
            <p style={{ color: '#6B7280', fontSize: '0.9rem', marginBottom: '20px' }}>
              This will permanently remove all {visitors.length} tracked website visitor event(s) from PostgreSQL.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
              <button
                onClick={() => setClearConfirmOpen(false)}
                style={{ padding: '9px 18px', borderRadius: '8px', background: '#F3F4F6', border: '1px solid #D1D5DB', color: '#374151', fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleClearVisitors}
                style={{ padding: '9px 20px', borderRadius: '8px', background: '#DC2626', border: 'none', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
              >
                Clear All Logs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Website Visitor Modal ── */}
      {editingVisitor && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            background: '#FFFFFF',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '560px',
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
            border: '1px solid #E5E7EB',
          }}>
            <div style={{
              background: '#35251B',
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: '#FFFFFF',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '10px',
                  background: 'rgba(200,155,106,0.2)', border: '1px solid #C89B6A',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#C89B6A',
                }}>
                  <Globe size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#F7F1E8' }}>
                    Update Website Visitor #{editingVisitor.id}
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: '#C89B6A', fontFamily: 'monospace' }}>
                    Session: {editingVisitor.sessionId}
                  </div>
                </div>
              </div>

              <button
                onClick={closeVisitorModal}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#FFFFFF',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveVisitor} style={{ padding: '24px' }}>
              {visitorFormError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  marginBottom: '16px',
                }}>
                  {visitorFormError}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Visitor / Customer Name
                  </label>
                  <input
                    type="text"
                    placeholder="Identify this visitor (e.g. Ali Hassan)"
                    value={visitorForm.customerName}
                    onChange={(e) => setVisitorForm({ ...visitorForm, customerName: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Page Path
                  </label>
                  <input
                    type="text"
                    value={visitorForm.pagePath}
                    onChange={(e) => setVisitorForm({ ...visitorForm, pagePath: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Event Type
                  </label>
                  <select
                    value={visitorForm.eventType}
                    onChange={(e) => setVisitorForm({ ...visitorForm, eventType: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', background: '#FFF', boxSizing: 'border-box' }}
                  >
                    <option value="PageView">PageView</option>
                    <option value="ProductView">ProductView</option>
                    <option value="AddToCart">AddToCart</option>
                    <option value="WhatsAppOrder">WhatsAppOrder</option>
                    <option value="ContactInquiry">ContactInquiry</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Device Type
                  </label>
                  <select
                    value={visitorForm.deviceType}
                    onChange={(e) => setVisitorForm({ ...visitorForm, deviceType: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', background: '#FFF', boxSizing: 'border-box' }}
                  >
                    <option value="Desktop">Desktop</option>
                    <option value="Mobile">Mobile</option>
                    <option value="Tablet">Tablet</option>
                    <option value="Unknown">Unknown</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Language
                  </label>
                  <select
                    value={visitorForm.language}
                    onChange={(e) => setVisitorForm({ ...visitorForm, language: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', background: '#FFF', boxSizing: 'border-box' }}
                  >
                    <option value="en">English (en)</option>
                    <option value="ar">Arabic (ar)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Browser
                  </label>
                  <input
                    type="text"
                    value={visitorForm.browser}
                    onChange={(e) => setVisitorForm({ ...visitorForm, browser: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    IP Address
                  </label>
                  <input
                    type="text"
                    value={visitorForm.ipAddress}
                    onChange={(e) => setVisitorForm({ ...visitorForm, ipAddress: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Event Details
                  </label>
                  <input
                    type="text"
                    placeholder="Product viewed, cart action, or order summary..."
                    value={visitorForm.eventDetails}
                    onChange={(e) => setVisitorForm({ ...visitorForm, eventDetails: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>
                    Admin Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Optional notes about this visitor..."
                    value={visitorForm.notes}
                    onChange={(e) => setVisitorForm({ ...visitorForm, notes: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '0.9rem', boxSizing: 'border-box', resize: 'vertical' }}
                  />
                </div>

                <label style={{
                  gridColumn: '1 / -1',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: '#35251B',
                  background: '#FAF7F2',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #E8DFD8',
                  cursor: 'pointer',
                }}>
                  <input
                    type="checkbox"
                    checked={visitorForm.applyToSession}
                    onChange={(e) => setVisitorForm({ ...visitorForm, applyToSession: e.target.checked })}
                    style={{ accentColor: '#35251B' }}
                  />
                  Apply Customer Name &amp; Notes to all logs from session <code style={{ fontWeight: 700 }}>{editingVisitor.sessionId}</code>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '18px' }}>
                <button
                  type="button"
                  onClick={closeVisitorModal}
                  disabled={savingVisitor}
                  style={{ padding: '10px 18px', borderRadius: '8px', background: '#F3F4F6', border: '1px solid #D1D5DB', color: '#374151', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingVisitor}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 22px',
                    borderRadius: '8px',
                    background: '#35251B',
                    border: 'none',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    cursor: savingVisitor ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Save size={15} /> {savingVisitor ? 'Updating...' : 'Update Visitor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
