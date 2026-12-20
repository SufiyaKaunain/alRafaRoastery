import React from 'react';
import AuthPanel from './AuthPanel';

export default function AuthModal({
  isOpen,
  initialMode = 'login',
  lang = 'en',
  onClose = () => {},
  onSuccess = () => {},
}) {
  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(5px)',
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        overflowY: 'auto',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: '430px', margin: 'auto' }}
      >
        <AuthPanel
          key={initialMode}
          initialMode={initialMode}
          lang={lang}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </div>
    </div>
  );
}
