import React, { useState, useEffect } from 'react';
import { dbClient } from '../lib/dbClient';
import { useAuth, User } from '../lib/AuthContext';
import { useSubscription } from '../lib/subscription';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShoppingBag, MapPin, Clock, CheckCircle, Search, ShieldCheck,
  User as UserIcon, Users, Download, Plus, Minus, X, Sprout, Leaf,
  Sun, Moon, ArrowRight, ShoppingBasket, ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getLogoPngBase64 } from '../lib/pdfLogo';
import { Tilt3DCard } from '../components/Motion3D';
import { isValidImageSrc } from '../lib/imageUtils';
import { useTheme } from '../lib/ThemeContext';

import type { ProductRecord, OrderRecord, OrderItem, SubscriptionRecord } from '../lib/models';

export function ConsumerHomeScreen() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isExpired } = useSubscription();
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'shop' | 'orders'>(() => (initialTabParam === 'orders' ? 'orders' : 'shop'));

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'orders' || tabParam === 'shop') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const switchTab = (tab: 'shop' | 'orders') => {
    setActiveTab(tab);
    if (tab === 'shop') {
      searchParams.delete('tab');
    } else {
      searchParams.set('tab', tab);
    }
    setSearchParams(searchParams, { replace: true });
  };
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [cart, setCart] = useState<{product: ProductRecord, quantity: number}[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [address, setAddress] = useState(user?.village || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [mySubs, setMySubs] = useState<SubscriptionRecord[]>([]);
  
  // Society Cart
  const [isGroupBuy, setIsGroupBuy] = useState(false);
  const [societyCode, setSocietyCode] = useState('');
  
  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  
  // Custom dialog notifications
  const [notification, setNotification] = useState<{message: string, isError?: boolean} | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (user?.village && !address) setAddress(user.village);
    if (user?.phone && !phone) setPhone(user.phone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.village, user?.phone]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showNotification = (msg: string, isErr = false) => {
    setNotification({ message: msg, isError: isErr });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 3000);
  };

  // Fetch products
  useEffect(() => {
    if (activeTab === 'shop') {
      const unsub = dbClient.subscribe('products', [
        { field: 'status', op: '==', value: 'Listed' },
        { field: 'isAgriInput', op: '!=', value: true } // Don't show agri inputs in consumer shop
      ], (items) => {
        setProducts(items.filter(i => !i.isAgriInput));
      });
      return () => { unsub(); };
    }
  }, [activeTab]);

  // Always subscribe buyer orders so the badge count and quota checks are accurate
  useEffect(() => {
    if (user) {
      const unsub = dbClient.subscribe('orders', [{ field: 'buyerId', op: '==', value: user.uid }], (items) => {
        setOrders(Array.isArray(items) ? items : []);
      });
      return () => { unsub(); };
    }
  }, [user]);

  // Fetch subscriptions
  useEffect(() => {
    if (user) {
      const unsub = dbClient.subscribe('subscriptions', [{ field: 'consumerId', op: '==', value: user.uid }], (items) => {
        setMySubs(items);
      });
      return () => { unsub(); };
    }
  }, [user]);

  const addToCart = (product: ProductRecord) => {
    const existing = cart.find(item => item.product.id === product.id);
    if (existing) {
      const avail = Number(product.quantity);
      if (product.quantity !== undefined && existing.quantity >= avail) {
        showNotification(`Only ${product.quantity} ${product.unit} available`, true);
        return;
      }
      setCart(cart.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      if (product.quantity !== undefined && Number(product.quantity) <= 0) {
        showNotification(`Out of stock`, true);
        return;
      }
      setCart([...cart, { product, quantity: 1 }]);
    }
    showNotification(`Added ${product.name} to cart`);
  };

  const removeFromCart = (productId: string) => {
    const existing = cart.find(item => item.product.id === productId);
    if (existing && existing.quantity > 1) {
      setCart(cart.map(item => item.product.id === productId ? { ...item, quantity: item.quantity - 1 } : item));
    } else {
      setCart(cart.filter(item => item.product.id !== productId));
    }
  };

  const applyGroupDiscount = isGroupBuy && societyCode.trim().length > 0;
  const cartSubtotal = cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  const cartTotal = applyGroupDiscount ? Math.floor(cartSubtotal * 0.85) : cartSubtotal;

  const toKg = (qty: number, unit?: string) => {
    const u = (unit || '').toLowerCase();
    if (u === 'g' || u === 'gram' || u === 'grams' || u === 'ml') return qty / 1000;
    if (u === 'quintal' || u === 'quintals') return qty * 100;
    if (u === 'ton' || u === 'tons') return qty * 1000;
    return qty;
  };

  const placeOrder = async () => {
    if (isSubmittingOrder || !user || cart.length === 0 || !address.trim() || !phone.trim()) return;
    if (isGroupBuy && !societyCode.trim()) {
      showNotification('Please enter your Society / Apartment Code for Group Buy.', true);
      return;
    }

    // Check Limits
    let monthlyLimitKg = 500; // 5 quintals free mode limit
    let yearlyLimitKg = Infinity;
    const hasMonthly = mySubs.some(s => s.interval === 'month' && s.status === 'Active');
    const hasYearly = mySubs.some(s => s.interval === 'year' && s.status === 'Active');

    if (hasYearly) {
      yearlyLimitKg = 3000; // 30 quintal yearly
      monthlyLimitKg = Infinity;
    } else if (hasMonthly) {
      monthlyLimitKg = 1500; // 15 quintal monthly
    } else if (!isExpired) {
      monthlyLimitKg = Infinity; // No limit during 30 days free trial
    }

    const calcKg = (list: OrderRecord[]) => list.reduce((s, o) => s + (o.items || []).reduce((isum: number, item: OrderItem) =>
      isum + toKg(Number(item.quantity) || 0, item.unit || ''), 0), 0);

    const cartKg = cart.reduce((isum: number, item) =>
      isum + toKg(Number(item.quantity) || 0, item.product.unit || ''), 0);

    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const yearStart = new Date(new Date().getFullYear(), 0, 1).getTime();

    const currentMonthOrders = orders.filter(o => new Date(o.createdAt?.toDate?.() || o.createdAt || Date.now()).getTime() >= monthStart);
    const currentYearOrders = orders.filter(o => new Date(o.createdAt?.toDate?.() || o.createdAt || Date.now()).getTime() >= yearStart);

    const monthKg = calcKg(currentMonthOrders);
    const yearKg = calcKg(currentYearOrders);

    if (hasYearly && (yearKg + cartKg > yearlyLimitKg)) {
      showNotification(`Yearly limit of 30 quintal exceeded. You have ${Math.max(0, yearlyLimitKg - yearKg).toFixed(1)} kg remaining this year.`, true);
      return;
    } else if (hasMonthly && (monthKg + cartKg > monthlyLimitKg)) {
      showNotification(`Monthly limit of 15 quintal exceeded. You have ${Math.max(0, monthlyLimitKg - monthKg).toFixed(1)} kg remaining this month.`, true);
      return;
    } else if (!hasYearly && !hasMonthly && isExpired && (monthKg + cartKg > monthlyLimitKg)) {
      if (window.confirm(`Free monthly limit of 5 quintal exceeded! Subscribe to a premium plan to continue purchasing?`)) {
        navigate('/subscriptions');
      }
      return;
    }

    setIsSubmittingOrder(true);
    // Group cart items by supplier
    const itemsBySupplier: {[key: string]: typeof cart} = {};
    cart.forEach(item => {
      if (!itemsBySupplier[item.product.supplierId]) itemsBySupplier[item.product.supplierId] = [];
      itemsBySupplier[item.product.supplierId].push(item);
    });

    try {
      // Create an order per supplier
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
        const totalAmount = applyGroupDiscount ? Math.floor(subTotalAmount * 0.85) : subTotalAmount;

        await dbClient.add('orders', {
          buyerId: user.uid,
          buyerName: user.name,
          buyerPhone: phone.trim(),
          deliveryAddress: address.trim(),
          supplierId,
          items: orderItems,
          totalAmount,
          isGroupBuy: applyGroupDiscount,
          societyCode: applyGroupDiscount ? societyCode.trim() : null,
          status: 'Pending',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isAgriInput: items[0].product.isAgriInput || false
        });

        // Decrement product quantity
        for (const item of items) {
          if (item.product.quantity !== undefined) {
            const newQuantity = Math.max(0, item.product.quantity - item.quantity);
            await dbClient.update('products', item.product.id, {
              quantity: newQuantity,
              status: newQuantity === 0 ? 'Out of Stock' : (item.product.status || 'Listed')
            });
          }
        }
      }
      setCart([]);
      setShowCheckout(false);
      setActiveTab('orders');
      setIsGroupBuy(false);
      setSocietyCode('');
      showNotification('Order placed successfully! Track status in My Orders.');
    } catch (error) {
      console.error(error);
      showNotification('Failed to place order', true);
    } finally {
      setIsSubmittingOrder(false);
    }
  };
  // Filter products by search and category list
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          p.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          p.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const categories = ['All', 'Vegetables', 'Fruits', 'Dairy', 'Grains'];
  const liveFarmsCount = new Set(products.map(p => p.supplierId).filter(Boolean)).size;
  const hour = new Date().getHours();
  const greetingText = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  const rawFirstName = (user?.name || '').trim().split(/\s+/)[0] || 'Friend';
  const displayFirstName = rawFirstName.charAt(0).toUpperCase() + rawFirstName.slice(1);
  const locationLabel = [user?.village, user?.city || user?.district].filter(Boolean).join(', ') || 'Set Location';
  const cartItemCount = cart.reduce((s, i) => s + i.quantity, 0);

  const generateOrderBill = async (order: OrderRecord) => {
    const doc = new jsPDF();
    const logoUrl = await getLogoPngBase64();

    // 1. Header with brand color
    doc.setFillColor(5, 150, 105); // emerald-600
    doc.rect(0, 0, 210, 45, 'F');
    
    // Add Logo
    if (logoUrl) {
      doc.addImage(logoUrl, 'PNG', 14, 10, 25, 25);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(26);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi Fresh', 45, 24);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text('Official Order Invoice', 45, 32);
    } else {
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(26);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi Fresh', 14, 24);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text('Official Order Invoice', 14, 32);
    }

    // 2. Order Metadata
    doc.setTextColor(55, 65, 81); // gray-700
    doc.setFontSize(10);
    
    doc.setFont('helvetica', 'bold');
    doc.text('BILL TO:', 14, 60);
    doc.setFont('helvetica', 'normal');
    doc.text(order.buyerName || user?.name || 'Customer', 14, 66);
    doc.text(order.deliveryAddress, 14, 72);
    if (order.buyerPhone) doc.text(`Phone: ${order.buyerPhone}`, 14, 78);

    doc.setFont('helvetica', 'bold');
    doc.text('ORDER DETAILS:', 120, 60);
    doc.setFont('helvetica', 'normal');
    doc.text(`Order ID: #${order.id?.slice(0, 8).toUpperCase()}`, 120, 66);
    const createdRaw =
      typeof order.createdAt === 'object' && order.createdAt.toDate
        ? order.createdAt.toDate()
        : new Date(typeof order.createdAt === 'string' ? order.createdAt : Date.now());
    doc.text(`Date: ${createdRaw.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`, 120, 72);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Status:', 120, 78);
    const isPaid = order.paymentStatus === 'Done';
    doc.setTextColor(isPaid ? 22 : 202, isPaid ? 163 : 138, isPaid ? 74 : 4); // green-600 : yellow-600
    doc.text(isPaid ? 'PAID' : 'PENDING', 135, 78);
    
    // 3. Table using autotable
    const tableData = (order.items || []).map((item: OrderItem) => [
      item.productName,
      `${item.quantity} ${item.unit || ''}`,
      `Rs. ${item.price}`,
      `Rs. ${item.totalAmount}`
    ]);

    autoTable(doc, {
      startY: 90,
      head: [['Item Description', 'Quantity', 'Unit Price', 'Total']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
      styles: { fontSize: 10, cellPadding: 6, textColor: [55, 65, 81] },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      margin: { top: 10, left: 14, right: 14 },
    });

    // 4. Totals summary
    // @ts-ignore
    const finalY = doc.lastAutoTable.finalY || 150;
    
    doc.setFillColor(243, 244, 246);
    doc.rect(120, finalY + 10, 76, 25, 'F');
    
    doc.setTextColor(55, 65, 81);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Grand Total:', 125, finalY + 26);
    
    doc.setTextColor(5, 150, 105);
    doc.setFontSize(14);
    doc.text(`Rs. ${order.totalAmount}`, 160, finalY + 26);

    // 5. Footer
    doc.setTextColor(156, 163, 175);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('Thank you for supporting local Indian farmers!', 105, 280, { align: 'center' });

    doc.save(`KisanSaathi_Invoice_${order.id?.slice(0, 8)}.pdf`);
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] pb-36">
      {/* Toast Notification Container */}
      <AnimatePresence>
        {notification && (
          <motion.div
            role={notification.isError ? 'alert' : 'status'}
            aria-live="polite"
            initial={{ opacity: 0, y: -40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92 }}
            className="fixed top-4 left-4 right-4 z-[70] max-w-sm mx-auto"
          >
            <div className={`px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2.5 backdrop-blur-md ${notification.isError ? 'bg-red-50/95 text-[#BA1A1A] border-red-200 dark:bg-red-950/90 dark:text-red-200 dark:border-red-900' : 'bg-[#FFFFFF]/95 text-[#005223] border-[#236B38]/25 dark:bg-[#191D18]/95 dark:text-[#8ED799] dark:border-[#8ED799]/30'}`}>
              <ShieldCheck size={16} className={notification.isError ? 'text-[#BA1A1A] dark:text-red-300' : 'text-[#005223] dark:text-[#8ED799]'} />
              <span>{notification.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stitch V2 Compact Refined Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F7FAF3]/92 dark:bg-[#101410]/92 backdrop-blur-xl border-b border-[#BFC9BD]/70 dark:border-[#404940]/80 px-4 pt-4 pb-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#005223] dark:text-[#8ED799]">
              KisanSaathi Fresh
            </span>
            <h1 className="font-display text-[22px] leading-tight text-[#181D18] dark:text-[#E0E4DC] truncate">
              {greetingText}, {displayFirstName}
            </h1>
            <button
              type="button"
              onClick={() => { navigate('/profile'); }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#404940] dark:text-[#BFC9BD] hover:text-[#005223] dark:hover:text-[#8ED799] self-start mt-0.5 transition-colors max-w-full"
            >
              <MapPin size={13} className="text-[#005223] dark:text-[#8ED799] shrink-0" aria-hidden="true" />
              <span className="truncate">{locationLabel}</span>
              <ChevronRight size={13} className="opacity-70 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="w-10 h-10 rounded-full bg-[#F1F5ED] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] inline-flex items-center justify-center shrink-0"
            >
              {theme === 'dark' ? (
                <Sun size={18} className="text-[#FEB64D]" />
              ) : (
                <Moon size={18} className="text-[#005223]" />
              )}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => { navigate('/profile'); }}
              aria-label="Open consumer profile"
              className="w-10 h-10 rounded-full border-2 border-[#005223] dark:border-[#8ED799] bg-[#005223] dark:bg-[#236B38] text-white font-display text-base inline-flex items-center justify-center shrink-0 shadow-xs"
            >
              {displayFirstName.charAt(0)}
            </motion.button>
          </div>
        </div>

        {/* Segmented Pill Switcher */}
        <div
          role="tablist"
          aria-label="Consumer marketplace modes"
          className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#ECEFE7] dark:bg-[#1C211C] border border-[#BFC9BD]/60 dark:border-[#404940]/70"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shop'}
            onClick={() => { switchTab('shop'); }}
            className={`min-h-[38px] px-2 rounded-full text-xs font-semibold flex items-center justify-center whitespace-nowrap transition-all ${
              activeTab === 'shop'
                ? 'bg-[#FFFFFF] dark:bg-[#2A3129] text-[#005223] dark:text-[#8ED799] shadow-xs font-bold'
                : 'text-[#404940] dark:text-[#BFC9BD] hover:text-[#181D18] dark:hover:text-[#E0E4DC]'
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'orders'}
            onClick={() => { switchTab('orders'); }}
            className={`min-h-[38px] px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
              activeTab === 'orders'
                ? 'bg-[#FFFFFF] dark:bg-[#2A3129] text-[#005223] dark:text-[#8ED799] shadow-xs font-bold'
                : 'text-[#404940] dark:text-[#BFC9BD] hover:text-[#181D18] dark:hover:text-[#E0E4DC]'
            }`}
          >
            <span>Orders</span>
            {orders.length > 0 && (
              <span className="text-[10px] font-bold font-tabular px-1.5 py-0.5 rounded-full bg-[#FEB64D] text-[#181D18]">
                {orders.length}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="px-4 py-4 flex flex-col gap-5">
        {activeTab === 'shop' && (
          <div className="flex flex-col gap-5">
            {/* Stitch V2 Editorial Hero Banner Card */}
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Fresh harvest and Society Cart"
              className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#236B38] via-[#175B2E] to-[#00461E] dark:from-[#1B3A23] dark:via-[#142A1A] dark:to-[#0E1A11] text-white p-4 shadow-[0_14px_30px_-14px_rgba(0,82,35,0.45)] flex flex-col gap-3.5 border border-white/10 dark:border-[#8ED799]/15"
            >
              {/* Crisp Decorative Botanical Geometry */}
              <svg aria-hidden="true" viewBox="0 0 180 180" className="absolute -right-6 -bottom-8 w-44 h-44 opacity-[0.18] pointer-events-none text-[#FEB64D]">
                <circle cx="110" cy="110" r="64" fill="currentColor" />
                <path d="M40 150 C50 85, 110 45, 160 35 C150 95, 110 140, 40 150 Z" fill="currentColor" opacity="0.55" />
              </svg>
              <div aria-hidden="true" className="absolute -top-10 -left-10 w-32 h-32 rounded-full bg-[#FEB64D]/22 blur-xl pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FEB64D] text-[#181D18] inline-flex items-center gap-1 whitespace-nowrap">
                  <Sun size={12} strokeWidth={2.5} aria-hidden="true" />
                  <span>Direct Farm Harvest</span>
                </span>
                <span className="text-[11px] font-bold font-tabular px-2.5 py-1 rounded-full bg-white text-[#005223] dark:bg-[#101410]/85 dark:text-[#8ED799] inline-flex items-center gap-1 whitespace-nowrap border border-transparent dark:border-[#8ED799]/25">
                  <Leaf size={12} aria-hidden="true" />
                  <span>{liveFarmsCount > 0 ? `${liveFarmsCount} ${liveFarmsCount === 1 ? 'Farm' : 'Farms'} Live` : `${products.length} Live`}</span>
                </span>
              </div>

              <div className="relative z-10 flex flex-col gap-1 max-w-[270px]">
                <h2 className="font-display text-[26px] leading-[1.12] tracking-tight text-white">
                  Fresh from local farms
                </h2>
                <p className="text-xs text-white/90 leading-relaxed">
                  Zero cold-storage, zero middlemen. Direct from verified growers near you.
                </p>
              </div>

              {/* Society Cart CTA Strip inside Hero */}
              <div className="relative z-10 rounded-xl bg-white dark:bg-[#191D18] text-[#181D18] dark:text-[#E0E4DC] p-3 flex items-center justify-between gap-2.5 shadow-sm border border-transparent dark:border-[#404940]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-lg bg-[#FEB64D]/25 dark:bg-[#835400]/40 text-[#835400] dark:text-[#FEB64D] inline-flex items-center justify-center shrink-0">
                    <Users size={18} aria-hidden="true" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-bold truncate">Society Cart • 15% OFF</span>
                    <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD] truncate">Pool orders with neighbors</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsGroupBuy(true);
                    if (cart.length > 0) {
                      setShowCheckout(true);
                    } else {
                      showNotification('Add produce to your cart to unlock 15% OFF Society Cart!');
                    }
                  }}
                  className="min-h-[38px] px-3.5 rounded-lg bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                >
                  <span>Pool</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </motion.section>

            {/* Smart Search Bar + Category Chips */}
            <section aria-label="Search and filter produce" className="flex flex-col gap-3">
              <div className="relative flex items-center">
                <Search size={18} className="absolute left-3.5 text-[#404940] dark:text-[#BFC9BD] pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); }}
                  placeholder="Search tomatoes, A2 milk, grains..."
                  className="w-full min-h-[48px] bg-[#FFFFFF] dark:bg-[#191D18] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 dark:placeholder:text-[#BFC9BD]/70 rounded-xl pl-10 pr-4 text-sm font-medium outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] dark:focus:border-[#8ED799]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => { setSearchQuery(''); }}
                    className="absolute right-3 w-7 h-7 rounded-full bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Categories scroll */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5" role="group" aria-label="Produce categories">
                {categories.map((cat) => {
                  const selected = selectedCategory === cat;
                  return (
                    <button
                      type="button"
                      key={cat}
                      aria-pressed={selected}
                      onClick={() => { setSelectedCategory(cat); }}
                      className={`whitespace-nowrap min-h-[38px] px-4 rounded-full text-xs font-semibold border transition-all shrink-0 ${
                        selected
                          ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] border-[#005223] dark:border-[#8ED799] font-bold shadow-xs'
                          : 'bg-[#FFFFFF] dark:bg-[#191D18] text-[#181D18] dark:text-[#E0E4DC] border-[#BFC9BD] dark:border-[#404940]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Elevated 2-Column Produce Grid */}
            <section aria-label="Morning harvest produce" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">
                  Morning Harvest
                </h2>
                <span className="text-[11px] font-bold text-[#005223] dark:text-[#8ED799] font-tabular">
                  {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 items-stretch">
                {filteredProducts.length === 0 ? (
                  <div className="col-span-2 text-center py-12 bg-[#FFFFFF] dark:bg-[#191D18] rounded-2xl border border-dashed border-[#BFC9BD] dark:border-[#404940] px-6">
                    <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#F1F5ED] dark:bg-[#232B23] text-[#005223] dark:text-[#8ED799] flex items-center justify-center">
                      <ShoppingBasket size={26} />
                    </div>
                    <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">
                      {searchQuery || selectedCategory !== 'All' ? 'No Matching Produce' : 'Fresh Listings Coming Soon'}
                    </h3>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1 leading-relaxed max-w-[260px] mx-auto">
                      {searchQuery || selectedCategory !== 'All'
                        ? 'Try another search term or switch back to All categories.'
                        : 'Verified local farmers haven’t listed produce here yet. Check Local Farmers or subscribe for daily milk.'}
                    </p>
                    <div className="mt-4 flex items-center justify-center gap-2">
                      {(searchQuery || selectedCategory !== 'All') ? (
                        <button
                          type="button"
                          onClick={() => { setSearchQuery(''); setSelectedCategory('All'); }}
                          className="min-h-[38px] px-4 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold"
                        >
                          Clear Filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { navigate('/directory'); }}
                          className="min-h-[38px] px-4 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <span>Browse Farmers</span>
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  filteredProducts.map(p => {
                    const cartEntry = cart.find(item => item.product.id === p.id);
                    const hasValidImg = isValidImageSrc(p.image);
                    return (
                      <Tilt3DCard
                        key={p.id}
                        maxTilt={7}
                        className="h-full rounded-xl bg-[#FFFFFF] dark:bg-[#191D18] border border-[#BFC9BD]/85 dark:border-[#404940] overflow-hidden flex flex-col shadow-xs"
                      >
                        <div className="relative h-28 bg-gradient-to-br from-[#E6F1E3] via-[#F1F5ED] to-[#FEF4E1] dark:from-[#1B2A1E] dark:via-[#191D18] dark:to-[#241E14] flex items-center justify-center overflow-hidden">
                          {hasValidImg ? (
                            <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-1 text-[#005223]/65 dark:text-[#8ED799]/65">
                              <Sprout size={32} strokeWidth={1.6} />
                              <span className="text-[10px] font-bold uppercase tracking-wider">{p.category || 'Fresh'}</span>
                            </div>
                          )}
                          {p.certified ? (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white dark:bg-[#191D18] text-[#005223] dark:text-[#8ED799] text-[9.5px] font-bold shadow-xs inline-flex items-center gap-0.5">
                              <ShieldCheck size={10} /> Organic
                            </span>
                          ) : (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/92 dark:bg-[#101410]/85 text-[#181D18] dark:text-[#E0E4DC] text-[9.5px] font-bold shadow-xs">
                              {p.category}
                            </span>
                          )}
                        </div>

                        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <h3 className="text-[14px] font-semibold text-[#181D18] dark:text-[#E0E4DC] leading-snug truncate">
                              {p.name}
                            </h3>
                            {p.farmerName && (
                              <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD] truncate inline-flex items-center gap-1">
                                <UserIcon size={10} className="text-[#005223] dark:text-[#8ED799] shrink-0" />
                                <span className="truncate">{p.farmerName}</span>
                              </span>
                            )}
                            {p.quantity !== undefined && (
                              <span className="text-[10px] font-bold font-tabular text-[#404940] dark:text-[#BFC9BD] mt-0.5">
                                {p.quantity > 0 ? `${p.quantity} ${p.unit} left` : 'Out of stock'}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#BFC9BD]/40 dark:border-[#404940]">
                            <div className="font-tabular leading-tight">
                              <span className="text-[15px] font-bold text-[#181D18] dark:text-[#E0E4DC]">₹{p.price}</span>
                              <span className="text-[10px] text-[#404940] dark:text-[#BFC9BD]">/{p.unit}</span>
                            </div>

                            {p.status === 'Out of Stock' || p.quantity === 0 ? (
                              <span className="text-[10px] font-bold text-[#BA1A1A] dark:text-red-300 px-2 py-1 bg-red-50 dark:bg-red-950/40 rounded-md">
                                Out
                              </span>
                            ) : cartEntry ? (
                              <div className="inline-flex items-center rounded-lg bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] overflow-hidden shadow-xs">
                                <button
                                  type="button"
                                  aria-label={`Remove one ${p.name}`}
                                  onClick={() => { removeFromCart(p.id); }}
                                  className="w-7 h-8 flex items-center justify-center active:bg-black/15"
                                >
                                  <Minus size={13} strokeWidth={2.5} />
                                </button>
                                <span className="text-xs font-bold font-tabular min-w-[18px] text-center">
                                  {cartEntry.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Add one more ${p.name}`}
                                  onClick={() => { addToCart(p); }}
                                  className="w-7 h-8 flex items-center justify-center active:bg-black/15"
                                >
                                  <Plus size={13} strokeWidth={2.5} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => { addToCart(p); }}
                                aria-label={`Add ${p.name} to cart`}
                                className="w-9 h-9 rounded-lg bg-[#E4F0E2] dark:bg-[#236B38]/60 text-[#005223] dark:text-[#9FE9A9] inline-flex items-center justify-center hover:bg-[#005223] hover:text-white dark:hover:bg-[#8ED799] dark:hover:text-[#003916] active:scale-90 transition-all"
                              >
                                <Plus size={18} strokeWidth={2.5} />
                              </button>
                            )}
                          </div>
                        </div>
                      </Tilt3DCard>
                    );
                  })
                )}
              </div>
            </section>

            {/* Bottom Trust Strip */}
            <section className="rounded-xl bg-[#F1F5ED] dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] p-4 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FEB64D]/25 dark:bg-[#835400]/40 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center shrink-0">
                <Leaf size={20} />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm text-[#181D18] dark:text-[#E0E4DC]">Direct From India’s Soil</h4>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5 leading-snug">
                  100% of every order goes straight to verified local farmers — zero middlemen.
                </p>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-3.5">
            {orders.length === 0 ? (
              <div className="text-center py-14 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940] p-6">
                <ShoppingBag size={40} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-3" />
                <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No Purchases Yet</h3>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Place an order from the Shop tab to track delivery here.</p>
              </div>
            ) : (
              orders.map(o => (
                <div key={o.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl p-4 border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col gap-3">
                  <div className="flex justify-between items-center pb-2.5 border-b border-[#BFC9BD]/40 dark:border-[#404940]">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">Order No.</div>
                      <div className="flex items-center gap-2">
                        <div className="text-xs font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">#{o.id?.slice(0, 8).toUpperCase()}</div>
                        {o.isGroupBuy && (
                          <span className="bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] text-[9px] px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1">
                            <Users size={9} /> Society Drop
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={`text-[10px] px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1
                      ${o.status === 'Pending' ? 'bg-[#FEB64D]/25 text-[#835400] dark:bg-[#FEB64D]/15 dark:text-[#FEB64D]' :
                        o.status === 'Accepted' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' :
                        o.status === 'Dispatched' ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300' :
                        'bg-[#236B38]/12 text-[#005223] dark:bg-[#8ED799]/15 dark:text-[#8ED799]'}`}
                    >
                      {o.status === 'Delivered' ? <CheckCircle size={11}/> : <Clock size={11}/>}
                      {o.status}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {(o.items || []).map((item: OrderItem, i: number) => (
                      <div key={i} className="flex justify-between text-xs">
                        <span className="text-[#181D18] dark:text-[#E0E4DC] font-medium flex items-center gap-1.5">
                          <span className="bg-[#F1F5ED] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] px-1.5 py-0.5 rounded font-bold font-tabular text-[10px]">{item.quantity}x</span>
                          {item.productName}
                        </span>
                        <span className="font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">₹{item.totalAmount}</span>
                      </div>
                    ))}
                  </div>

                  {/* Order Progress Timeline */}
                  <div className="pt-2 border-t border-[#BFC9BD]/40 dark:border-[#404940]">
                    <div className="flex items-center justify-between text-[10px] text-[#404940] dark:text-[#BFC9BD] font-bold mb-2">
                      <span>Order Timeline</span>
                      <span className="text-[#005223] dark:text-[#8ED799]">Live Status</span>
                    </div>
                    <div className="grid grid-cols-4 gap-0.5 relative pt-1">
                      <div className="absolute top-3.5 left-6 right-6 h-1 bg-[#ECEFE7] dark:bg-[#272B26] z-0 rounded-full" />
                      <div className="absolute top-3.5 left-6 h-1 bg-[#005223] dark:bg-[#8ED799] z-0 transition-all rounded-full" style={{
                        width: o.status === 'Pending' ? '0%' : o.status === 'Accepted' ? '33%' : o.status === 'Dispatched' ? '66%' : 'calc(100% - 3rem)'
                      }} />

                      {[
                        { label: 'Placed', stepStatus: 'Pending', stepIndex: 0 },
                        { label: 'Accepted', stepStatus: 'Accepted', stepIndex: 1 },
                        { label: 'Transit', stepStatus: 'Dispatched', stepIndex: 2 },
                        { label: 'Delivered', stepStatus: 'Delivered', stepIndex: 3 },
                      ].map((step, idx) => {
                        const statuses = ['Pending', 'Accepted', 'Dispatched', 'Delivered'];
                        const currentIdx = statuses.indexOf(o.status || 'Pending');
                        const isDone = currentIdx >= idx;
                        const isCurrent = currentIdx === idx;
                        return (
                          <div key={idx} className="flex flex-col items-center text-center z-10">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold font-tabular transition-colors ${
                              isDone ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]' : 'bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD]'
                            } ${isCurrent ? 'ring-4 ring-[#236B38]/20 dark:ring-[#8ED799]/25' : ''}`}>
                              {idx + 1}
                            </div>
                            <span className={`text-[10px] mt-1 font-semibold ${isDone ? 'text-[#005223] dark:text-[#8ED799]' : 'text-[#404940] dark:text-[#BFC9BD]'}`}>{step.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-2.5 border-t border-[#BFC9BD]/40 dark:border-[#404940] gap-2">
                    <div className="text-[11px] text-[#404940] dark:text-[#BFC9BD] flex items-center gap-1 min-w-0 truncate">
                      <MapPin size={12} className="shrink-0" /> <span className="truncate">{o.deliveryAddress?.slice(0, 32)}</span>
                    </div>
                    <div className="font-display text-lg font-tabular text-[#005223] dark:text-[#8ED799] shrink-0">₹{o.totalAmount}</div>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold ${
                      o.paymentStatus === 'Done'
                        ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
                        : 'bg-[#FEB64D]/25 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D]'
                    }`}>
                      Payment: {o.paymentStatus === 'Done' ? 'Done' : 'Pending'}
                    </span>
                    <button
                      type="button"
                      onClick={() => generateOrderBill(o)}
                      className="min-h-[36px] text-xs bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] flex items-center gap-1.5 px-3.5 rounded-xl font-bold"
                    >
                      <Download size={13} /> Invoice PDF
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Stitch V2 Floating Cart Bar cleanly above floating bottom dock */}
      {cart.length > 0 && !showCheckout && activeTab === 'shop' && (
        <div className="fixed bottom-[94px] left-0 right-0 px-4 pr-20 z-30 max-w-md mx-auto">
          <motion.button
            type="button"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            onClick={() => { setShowCheckout(true); }}
            className="w-full min-h-[56px] bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] rounded-2xl px-3.5 py-2 shadow-[0_14px_30px_-8px_rgba(0,82,35,0.55)] flex items-center justify-between gap-2.5 border border-[#FEB64D]/35"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-white/18 dark:bg-[#003916]/15 flex items-center justify-center shrink-0">
                <ShoppingBasket size={18} />
              </span>
              <div className="flex flex-col text-left min-w-0">
                <span className="text-xs font-bold font-tabular truncate">
                  {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} • ₹{cartTotal.toLocaleString('en-IN')}
                </span>
                <span className="text-[10.5px] opacity-85 truncate">
                  {applyGroupDiscount ? '15% Society Cart discount applied' : 'Tap to checkout or add Society code'}
                </span>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-white text-[#005223] dark:bg-[#101410] dark:text-[#8ED799] text-xs font-bold inline-flex items-center gap-1 shrink-0">
              <span>Checkout</span>
              <ArrowRight size={13} />
            </span>
          </motion.button>
        </div>
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <div
          onClick={() => { setShowCheckout(false); }}
          className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-xs"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Checkout Basket"
            onClick={(e) => { e.stopPropagation(); }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            className="bg-[#FFFFFF] dark:bg-[#1C211C] w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 safe-area-bottom overflow-y-auto max-h-[90vh] shadow-2xl relative border-t-4 border-[#005223] dark:border-[#8ED799]"
          >
            <div className="flex justify-between items-center mb-5">
              <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">Checkout Basket</h2>
              <button type="button" onClick={() => { setShowCheckout(false); }} className="text-[#404940] dark:text-[#BFC9BD] font-bold text-xs bg-[#F1F5ED] dark:bg-[#272B26] px-3 py-1.5 rounded-full">Dismiss</button>
            </div>

            <div className="space-y-2.5 mb-5">
              {cart.map(item => (
                <div key={item.product.id} className="flex justify-between items-center bg-[#F1F5ED] dark:bg-[#272B26] p-2.5 rounded-2xl">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={item.product.image} alt={item.product.name} className="w-12 h-12 rounded-xl object-cover bg-white" />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#181D18] dark:text-[#E0E4DC] leading-tight truncate">{item.product.name}</div>
                      <div className="text-[11px] font-tabular text-[#404940] dark:text-[#BFC9BD] mt-0.5">₹{item.product.price}/{item.product.unit}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-[#FFFFFF] dark:bg-[#1C211C] p-1 rounded-xl border border-[#BFC9BD]/70 dark:border-[#404940] shrink-0">
                    <button type="button" onClick={() => { removeFromCart(item.product.id); }} className="w-7 h-7 text-[#404940] dark:text-[#BFC9BD] font-bold text-sm hover:text-[#BA1A1A]">-</button>
                    <span className="font-bold font-tabular text-xs text-[#181D18] dark:text-[#E0E4DC] min-w-[16px] text-center">{item.quantity}</span>
                    <button type="button" onClick={() => { addToCart(item.product); }} className="w-7 h-7 text-[#005223] dark:text-[#8ED799] font-bold text-sm">+</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-4 mb-5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Delivery Address</label>
                <div className="relative">
                  <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD]" />
                  <input
                    type="text"
                    value={address}
                    onChange={e => { setAddress(e.target.value); }}
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl pl-10 pr-4 text-sm font-medium outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-[#181D18] dark:text-[#E0E4DC]"
                    placeholder="Full delivery address"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Contact Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => { setPhone(e.target.value); }}
                  className="w-full min-h-[46px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm font-medium outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-[#181D18] dark:text-[#E0E4DC]"
                  placeholder="Mobile number"
                />
              </div>

              <div className="bg-[#236B38]/8 dark:bg-[#8ED799]/10 p-4 rounded-2xl border border-[#005223]/20 dark:border-[#8ED799]/25 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#005223] dark:text-[#8ED799] flex items-center gap-1.5"><Users size={15} /> Group Buy (Society Cart)</h4>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5">Pool delivery &amp; get 15% off cart total</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input type="checkbox" className="sr-only peer" checked={isGroupBuy} onChange={e => { setIsGroupBuy(e.target.checked); }} />
                    <div className="w-11 h-6 bg-[#BFC9BD] dark:bg-[#404940] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#005223]"></div>
                  </label>
                </div>

                <AnimatePresence>
                  {isGroupBuy && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                      <label className="block text-[11px] font-bold uppercase text-[#005223] dark:text-[#8ED799] mb-1.5 mt-1">Society / Apartment Code</label>
                      <input
                        type="text"
                        value={societyCode}
                        onChange={e => { setSocietyCode(e.target.value); }}
                        className="w-full min-h-[44px] bg-[#FFFFFF] dark:bg-[#101410] border border-[#005223]/30 dark:border-[#8ED799]/35 rounded-xl px-4 text-sm font-medium outline-none text-[#181D18] dark:text-[#E0E4DC]"
                        placeholder="e.g. GREENWOODS-A"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <button
              type="button"
              onClick={placeOrder}
              disabled={isSubmittingOrder || !address.trim() || !phone.trim() || cart.length === 0}
              className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-bold rounded-2xl flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm transition-all"
            >
              {isSubmittingOrder ? 'Placing Order...' : `Confirm Purchase • ₹${cartTotal.toLocaleString('en-IN')}`}
            </button>
          </motion.div>
        </div>
      )}
    </div>
  );
}
