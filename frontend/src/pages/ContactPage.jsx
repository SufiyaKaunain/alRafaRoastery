import React, { useState } from 'react';
import { STORE_INFO } from '../data/storeData';
import { saveCustomerLead, trackVisitorEvent } from '../api';

export default function ContactPage({ lang = 'en' }) {
  const isAr = lang === 'ar';
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    deliveryAddress: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleInquirySubmit = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim() && !form.phone.trim() && !form.email.trim()) {
      setError(isAr ? 'يرجى إدخال الاسم ورقم الهاتف أو البريد الإلكتروني.' : 'Please enter your name and phone or email.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await saveCustomerLead({
        fullName: form.fullName.trim() || 'Website Visitor',
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        deliveryAddress: form.deliveryAddress.trim() || null,
        notes: form.notes.trim() || null,
        source: 'Contact Inquiry',
        isOrder: false,
      });

      trackVisitorEvent({
        pagePath: '/pages/contact',
        language: lang,
        eventType: 'ContactInquiry',
        eventDetails: form.notes.trim() || 'Submitted contact inquiry form',
        customerName: form.fullName.trim(),
      });

      setSubmitted(true);
      setForm({ fullName: '', phone: '', email: '', deliveryAddress: '', notes: '' });
    } catch (err) {
      setError(err.message || 'Unable to submit inquiry right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-shop px-shop" style={{ paddingTop: '50px', paddingBottom: '70px', maxWidth: '860px', margin: '0 auto', direction: isAr ? 'rtl' : 'ltr' }}>
      <h1 style={{ fontSize: '2.2rem', fontWeight: 800, color: '#fff', marginBottom: '14px' }}>
        {isAr ? 'تواصل معنا' : 'Contact Us'}
      </h1>
      <p style={{ color: 'var(--shop-text-muted)', fontSize: '1rem', marginBottom: '32px' }}>
        {isAr
          ? 'نحن هنا لخدمتك دائماً. يسعدنا استقبال استفساراتك وطلباتك الخاصة والمناسبات.'
          : 'We are always delighted to hear from you. Get in touch for custom orders, roastery inquiries, and event catering.'}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', marginBottom: '36px' }}>
        <div style={{ backgroundColor: 'var(--shop-card)', border: '1px solid var(--shop-border)', padding: '24px', borderRadius: '12px' }}>
          <div style={{ fontSize: '1.8rem', marginBottom: '10px' }}>📞</div>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginBottom: '6px' }}>
            {isAr ? 'الهاتف والواتساب' : 'Phone & WhatsApp'}
          </h3>
          <a
            href={`https://wa.me/${STORE_INFO.whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--shop-primary)', fontWeight: 700, fontSize: '1.1rem' }}
          >
            {STORE_INFO.phone}
          </a>
        </div>

        <div style={{ backgroundColor: 'var(--shop-card)', border: '1px solid var(--shop-border)', padding: '24px', borderRadius: '12px' }}>
          <div style={{ fontSize: '1.8rem', marginBottom: '10px' }}>📍</div>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginBottom: '6px' }}>
            {isAr ? 'الموقع' : 'Location'}
          </h3>
          <p style={{ color: 'var(--shop-text-muted)', margin: 0 }}>
            {isAr ? STORE_INFO.locationAr : STORE_INFO.location}
          </p>
        </div>

        <div style={{ backgroundColor: 'var(--shop-card)', border: '1px solid var(--shop-border)', padding: '24px', borderRadius: '12px' }}>
          <div style={{ fontSize: '1.8rem', marginBottom: '10px' }}>🕒</div>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginBottom: '6px' }}>
            {isAr ? 'ساعات العمل' : 'Opening Hours'}
          </h3>
          <p style={{ color: 'var(--shop-text-muted)', margin: 0 }}>
            {isAr ? STORE_INFO.hoursAr : STORE_INFO.hours}
          </p>
        </div>
      </div>

      {/* Customer Inquiry & Callback Registration Form */}
      <div style={{ backgroundColor: 'var(--shop-card)', border: '1px solid var(--shop-border)', padding: '32px', borderRadius: '16px', marginBottom: '28px' }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fff', marginBottom: '8px' }}>
          {isAr ? 'اترك بياناتك للتواصل وطلبات المناسبات' : 'Leave Your Details / Request Custom Order'}
        </h3>
        <p style={{ color: 'var(--shop-text-muted)', fontSize: '0.88rem', marginBottom: '20px' }}>
          {isAr
            ? 'سجل بياناتك وسيتواصل معك فريق محمص الرفاع في أقرب وقت.'
            : 'Share your contact details and our roastery team will reach out for custom gift boxes, wholesale coffee, or delivery.'}
        </p>

        {submitted && (
          <div style={{ padding: '12px 16px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.14)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#6ee7b7', fontSize: '0.88rem', marginBottom: '16px' }}>
            {isAr ? 'شكراً لتواصلك معنا! تم حفظ بياناتك بنجاح.' : 'Thank you! Your contact details have been saved and our team will reach out shortly.'}
          </div>
        )}

        {error && (
          <div style={{ padding: '12px 16px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#fca5a5', fontSize: '0.88rem', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleInquirySubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <input
            type="text"
            required
            placeholder={isAr ? 'الاسم الكامل *' : 'Full Name *'}
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            style={{ padding: '11px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--shop-border)', color: '#fff', fontSize: '0.9rem', outline: 'none' }}
          />
          <input
            type="tel"
            placeholder={isAr ? 'رقم الهاتف / الواتساب' : 'Phone / WhatsApp Number'}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            style={{ padding: '11px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--shop-border)', color: '#fff', fontSize: '0.9rem', outline: 'none' }}
          />
          <input
            type="email"
            placeholder={isAr ? 'البريد الإلكتروني (اختياري)' : 'Email Address (optional)'}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            style={{ padding: '11px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--shop-border)', color: '#fff', fontSize: '0.9rem', outline: 'none' }}
          />
          <input
            type="text"
            placeholder={isAr ? 'المدينة / العنوان' : 'City / Delivery Location'}
            value={form.deliveryAddress}
            onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
            style={{ padding: '11px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--shop-border)', color: '#fff', fontSize: '0.9rem', outline: 'none' }}
          />
          <textarea
            rows={3}
            placeholder={isAr ? 'تفاصيل الطلب أو الاستفسار...' : 'How can we help you? (custom boxes, events, coffee blend...)'}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            style={{ gridColumn: '1 / -1', padding: '11px 14px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid var(--shop-border)', color: '#fff', fontSize: '0.9rem', outline: 'none', resize: 'vertical' }}
          />
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
              style={{ padding: '12px 26px', fontSize: '0.95rem' }}
            >
              {submitting ? (isAr ? 'جاري الإرسال...' : 'Sending...') : (isAr ? 'إرسال الطلب' : 'Submit Details')}
            </button>
          </div>
        </form>
      </div>

      <div style={{ textAlign: 'center', backgroundColor: 'var(--shop-card)', border: '1px solid var(--shop-border)', padding: '32px', borderRadius: '16px' }}>
        <h3 style={{ fontSize: '1.3rem', fontWeight: 700, color: '#fff', marginBottom: '10px' }}>
          {isAr ? 'تحدث مباشرة مع فريق المحمص' : 'Chat Directly with Our Roastery Team'}
        </h3>
        <p style={{ color: 'var(--shop-text-muted)', maxWidth: '500px', margin: '0 auto 20px', fontSize: '0.9rem' }}>
          {isAr
            ? 'اطلب مباشرة، استفسر عن الهدايا والتوزيعات، أو احصل على توصيات الخبراء عبر واتساب.'
            : 'Order gifts, inquire about corporate packages, or get personalized recommendations directly on WhatsApp.'}
        </p>
        <a
          href={`https://wa.me/${STORE_INFO.whatsappNumber}?text=${encodeURIComponent('Hello Al Rafa Roastery, I would like to inquire about your roastery products.')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-wa"
          style={{ padding: '14px 28px', fontSize: '1rem' }}
        >
          💬 {isAr ? 'بدء محادثة واتساب الآن' : 'Start WhatsApp Chat Now'}
        </a>
      </div>
    </div>
  );
}
