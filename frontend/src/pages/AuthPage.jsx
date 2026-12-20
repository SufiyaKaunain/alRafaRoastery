import React from 'react';
import { useNavigate } from 'react-router-dom';
import AuthPanel from '../components/AuthPanel';

export default function AuthPage({
  initialMode = 'login',
  lang = 'en',
  onAuthSuccess = () => {},
}) {
  const navigate = useNavigate();

  const handleSuccess = (authData) => {
    onAuthSuccess(authData);
    navigate('/');
  };

  return (
    <div
      className="max-w-shop px-shop"
      style={{
        paddingTop: '48px',
        paddingBottom: '64px',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '65vh',
      }}
    >
      <AuthPanel
        key={initialMode}
        initialMode={initialMode}
        lang={lang}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
