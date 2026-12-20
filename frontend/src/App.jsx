import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import ProductModal from './components/ProductModal';
import CartDrawer from './components/CartDrawer';
import SearchModal from './components/SearchModal';
import AuthModal from './components/AuthModal';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import AuthPage from './pages/AuthPage';
import {
  fetchProducts,
  trackVisitorEvent,
  getCustomerUser,
  refreshCustomerProfile,
  customerLogout,
} from './api';
import { FEATURED_FALLBACK_PRODUCTS, CATEGORIES } from './data/storeData';

export default function App() {
  const [products, setProducts] = useState(FEATURED_FALLBACK_PRODUCTS);
  const [loading, setLoading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState(null); // null | 'login' | 'signup'
  const [customerUser, setCustomerUser] = useState(() => getCustomerUser());
  const [activeCategory, setActiveCategory] = useState('ALL');

  const [lang, setLang] = useState(() => {
    return localStorage.getItem('alrafa_lang') || 'en';
  });

  const navigate = useNavigate();
  const location = useLocation();

  // Cart state
  const [cartItems, setCartItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('alrafa_cart') || '[]');
    } catch {
      return [];
    }
  });

  // Save cart
  useEffect(() => {
    try {
      localStorage.setItem('alrafa_cart', JSON.stringify(cartItems));
    } catch (e) {
      console.error(e);
    }
  }, [cartItems]);

  // Update HTML dir and language attribute
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('alrafa_lang', lang);
  }, [lang]);

  // Load products from API
  useEffect(() => {
    let isMounted = true;
    async function load() {
      setLoading(true);
      try {
        const data = await fetchProducts();
        if (isMounted && Array.isArray(data) && data.length > 0) {
          // Merge API data with fallback images if needed
          setProducts(data);
        }
      } catch (err) {
        console.warn('API products fetch fallback:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();
    return () => { isMounted = false; };
  }, []);

  // Sync persisted customer session with PostgreSQL on mount
  useEffect(() => {
    let isMounted = true;
    refreshCustomerProfile().then((user) => {
      if (isMounted) setCustomerUser(user);
    });
    return () => { isMounted = false; };
  }, []);

  // Track page visits when route changes
  useEffect(() => {
    trackVisitorEvent({
      pagePath: `${location.pathname}${location.search}`,
      pageTitle: document.title,
      language: lang,
      eventType: 'PageView',
      customerName: customerUser?.fullName || '',
    });
  }, [location.pathname, location.search, lang, customerUser?.fullName]);

  const handleAuthSuccess = () => {
    setCustomerUser(getCustomerUser());
    setAuthModalMode(null);
  };

  const handleLogout = () => {
    customerLogout();
    setCustomerUser(null);
  };

  // Cart handlers
  const handleAddToCart = (product, qty = 1) => {
    trackVisitorEvent({
      pagePath: `${location.pathname}${location.search}`,
      language: lang,
      eventType: 'AddToCart',
      eventDetails: `${product.name}${product.selectedWeight ? ` (${product.selectedWeight})` : ''} × ${qty}`,
    });

    setCartItems((prev) => {
      const key = `${product.id}-${product.selectedWeight || 'default'}`;
      const existing = prev.find((i) => `${i.id}-${i.selectedWeight || 'default'}` === key);
      if (existing) {
        return prev.map((i) =>
          `${i.id}-${i.selectedWeight || 'default'}` === key
            ? { ...i, quantity: i.quantity + qty }
            : i
        );
      }
      return [...prev, { ...product, quantity: qty }];
    });
    setIsCartOpen(true);
  };

  const handleUpdateQuantity = (id, newQty) => {
    if (newQty <= 0) {
      handleRemoveItem(id);
      return;
    }
    setCartItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity: newQty } : item))
    );
  };

  const handleRemoveItem = (id) => {
    setCartItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const handleSelectCategory = (catName) => {
    setActiveCategory(catName);
    if (location.pathname !== '/shop') {
      navigate('/shop');
    }
  };

  const handleOpenProduct = (p) => {
    setSelectedProduct(p);
    if (p?.name) {
      trackVisitorEvent({
        pagePath: `${location.pathname}${location.search}`,
        language: lang,
        eventType: 'ProductView',
        eventDetails: `${p.name}${p.category ? ` — ${p.category}` : ''}`,
      });
    }
  };

  const cartTotalCount = cartItems.reduce((acc, i) => acc + i.quantity, 0);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--shop-bg)' }}>
      {/* Kartlly Header */}
      <Header
        cartCount={cartTotalCount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        lang={lang}
        setLang={setLang}
        activeCategory={activeCategory}
        onSelectCategory={handleSelectCategory}
        customerUser={customerUser}
        onOpenAuth={(mode = 'login') => setAuthModalMode(mode)}
        onLogout={handleLogout}
        onProfileUpdated={(updated) => setCustomerUser(updated)}
      />

      {/* Main Content View */}
      <main style={{ flexGrow: 1 }}>
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                products={products}
                onProductClick={handleOpenProduct}
                onSelectCategory={handleSelectCategory}
                lang={lang}
              />
            }
          />
          <Route
            path="/shop"
            element={
              <ShopPage
                products={products}
                onProductClick={handleOpenProduct}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                lang={lang}
              />
            }
          />
          <Route path="/pages/about" element={<AboutPage lang={lang} />} />
          <Route path="/pages/contact" element={<ContactPage lang={lang} />} />
          <Route
            path="/login"
            element={<AuthPage initialMode="login" lang={lang} onAuthSuccess={handleAuthSuccess} />}
          />
          <Route
            path="/signup"
            element={<AuthPage initialMode="signup" lang={lang} onAuthSuccess={handleAuthSuccess} />}
          />
          <Route
            path="*"
            element={
              <HomePage
                products={products}
                onProductClick={handleOpenProduct}
                onSelectCategory={handleSelectCategory}
                lang={lang}
              />
            }
          />
        </Routes>
      </main>

      {/* Exact Kartlly Footer */}
      <Footer lang={lang} />

      {/* Modals & Drawers */}
      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        lang={lang}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        lang={lang}
        customerUser={customerUser}
        onOpenAuth={(mode = 'login') => setAuthModalMode(mode)}
      />

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        products={products}
        onSelectProduct={handleOpenProduct}
        lang={lang}
      />

      <AuthModal
        isOpen={!!authModalMode}
        initialMode={authModalMode || 'login'}
        lang={lang}
        onClose={() => setAuthModalMode(null)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
