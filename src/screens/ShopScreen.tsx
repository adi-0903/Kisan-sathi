import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  CheckCircle,
  ChevronLeft,
  MapPin,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Truck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../lib/AuthContext';
import { dbClient } from '../lib/dbClient';
import { checkoutAgriShop } from '../lib/api';
import { isValidImageSrc } from '../lib/imageUtils';

type Category = 'All' | 'Seeds' | 'Fertilizers' | 'Pesticides' | 'Feed';

interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  unit: string;
  quantity?: number | null;
  image?: string | null;
  description?: string | null;
  farmerName?: string | null;
  supplierId?: string;
  status?: string;
}

function CategoryPackArt({ category }: { category: Category }) {
  if (category === 'Fertilizers') {
    return (
      <svg viewBox="0 0 80 80" className="w-16 h-16 text-[#005223] dark:text-[#8ED799]" fill="none" aria-hidden="true">
        <rect x="33" y="14" width="14" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
        <path
          d="M27 28C27 24.7 29.7 22 33 22H47C50.3 22 53 24.7 53 28V58C53 62.4 49.4 66 45 66H35C30.6 66 27 62.4 27 58V28Z"
          stroke="currentColor"
          strokeWidth="2"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M40 35C36.5 40 34 43 34 46.5C34 49.8 36.7 52.5 40 52.5C43.3 52.5 46 49.8 46 46.5C46 43 43.5 40 40 35Z"
          stroke="currentColor"
          strokeWidth="1.8"
        />
      </svg>
    );
  }
  if (category === 'Pesticides') {
    return (
      <svg viewBox="0 0 80 80" className="w-16 h-16 text-[#C4841D] dark:text-[#FEB64D]" fill="none" aria-hidden="true">
        <path d="M34 18H46V24H34V18Z" stroke="currentColor" strokeWidth="2" />
        <path d="M46 21H54L56 26" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <rect
          x="26"
          y="24"
          width="28"
          height="40"
          rx="7"
          stroke="currentColor"
          strokeWidth="2"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M40 35C35 38 33 43 35 48C40 49 45 46 46 40C44 37 42 36 40 35Z"
          stroke="currentColor"
          strokeWidth="1.8"
        />
      </svg>
    );
  }
  if (category === 'Feed') {
    return (
      <svg viewBox="0 0 80 80" className="w-16 h-16 text-[#C4841D] dark:text-[#FEB64D]" fill="none" aria-hidden="true">
        <path
          d="M24 22L28 16H52L56 22V60C56 63.3 53.3 66 50 66H30C26.7 66 24 63.3 24 60V22Z"
          stroke="currentColor"
          strokeWidth="2"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path d="M24 26H56" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="40" cy="44" r="8" stroke="currentColor" strokeWidth="1.8" />
        <path d="M36 44L39 47L44 41" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 80" className="w-16 h-16 text-[#005223] dark:text-[#8ED799]" fill="none" aria-hidden="true">
      <rect
        x="20"
        y="14"
        width="40"
        height="52"
        rx="8"
        stroke="currentColor"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M40 50V28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M40 34C35 34 32 30 32 26C36 26 40 29 40 34Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M40 40C45 40 48 36 48 32C44 32 40 35 40 40Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function ProductImage({ product }: { product: Product }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showRealImg = isValidImageSrc(product.image) && !imgFailed;
  const isWarm = product.category === 'Pesticides' || product.category === 'Feed';

  return (
    <div
      className={`relative h-28 rounded-lg border border-[#BFC9BD]/70 dark:border-[#404940] flex items-center justify-center overflow-hidden ${
        isWarm
          ? 'bg-gradient-to-b from-[#FEB64D]/18 to-[#F1F5ED] dark:from-[#FEB64D]/14 dark:to-[#151E16]'
          : 'bg-gradient-to-b from-[#8ED799]/22 to-[#F1F5ED] dark:from-[#8ED799]/16 dark:to-[#151E16]'
      }`}
    >
      {showRealImg ? (
        <img
          src={product.image as string}
          alt={product.name}
          onError={() => { setImgFailed(true); }}
          className="w-full h-full object-cover"
        />
      ) : (
        <CategoryPackArt category={product.category} />
      )}

      {typeof product.quantity === 'number' && (
        <span
          className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-tabular font-semibold border backdrop-blur-sm ${
            product.quantity <= 5
              ? 'bg-[#F8EAD2]/95 text-[#835400] border-[#C4841D]/35 dark:bg-[#3A280A]/90 dark:text-[#FEB64D] dark:border-[#FEB64D]/40'
              : 'bg-white/90 text-[#005223] border-[#005223]/25 dark:bg-[#101410]/85 dark:text-[#8ED799] dark:border-[#8ED799]/30'
          }`}
        >
          {product.quantity <= 5 ? `Low: ${product.quantity}` : `${product.quantity} left`}
        </span>
      )}
    </div>
  );
}

export function ShopScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<{ product: Product; quantity: number }[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [address, setAddress] = useState(user?.village || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ message: string; isError?: boolean } | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (user?.village && !address) setAddress(user.village);
    if (user?.phone && !phone) setPhone(user.phone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.village, user?.phone]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const unsub = dbClient.subscribe(
      'products',
      [
        { field: 'isAgriInput', op: '==', value: true },
        { field: 'status', op: '==', value: 'Listed' },
      ],
      (items) => {
        setProducts(Array.isArray(items) ? (items as Product[]) : []);
      }
    );
    return () => { unsub(); };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory = activeCategory === 'All' || p.category === activeCategory;
      const matchesSearch =
        !q ||
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.farmerName?.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, searchQuery]);

  const showToast = (message: string, isError = false) => {
    setNotification({ message, isError });
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => { setNotification(null); }, 3200);
  };

  const getQtyInCart = (productId: string) =>
    cart.find((item) => item.product.id === productId)?.quantity || 0;

  const addToCart = (product: Product) => {
    const existing = cart.find((item) => item.product.id === product.id);
    if (existing) {
      if (typeof product.quantity === 'number' && existing.quantity >= product.quantity) {
        showToast(`Only ${product.quantity} ${product.unit} available.`, true);
        return;
      }
      setCart(
        cart.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        )
      );
    } else {
      if (typeof product.quantity === 'number' && product.quantity <= 0) {
        showToast('Out of stock.', true);
        return;
      }
      setCart([...cart, { product, quantity: 1 }]);
    }
  };

  const removeFromCart = (productId: string) => {
    const existing = cart.find((item) => item.product.id === productId);
    if (existing && existing.quantity > 1) {
      setCart(
        cart.map((item) =>
          item.product.id === productId ? { ...item, quantity: item.quantity - 1 } : item
        )
      );
    } else {
      setCart(cart.filter((item) => item.product.id !== productId));
    }
  };

  const cartTotal = cart.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const placeOrder = async () => {
    if (isSubmitting) return;
    if (cart.length === 0) {
      showToast('Cart is empty.', true);
      return;
    }
    if (!address.trim() || !phone.trim()) {
      showToast('Please enter delivery address and phone number.', true);
      return;
    }
    if (!user?.uid) {
      showToast('Please sign in again to place your order.', true);
      return;
    }

    setIsSubmitting(true);
    try {
      await checkoutAgriShop(user.uid, {
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
        deliveryAddress: address.trim(),
        buyerPhone: phone.trim(),
        buyerName: user.name || 'Farmer',
      });
      setCart([]);
      setShowCheckout(false);
      showToast('Order placed! Track it in My Agri Orders.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to place order.', true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-28">
      <AnimatePresence>
        {notification && (
          <motion.div
            key="toast-notification"
            role={notification.isError ? 'alert' : 'status'}
            aria-live="polite"
            initial={{ opacity: 0, y: -40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            className="fixed top-4 left-4 right-4 z-[70] max-w-sm mx-auto"
          >
            <div
              className={`p-3.5 rounded-2xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
                notification.isError
                  ? 'bg-red-50 text-[#BA1A1A] border-red-200 dark:bg-red-950/95 dark:text-red-300 dark:border-red-900'
                  : 'bg-white text-[#005223] border-[#005223]/30 dark:bg-[#191D18] dark:text-[#8ED799] dark:border-[#8ED799]/40'
              }`}
            >
              {notification.isError ? (
                <AlertCircle size={16} className="shrink-0" />
              ) : (
                <CheckCircle size={16} className="shrink-0" />
              )}
              <span>{notification.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header — exact Stitch Obsidian / Sunlit */}
      <div className="sticky top-0 z-30 bg-[#F7FAF3]/92 dark:bg-[#101410]/92 backdrop-blur-xl border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <header className="px-4 pt-4 pb-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Go back"
              onClick={() => { navigate(-1); }}
              className="w-11 h-11 rounded-full bg-white dark:bg-[#191D18] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-2xl leading-tight text-[#181D18] dark:text-[#E0E4DC] truncate">
                {t('shop_title', 'Agri Shop')}
              </h1>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] truncate">
                Seeds, fertilizers &amp; bio-inputs
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="View past orders"
              onClick={() => { navigate('/agri-orders'); }}
              className="w-11 h-11 rounded-full bg-white dark:bg-[#191D18] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] flex items-center justify-center active:scale-95 transition-transform"
            >
              <Package size={18} strokeWidth={1.9} />
            </button>

            <button
              type="button"
              aria-label={`Open cart (${cartCount} items)`}
              onClick={() => {
                if (cartCount > 0) setShowCheckout(true);
              }}
              className="relative w-11 h-11 rounded-full bg-white dark:bg-[#191D18] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] flex items-center justify-center active:scale-95 transition-transform"
            >
              <ShoppingCart size={18} strokeWidth={1.9} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#C4841D] dark:bg-[#FEB64D] text-white dark:text-[#3B2500] text-[10px] font-tabular font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Search + Category Chips */}
        <div className="px-4 pb-3 space-y-2.5">
          <div className="relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD] pointer-events-none" />
            <input
              type="search"
              placeholder="Search seeds, fertilizers..."
              aria-label="Search seeds, fertilizers"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); }}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#191D18] border border-[#BFC9BD] dark:border-[#404940] text-sm text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 dark:placeholder:text-[#BFC9BD]/70 focus:outline-none focus:border-[#005223] dark:focus:border-[#8ED799]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['All', 'Seeds', 'Fertilizers', 'Pesticides', 'Feed'] as Category[]).map((category) => {
              const active = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setActiveCategory(category); }}
                  className={`shrink-0 min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#005223] text-white dark:bg-[#8ED799] dark:text-[#003916]'
                      : 'bg-white dark:bg-[#191D18] text-[#404940] dark:text-[#BFC9BD] border border-[#BFC9BD]/80 dark:border-[#404940]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2-Column Product Grid */}
      <main className="p-4">
        <div className="grid grid-cols-2 gap-3 items-stretch">
          {filteredProducts.map((p, index) => {
            const qtyInCart = getQtyInCart(p.id);
            const isWarm = p.category === 'Pesticides' || p.category === 'Feed';

            return (
              <motion.article
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.24) }}
                className={`h-full rounded-xl p-2 bg-white dark:bg-[#191D18] border flex flex-col justify-between gap-2.5 shadow-[0_6px_18px_-10px_rgba(0,82,35,0.1)] dark:shadow-none ${
                  qtyInCart > 0
                    ? 'border-[#005223]/40 dark:border-[#8ED799]/40'
                    : 'border-[#BFC9BD]/80 dark:border-[#404940]'
                }`}
              >
                <div className="flex flex-col gap-2">
                  <ProductImage product={p} />

                  <div className="px-1 flex flex-col gap-0.5">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isWarm
                          ? 'text-[#835400] dark:text-[#FEB64D]'
                          : 'text-[#005223] dark:text-[#8ED799]'
                      }`}
                    >
                      {p.category}
                    </span>
                    <h2 className="text-[14px] font-semibold text-[#181D18] dark:text-[#E0E4DC] leading-snug line-clamp-2">
                      {p.name}
                    </h2>
                    {p.description ? (
                      <p className="text-[11px] text-[#404940] dark:text-[#BFC9BD] truncate">
                        {p.description}
                      </p>
                    ) : p.farmerName ? (
                      <p className="text-[11px] text-[#404940] dark:text-[#BFC9BD] truncate flex items-center gap-1">
                        <Store size={10} className="shrink-0" />
                        {p.farmerName}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="px-1 pb-1 flex items-center justify-between gap-1.5">
                  <span className="font-tabular text-xs font-semibold text-[#181D18] dark:text-[#E0E4DC] whitespace-nowrap">
                    ₹{Number(p.price).toLocaleString('en-IN')}
                    <span className="text-[10px] font-normal text-[#404940] dark:text-[#BFC9BD]">
                      /{p.unit}
                    </span>
                  </span>

                  {qtyInCart > 0 ? (
                    <div className="inline-flex items-center gap-1 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] px-1 py-0.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${p.name}`}
                        onClick={() => { removeFromCart(p.id); }}
                        className="w-6 h-6 rounded-full flex items-center justify-center active:scale-90"
                      >
                        <Minus size={12} strokeWidth={2.5} />
                      </button>
                      <span className="font-tabular text-xs font-bold min-w-[14px] text-center">
                        {qtyInCart}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${p.name}`}
                        onClick={() => { addToCart(p); }}
                        className="w-6 h-6 rounded-full flex items-center justify-center active:scale-90"
                      >
                        <Plus size={12} strokeWidth={2.5} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { addToCart(p); }}
                      className="min-h-[30px] px-3 rounded-full bg-[#DCEEDC] dark:bg-[#16341E] text-[#005223] dark:text-[#8ED799] border border-[#005223]/25 dark:border-[#8ED799]/35 text-[11px] font-semibold active:scale-95 transition-transform shrink-0"
                    >
                      + Add
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}

          {filteredProducts.length === 0 && (
            <div className="col-span-2 text-center py-14 px-6 bg-white dark:bg-[#191D18] rounded-2xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <Package size={38} className="mx-auto mb-3 text-[#404940] dark:text-[#BFC9BD] opacity-70" />
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">
                No agri-inputs listed yet
              </p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1 max-w-[240px] mx-auto">
                Suppliers can list seeds, fertilizers, pesticides, and feed from their account&apos;s Agri Inputs tab.
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Floating Bottom Checkout Bar — exact Stitch match */}
      {cartCount > 0 && !showCheckout && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[400px] z-40 safe-area-bottom">
          <motion.button
            type="button"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            onClick={() => { setShowCheckout(true); }}
            className="w-full min-h-[56px] px-3.5 py-2.5 rounded-2xl bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] shadow-[0_12px_32px_rgba(0,0,0,0.45),0_0_20px_rgba(142,215,153,0.22)] flex items-center justify-between gap-2 active:scale-[0.98] transition-transform"
          >
            <span className="px-2.5 py-1 rounded-full bg-white/18 dark:bg-[#003916]/15 font-tabular text-xs font-semibold shrink-0">
              {cartCount} {cartCount === 1 ? 'item' : 'items'}
            </span>
            <span className="text-xs font-semibold truncate inline-flex items-center gap-1.5">
              <Truck size={14} className="shrink-0" />
              Pay on Delivery • Checkout
            </span>
            <span className="font-tabular text-sm font-bold shrink-0">
              ₹{cartTotal.toLocaleString('en-IN')}
            </span>
          </motion.button>
        </div>
      )}

      {/* Checkout Bottom Sheet */}
      <AnimatePresence>
        {showCheckout && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => { setShowCheckout(false); }}
            className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Checkout Cart"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              className="bg-white dark:bg-[#191D18] w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 safe-area-bottom overflow-y-auto max-h-[90vh] shadow-2xl border-t sm:border border-[#BFC9BD] dark:border-[#404940]"
            >
              <div className="flex justify-between items-center mb-4">
                <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">
                  Checkout Cart
                </h2>
                <button
                  type="button"
                  onClick={() => { setShowCheckout(false); }}
                  className="text-xs font-semibold text-[#404940] dark:text-[#BFC9BD] bg-[#F1F5ED] dark:bg-[#232823] px-3 py-1.5 rounded-full"
                >
                  Close
                </button>
              </div>

              <div className="space-y-2.5 mb-5">
                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="flex justify-between items-center gap-3 bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD]/70 dark:border-[#404940] p-2.5 rounded-xl"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-[#F1F5ED] dark:bg-[#232823] flex items-center justify-center">
                        {isValidImageSrc(item.product.image) ? (
                          <img
                            src={item.product.image as string}
                            alt={item.product.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <CategoryPackArt category={item.product.category} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] truncate">
                          {item.product.name}
                        </div>
                        <div className="text-[11px] font-tabular text-[#404940] dark:text-[#BFC9BD]">
                          ₹{Number(item.product.price).toLocaleString('en-IN')}/{item.product.unit}
                          {item.product.farmerName ? ` • ${item.product.farmerName}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 bg-white dark:bg-[#191D18] p-1 rounded-full border border-[#BFC9BD]/70 dark:border-[#404940] shrink-0">
                      <button
                        type="button"
                        aria-label="Decrease"
                        onClick={() => { removeFromCart(item.product.id); }}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#404940] dark:text-[#BFC9BD]"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="font-tabular text-xs font-bold text-[#181D18] dark:text-[#E0E4DC] min-w-[16px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase"
                        onClick={() => { addToCart(item.product); }}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#005223] dark:text-[#8ED799]"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3.5 mb-5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Delivery Address *
                  </label>
                  <div className="relative">
                    <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD]" />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => { setAddress(e.target.value); }}
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:border-[#005223] dark:focus:border-[#8ED799]"
                      placeholder="Village, district & landmark"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Contact Phone *
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value); }}
                    className="w-full min-h-[46px] font-tabular px-4 rounded-xl bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:border-[#005223] dark:focus:border-[#8ED799]"
                    placeholder="Receiver mobile number"
                  />
                </div>
                <div className="rounded-xl p-3 bg-[#FEB64D]/12 dark:bg-[#3A280A]/45 border border-[#C4841D]/30 flex items-center gap-2.5 text-xs text-[#835400] dark:text-[#FEB64D]">
                  <Truck size={16} className="shrink-0" />
                  <span>
                    <strong>Pay on Delivery</strong> — final total &amp; stock are verified atomically on the server.
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => { void placeOrder(); }}
                className="w-full min-h-[48px] rounded-full bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                {isSubmitting
                  ? 'Placing Order...'
                  : `Confirm Order • ₹${cartTotal.toLocaleString('en-IN')}`}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
