import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenHeader } from '../components/ScreenHeader';
import { ShoppingCart, Search, Plus as PlusIcon, CheckCircle, AlertCircle, Package, Leaf, Bug, Wheat, MapPin } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../lib/AuthContext';
import { dbClient } from '../lib/dbClient';

type Category = 'All' | 'Seeds' | 'Fertilizers' | 'Pesticides' | 'Feed';

interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  unit: string;
  quantity?: number;
  image?: string;
  supplierId?: string;
}

export function ShopScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<{product: Product, quantity: number}[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [address, setAddress] = useState(user?.village || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ message: string; isError?: boolean } | null>(null);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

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

  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    const unsub = dbClient.subscribe('products', [
      { field: 'isAgriInput', op: '==', value: true },
      { field: 'status', op: '==', value: 'Listed' }
    ], (items) => {
      setProducts(items as Product[]);
    });
    return () => unsub();
  }, []);

  const filteredProducts = products.filter(p => {
    const matchesCategory = activeCategory === 'All' || p.category === activeCategory;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const showToast = (message: string, isError = false) => {
    setNotification({ message, isError });
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setNotification(null), 3000);
  };

  const renderCategoryIcon = (category: Category, size = 36) => {
    if (category === 'Fertilizers') return <Package size={size} className="text-emerald-600" aria-hidden="true" />;
    if (category === 'Seeds') return <Leaf size={size} className="text-green-500" aria-hidden="true" />;
    if (category === 'Pesticides') return <Bug size={size} className="text-red-500" aria-hidden="true" />;
    return <Wheat size={size} className="text-yellow-600" aria-hidden="true" />;
  };

  const addToCart = (product: Product) => {
    const existing = cart.find(item => item.product.id === product.id);
    if (existing) {
      if (product.quantity !== undefined && existing.quantity >= product.quantity) {
        showToast(`Only ${product.quantity} ${product.unit} available.`, true);
        return;
      }
      setCart(cart.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      if (product.quantity !== undefined && product.quantity <= 0) {
        showToast('Out of stock.', true);
        return;
      }
      setCart([...cart, { product, quantity: 1 }]);
    }
    showToast(`Added ${product.name} to cart`);
  };

  const removeFromCart = (productId: string) => {
    const existing = cart.find(item => item.product.id === productId);
    if (existing && existing.quantity > 1) {
      setCart(cart.map(item => item.product.id === productId ? { ...item, quantity: item.quantity - 1 } : item));
    } else {
      setCart(cart.filter(item => item.product.id !== productId));
    }
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const placeOrder = async () => {
    if (isSubmitting) return;
    if (cart.length === 0) {
      showToast('Cart is empty.', true);
      return;
    }
    if (!address.trim() || !phone.trim()) {
      showToast('Please provide a delivery address and phone number.', true);
      return;
    }
    if (!user) return;
    setIsSubmitting(true);
    
    try {
      // Group cart items by supplier
      const itemsBySupplier: {[key: string]: typeof cart} = {};
      cart.forEach(item => {
        // Fallback to a default if supplierId is missing (it shouldn't be with our new schema)
        const supplier = item.product.supplierId || 'agri-business-supplier';
        if (!itemsBySupplier[supplier]) itemsBySupplier[supplier] = [];
        itemsBySupplier[supplier].push(item);
      });

      for (const [supplierId, items] of Object.entries(itemsBySupplier)) {
        const orderItems = items.map(item => ({
          productId: item.product.id,
          productName: item.product.name,
          quantity: item.quantity,
          unit: item.product.unit,
          price: item.product.price,
          totalAmount: item.product.price * item.quantity
        }));
        
        const subTotalAmount = orderItems.reduce((sum, item) => sum + item.totalAmount, 0);

        await dbClient.add('orders', {
          buyerId: user.uid,
          buyerName: user.name || 'Farmer',
          buyerPhone: phone,
          deliveryAddress: address,
          supplierId: supplierId,
          items: orderItems,
          totalAmount: subTotalAmount,
          status: 'Pending',
          paymentStatus: 'Pending',
          isAgriInput: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });

        // Decrement product quantity
        for (const item of items) {
          if (item.product.quantity !== undefined) {
            const newQuantity = Math.max(0, item.product.quantity - item.quantity);
            await dbClient.update('products', item.product.id, {
              quantity: newQuantity,
              status: newQuantity === 0 ? 'Out of Stock' : 'Listed'
            });
          }
        }
      }

      setCart([]);
      setShowCheckout(false);
      showToast('Order placed successfully! Check your orders.');
    } catch (error) {
      console.error(error);
      showToast('Failed to place order. Please try again.', true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <AnimatePresence>
        {notification && (
          <motion.div
            key="toast-notification"
            role={notification.isError ? 'alert' : 'status'}
            aria-live="polite"
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed top-4 left-4 right-4 z-[70] max-w-sm mx-auto"
          >
            <div className={`p-4 rounded-2xl shadow-lg border text-sm font-semibold flex items-center gap-2 ${
              notification.isError
                ? 'bg-red-50 text-[#BA1A1A] border-red-200 dark:bg-red-950/95 dark:text-red-300 dark:border-red-900'
                : 'bg-[#FFFFFF] text-[#005223] border-[#005223]/30 dark:bg-[#1C211C] dark:text-[#8ED799] dark:border-[#8ED799]/40'
            }`}>
              {notification.isError ? <AlertCircle size={18} className="shrink-0" /> : <CheckCircle size={18} className="shrink-0" />}
              <span>{notification.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md sticky top-0 z-30 border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('shop_title', 'Agri Input Store')}
          subtitle="Seeds, fertilizers & bio-inputs"
          onBack={() => navigate(-1)}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
          rightSlot={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="View my agri orders"
                onClick={() => navigate('/agri-orders')}
                className="w-10 h-10 rounded-full bg-[#F1F5ED] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] flex items-center justify-center"
              >
                <Package size={18} />
              </button>
              <button
                type="button"
                aria-label={`Open cart (${cartCount} items)`}
                onClick={() => { if (cartCount > 0) setShowCheckout(true); }}
                className="relative w-10 h-10 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] flex items-center justify-center"
              >
                <ShoppingCart size={18} />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#C4841D] text-white text-[10px] font-bold font-tabular min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full border-2 border-[#F7FAF3] dark:border-[#101410]">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          }
        />

        <div className="px-4 pb-3.5 space-y-3">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD] pointer-events-none" />
            <input
              type="text"
              className="block w-full min-h-[46px] pl-10 pr-4 bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] rounded-xl text-sm text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none"
              placeholder="Search seeds, fertilizers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(['All', 'Seeds', 'Fertilizers', 'Pesticides', 'Feed'] as Category[]).map(category => (
              <button
                type="button"
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`min-h-[36px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  activeCategory === category
                    ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]'
                    : 'bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 p-5">
        <div className="grid grid-cols-2 gap-4">
          {filteredProducts.map((p, index) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
            >
              <div className="bg-gray-100 dark:bg-gray-700/50 h-32 flex items-center justify-center overflow-hidden">
                {p.image ? (
                  <img src={p.image} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  renderCategoryIcon(p.category, 36)
                )}
              </div>
              <div className="p-3.5 flex-1 flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary dark:text-primary-light mb-1">
                  {p.category}
                </span>
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 leading-tight mb-2 flex-1">
                  {p.name}
                </h3>
                <div className="flex items-center justify-between mt-auto">
                  <span className="font-bold text-gray-900 dark:text-white text-sm">
                    ₹{p.price}
                    <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400">/{p.unit}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Add ${p.name} to cart`}
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); addToCart(p); }}
                    className="p-2 bg-primary/10 dark:bg-primary/20 hover:bg-primary text-primary dark:text-primary-light hover:text-white rounded-xl transition-colors"
                  >
                    <PlusIcon size={18} />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
          
          {filteredProducts.length === 0 && (
            <div className="col-span-2 text-center py-12 text-gray-500 dark:text-gray-400">
              <Package size={48} className="mx-auto mb-4 opacity-50" />
              <p className="font-medium">No products found</p>
              <p className="text-sm mt-1">Try a different search term or category</p>
            </div>
          )}
        </div>
      </div>

      {cartCount > 0 && !showCheckout && (
        <div className="fixed bottom-20 left-0 right-0 px-4 z-40 max-w-md mx-auto">
          <motion.button 
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            onClick={() => setShowCheckout(true)}
            className="w-full bg-primary text-white rounded-2xl p-4 shadow-xl flex items-center justify-between border border-primary/50 hover:bg-primary/90"
          >
            <div className="flex items-center gap-3">
              <div className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center font-black text-sm">
                {cartCount}
              </div>
              <span className="font-extrabold text-sm tracking-tight text-white">Checkout Cart</span>
            </div>
            <div className="font-black text-white">₹{cartTotal}</div>
          </motion.button>
        </div>
      )}

      {showCheckout && (
        <div
          onClick={() => setShowCheckout(false)}
          className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-sm"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Checkout Cart"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            className="bg-white dark:bg-gray-800 w-full max-w-md rounded-t-[32px] sm:rounded-3xl p-5 safe-area-bottom overflow-y-auto max-h-[90vh] shadow-2xl relative border-t-4 border-primary"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-black text-gray-800 dark:text-white">Checkout Cart</h2>
              <button onClick={() => setShowCheckout(false)} className="text-gray-400 dark:text-gray-500 font-extrabold hover:text-gray-700 dark:hover:text-gray-300 text-sm bg-gray-50 dark:bg-gray-700 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-600">Dismiss</button>
            </div>

            <div className="space-y-3 mb-6">
              {cart.map(item => (
                <div key={item.product.id} className="flex justify-between items-center bg-gray-50 dark:bg-gray-700/50 p-2.5 rounded-2xl border border-gray-100 dark:border-gray-600">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center border dark:border-gray-600">
                        {item.product.image ? (
                        <img src={item.product.image} alt={item.product.name} className="w-full h-full object-cover p-2 rounded-2xl" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          {item.product.category === 'Fertilizers' && <Package size={40} className="text-emerald-600" />}
                          {item.product.category === 'Seeds' && <Leaf size={40} className="text-green-500" />}
                          {item.product.category === 'Pesticides' && <Bug size={40} className="text-red-500" />}
                          {item.product.category === 'Feed' && <Wheat size={40} className="text-yellow-600" />}
                        </div>
                      )}
                      </div>
                      <div>
                        <div className="font-extrabold text-sm text-gray-800 dark:text-gray-200 leading-tight">{item.product.name}</div>
                        <div className="text-[10px] text-gray-500 dark:text-gray-400 font-bold mt-0.5">₹{item.product.price}/{item.product.unit}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 bg-white dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-600 shadow-inner px-2.5">
                       <button onClick={() => removeFromCart(item.product.id)} className="text-gray-500 font-extrabold text-sm px-1.5 hover:text-red-500">-</button>
                       <span className="font-extrabold text-xs dark:text-gray-200">{item.quantity}</span>
                       <button onClick={() => addToCart(item.product)} className="text-primary font-extrabold text-sm px-1.5 hover:text-primary-light">+</button>
                    </div>
                </div>
              ))}
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-xs font-black text-gray-500 dark:text-gray-400 mb-1.5">Deliver to address</label>
                <div className="relative">
                  <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input 
                    type="text" 
                    value={address} 
                    onChange={e => setAddress(e.target.value)} 
                    className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-2xl pl-10 pr-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-primary text-gray-800 dark:text-gray-100" 
                    placeholder="Provide full delivery address" 
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-black text-gray-500 dark:text-gray-400 mb-1.5">Contact phone</label>
                <input 
                  type="tel" 
                  value={phone} 
                  onChange={e => setPhone(e.target.value)} 
                  className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-primary text-gray-800 dark:text-gray-100" 
                  placeholder="Receiver mobile number" 
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={placeOrder}
              className="w-full bg-primary hover:bg-primary-dark disabled:opacity-60 text-primary-foreground font-black rounded-2xl py-4 flex items-center justify-center gap-2 hover:shadow-lg transition-all"
            >
              {isSubmitting ? 'Placing Order...' : `Confirm Purchase • ₹${cartTotal.toLocaleString('en-IN')}`}
            </button>
          </motion.div>
        </div>
      )}

    </div>
  );
}


