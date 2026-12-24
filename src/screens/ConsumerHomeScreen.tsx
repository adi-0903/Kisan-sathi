import React, { useState, useEffect } from 'react';
import { dbClient } from '../lib/dbClient';
import { useAuth, User } from '../lib/AuthContext';
import { useSubscription } from '../lib/subscription';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag, MapPin, Package, Clock, CheckCircle, Database, Search, Filter, ShieldCheck, Heart, User as UserIcon, HelpCircle, Users, Download, Plus, X, Sprout, TestTube, Bug, Wheat, Leaf, Store } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getLogoPngBase64 } from '../lib/pdfLogo';
import { AmbientParticles, Tilt3DCard } from '../components/Motion3D';
import { compressImageFile, isValidImageSrc } from '../lib/imageUtils';
import { ImagePlus, Trash2 } from 'lucide-react';

export function ConsumerHomeScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { isExpired, daysLeft } = useSubscription();
  const [activeTab, setActiveTab] = useState<'shop' | 'orders' | 'agri_inputs'>('shop');
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [cart, setCart] = useState<{product: any, quantity: number}[]>([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [address, setAddress] = useState(user?.village || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [mySubs, setMySubs] = useState<any[]>([]);
  
  // Society Cart
  const [isGroupBuy, setIsGroupBuy] = useState(false);
  const [societyCode, setSocietyCode] = useState('');
  
  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  
  // Custom dialog notifications
  const [notification, setNotification] = useState<{message: string, isError?: boolean} | null>(null);

  // Agri Inputs Management
  const [agriInputs, setAgriInputs] = useState<any[]>([]);
  const [incomingOrders, setIncomingOrders] = useState<any[]>([]);
  const [agriInputsSubTab, setAgriInputsSubTab] = useState<'listings' | 'orders'>('listings');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingInput, setEditingInput] = useState<any>(null);
  const [isSupplierEnabled, setIsSupplierEnabled] = useState<boolean>(() => {
    try {
      return Boolean((user as any)?.isAgriSupplier || localStorage.getItem(`ks_supplier_mode_${user?.uid}`) === 'true');
    } catch {
      return false;
    }
  });
  const [supplierShopName, setSupplierShopName] = useState<string>(() => {
    try {
      return (user as any)?.shopName || localStorage.getItem(`ks_supplier_shop_${user?.uid}`) || '';
    } catch {
      return '';
    }
  });
  const [imageUploading, setImageUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [newInput, setNewInput] = useState<any>({
    name: '',
    category: 'Seeds',
    price: 0,
    unit: 'kg',
    quantity: 0,
    description: '',
    image: '',
    status: 'Listed'
  });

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
      return () => unsub();
    }
  }, [activeTab]);

  useEffect(() => {
    if (user && activeTab === 'agri_inputs') {
      const unsub = dbClient.subscribe('products', [
        { field: 'supplierId', op: '==', value: user.uid },
        { field: 'isAgriInput', op: '==', value: true }
      ], (items) => {
        setAgriInputs(items);
      });
      return () => unsub();
    }
  }, [user, activeTab]);

  // Fetch incoming orders for agri inputs
  useEffect(() => {
    if (user && activeTab === 'agri_inputs' && agriInputsSubTab === 'orders') {
      const unsub = dbClient.subscribe('orders', [
        { field: 'supplierId', op: '==', value: user.uid },
        { field: 'isAgriInput', op: '==', value: true }
      ], (items) => {
        setIncomingOrders(items);
      });
      return () => unsub();
    }
  }, [user, activeTab, agriInputsSubTab]);

  // Always subscribe buyer orders so the badge count and quota checks are accurate
  useEffect(() => {
    if (user) {
      const unsub = dbClient.subscribe('orders', [{ field: 'buyerId', op: '==', value: user.uid }], (items) => {
        setOrders(Array.isArray(items) ? items : []);
      });
      return () => unsub();
    }
  }, [user]);

  // Fetch subscriptions
  useEffect(() => {
    if (user) {
      const unsub = dbClient.subscribe('subscriptions', [{ field: 'consumerId', op: '==', value: user.uid }], (items) => {
        setMySubs(items);
      });
      return () => unsub();
    }
  }, [user]);

  const addToCart = (product: any) => {
    const existing = cart.find(item => item.product.id === product.id);
    if (existing) {
      if (product.quantity !== undefined && existing.quantity >= product.quantity) {
        showNotification(`Only ${product.quantity} ${product.unit} available`, true);
        return;
      }
      setCart(cart.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      if (product.quantity !== undefined && product.quantity <= 0) {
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

    const calcKg = (list: any[]) => list.reduce((s, o) => s + (o.items || []).reduce((isum: number, item: any) =>
      isum + toKg(Number(item.quantity) || 0, item.unit), 0), 0);

    const cartKg = cart.reduce((isum: number, item: any) =>
      isum + toKg(Number(item.quantity) || 0, item.product.unit), 0);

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

  // Agri Input Handlers
  const handleEnableSupplierMode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedShop = supplierShopName.trim();
    if (trimmedShop.length < 2) {
      showNotification('Please enter your shop or business name.', true);
      return;
    }
    try {
      localStorage.setItem(`ks_supplier_mode_${user.uid}`, 'true');
      localStorage.setItem(`ks_supplier_shop_${user.uid}`, trimmedShop);
    } catch {}
    setIsSupplierEnabled(true);
    try {
      await dbClient.update('users', user.uid, {
        isAgriSupplier: true,
        shopName: trimmedShop,
      });
    } catch {}
    showNotification('Supplier mode activated!');
  };

  const handleInputImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError(null);
    setImageUploading(true);
    try {
      const dataUrl = await compressImageFile(file, 640, 0.78);
      setNewInput((prev: any) => ({ ...prev, image: dataUrl }));
    } catch (err: any) {
      setImageError(err?.message || 'Could not process image.');
    } finally {
      setImageUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveAgriInput = async () => {
    if (!newInput.name || !newInput.price || newInput.quantity === undefined || !user) return;
    const cleanImage = isValidImageSrc(newInput.image) ? newInput.image.trim() : null;
    const cleanDesc = (newInput.description || '').trim().slice(0, 280) || null;
    const sellerLabel = (supplierShopName || user.name || 'Verified Supplier').trim();

    try {
      if (editingInput) {
        await dbClient.update('products', editingInput.id, {
          name: newInput.name.trim(),
          category: newInput.category || 'Seeds',
          price: Number(newInput.price),
          unit: newInput.unit || 'kg',
          quantity: Number(newInput.quantity),
          description: cleanDesc,
          image: cleanImage,
          farmerName: sellerLabel,
        });
      } else {
        await dbClient.add('products', {
          supplierId: user.uid,
          name: newInput.name.trim(),
          category: newInput.category || 'Seeds',
          price: Number(newInput.price),
          unit: newInput.unit || 'kg',
          quantity: Number(newInput.quantity),
          description: cleanDesc,
          image: cleanImage,
          farmerName: sellerLabel,
          isAgriInput: true,
          status: 'Listed',
          createdAt: new Date().toISOString()
        });
      }

      setShowAddModal(false);
      setEditingInput(null);
      setImageError(null);
      setNewInput({
        name: '',
        category: 'Seeds',
        price: 0,
        unit: 'kg',
        quantity: 0,
        description: '',
        image: '',
        status: 'Listed'
      });
      showNotification('Agri input saved successfully');
    } catch (e) {
      console.error(e);
      showNotification('Error saving agri input', true);
    }
  };

  const handleDeleteAgriInput = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this listing?')) {
      try {
        await dbClient.delete('products', id);
        showNotification('Listing deleted');
      } catch (e) {
        console.error(e);
        showNotification('Error deleting listing', true);
      }
    }
  };

  const handleToggleAgriInputStock = async (p: any) => {
    try {
      await dbClient.update('products', p.id, {
        status: p.status === 'Listed' ? 'Out of Stock' : 'Listed'
      });
    } catch (e) {
      console.error(e);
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

  const categories = ['All', 'Vegetables', 'Fruits', 'Grains', 'Dairy'];

  const generateOrderBill = async (order: any) => {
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
    doc.text(`Date: ${new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`, 120, 72);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Status:', 120, 78);
    const isPaid = order.paymentStatus === 'Done';
    doc.setTextColor(isPaid ? 22 : 202, isPaid ? 163 : 138, isPaid ? 74 : 4); // green-600 : yellow-600
    doc.text(isPaid ? 'PAID' : 'PENDING', 135, 78);
    
    // 3. Table using autotable
    const tableData = order.items.map((item: any) => [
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
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-28">
      {/* Toast Notification Container */}
      <AnimatePresence>
        {notification && (
          <motion.div
            role={notification.isError ? 'alert' : 'status'}
            aria-live="polite"
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed top-4 left-4 right-4 z-[70] max-w-sm mx-auto"
          >
            <div className={`p-4 rounded-xl shadow-lg border text-sm font-bold flex items-center space-x-2 ${notification.isError ? 'bg-red-50 text-red-600 border-red-100' : 'bg-emerald-50 text-emerald-800 border-emerald-100'}`}>
              <ShieldCheck size={18} className={notification.isError ? 'text-red-500' : 'text-emerald-600'} />
              <span>{notification.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="ks-aurora-hero shadow-lg text-white rounded-b-[30px] overflow-hidden relative">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 ks-dot-grid opacity-50" />
        <AmbientParticles count={10} />
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#FEB64D]/22 rounded-full blur-2xl ks-float-slow" />

        <div className="px-4 pt-6 pb-5 relative z-10">
          <div className="flex justify-between items-center mb-1">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#9FE9A9] bg-white/10 px-2.5 py-1 rounded-full">Consumer Storefront</span>
            <span className="text-xs font-semibold text-emerald-100 flex items-center gap-1">
              <MapPin size={12} className="text-[#FEB64D]" aria-hidden="true" /> {user?.village || 'India'}
            </span>
          </div>

          <h1 className="text-2xl font-display font-bold tracking-tight mt-2">KisanSaathi Fresh</h1>
          <p className="text-xs text-emerald-100/90 mt-1">Direct-from-farm organic produce from local farmers</p>

          <div role="tablist" aria-label="Marketplace sections" className="grid grid-cols-3 gap-1 bg-black/20 backdrop-blur-md rounded-2xl p-1 mt-4 border border-white/10">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'shop'}
              onClick={() => setActiveTab('shop')}
              className={`py-2.5 px-1 text-[11px] font-bold rounded-xl transition-all whitespace-nowrap ${activeTab === 'shop' ? 'bg-white text-[#005223] shadow-sm' : 'text-emerald-100 hover:text-white'}`}
            >
              Shop
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => setActiveTab('orders')}
              className={`py-2.5 px-1 text-[11px] font-bold rounded-xl transition-all whitespace-nowrap ${activeTab === 'orders' ? 'bg-white text-[#005223] shadow-sm' : 'text-emerald-100 hover:text-white'}`}
            >
              Orders ({orders.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'agri_inputs'}
              onClick={() => setActiveTab('agri_inputs')}
              className={`py-2.5 px-1 text-[11px] font-bold rounded-xl transition-all whitespace-nowrap ${activeTab === 'agri_inputs' ? 'bg-white text-[#005223] shadow-sm' : 'text-emerald-100 hover:text-white'}`}
            >
              Agri Inputs
            </button>
          </div>
        </div>
      </header>

      <main className="p-4 space-y-5">
        {activeTab === 'shop' && (
          <div className="space-y-4">
            {/* Search and Filters */}
            <div className="space-y-3">
              <div className="relative">
                <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search tomatoes, fresh cow milk, grains..."
                  className="w-full min-h-[46px] bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 dark:placeholder:text-[#BFC9BD]/70 rounded-xl pl-10 pr-4 text-sm font-medium outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                />
              </div>

              {/* Categories scroll */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
                {categories.map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`whitespace-nowrap min-h-[36px] px-4 rounded-full text-xs font-bold border transition-all ${
                      selectedCategory === cat
                        ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] border-[#005223] dark:border-[#8ED799]'
                        : 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#404940] dark:text-[#BFC9BD] border-[#BFC9BD]/80 dark:border-[#404940]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Products Grid */}
            <div className="grid grid-cols-2 gap-3.5">
              {filteredProducts.length === 0 ? (
                <div className="col-span-2 text-center py-14 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940] p-6">
                  <Package size={40} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-3" />
                  <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No Farm Products Found</h3>
                  <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1 leading-relaxed">No produce matching your filter is currently available.</p>
                </div>
              ) : (
                filteredProducts.map(p => (
                  <Tilt3DCard key={p.id} maxTilt={8} className="ks-depth-card rounded-2xl p-3 flex flex-col justify-between">
                    <div>
                      <div className="relative mb-2.5">
                        <img src={p.image} alt={p.name} className="w-full h-28 object-cover rounded-xl bg-[#ECEFE7] dark:bg-[#272B26]" />
                        {p.certified && (
                          <div className="absolute top-1.5 right-1.5 bg-[#005223] text-white text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center">
                            <ShieldCheck size={9} className="mr-0.5" /> Organic
                          </div>
                        )}
                        <div className="absolute bottom-1.5 left-1.5 bg-[#101410]/70 backdrop-blur-xs text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                          {p.category}
                        </div>
                      </div>

                      <h3 className="font-display text-sm text-[#181D18] dark:text-[#E0E4DC] leading-snug truncate">{p.name}</h3>
                      {p.description && (
                        <p className="text-[10px] text-[#404940] dark:text-[#BFC9BD] mt-0.5 line-clamp-2 leading-normal">{p.description}</p>
                      )}

                      {p.farmerName && (
                        <div className="flex items-center gap-1 mt-1.5 text-[10px] text-[#005223] dark:text-[#8ED799] font-semibold bg-[#236B38]/10 dark:bg-[#8ED799]/15 px-2 py-0.5 rounded-full w-max max-w-full truncate">
                          <UserIcon size={9} />
                          <span className="truncate">{p.farmerName.split(' ')[0]}</span>
                        </div>
                      )}
                      {p.quantity !== undefined && p.quantity > 0 && (
                        <div className="text-[10px] font-tabular text-[#404940] dark:text-[#BFC9BD] mt-1">
                          {p.quantity} {p.unit} left
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#BFC9BD]/40 dark:border-[#404940]">
                      <div className="text-base font-bold font-tabular text-[#005223] dark:text-[#8ED799]">
                        ₹{p.price}<span className="text-[10px] font-normal text-[#404940] dark:text-[#BFC9BD] ml-0.5">/{p.unit}</span>
                      </div>
                      {p.status === 'Out of Stock' ? (
                        <div className="text-[10px] font-bold text-[#BA1A1A] px-2 py-1 bg-red-50 dark:bg-red-950/40 rounded-full">Out</div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          aria-label={`Add ${p.name} to cart`}
                          className="w-9 h-9 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] flex items-center justify-center font-bold hover:brightness-110 active:scale-90 transition-all text-base"
                        >
                          +
                        </button>
                      )}
                    </div>
                  </Tilt3DCard>
                ))
              )}
            </div>

            {/* Support Highlight Widget */}
            <div className="bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 p-4 rounded-2xl border border-[#C4841D]/30 flex items-start gap-3 mt-2">
              <div className="w-10 h-10 bg-[#FEB64D]/25 text-[#835400] dark:text-[#FEB64D] rounded-xl flex items-center justify-center shrink-0">
                <Leaf size={18} />
              </div>
              <div>
                <h4 className="font-display text-sm text-[#835400] dark:text-[#FEB64D]">Direct From India's Soil</h4>
                <p className="text-xs text-[#835400]/85 dark:text-[#FEB64D]/85 mt-0.5 leading-relaxed">
                  100% of order totals go straight to verified local farmers with zero middlemen.
                </p>
              </div>
            </div>

            {/* Society Cart Promo Widget */}
            <div className="bg-gradient-to-r from-[#005223] to-[#236B38] p-4 rounded-2xl border border-[#236B38] flex items-center justify-between text-white">
              <div>
                <h4 className="font-display text-base flex items-center gap-1.5"><Package size={16} className="text-[#FEB64D]" /> Society Cart</h4>
                <p className="text-xs text-[#E0E4DC]/90 mt-1 leading-relaxed max-w-[215px]">
                  Pool orders with neighbors and get <span className="font-bold bg-[#FEB64D]/25 text-[#FEB64D] px-1.5 py-0.5 rounded">15% OFF</span> delivery.
                </p>
              </div>
              <div className="bg-white/15 p-3 rounded-2xl shrink-0">
                <Users size={22} className="text-white" />
              </div>
            </div>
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
                    {o.items.map((item: any, i: number) => (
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

        {activeTab === 'agri_inputs' && (
          <div className="space-y-4">
            {!isSupplierEnabled && agriInputs.length === 0 ? (
              <form
                onSubmit={handleEnableSupplierMode}
                className="bg-[#FFFFFF] dark:bg-[#191D18] rounded-2xl p-5 border border-[#BFC9BD]/80 dark:border-[#404940] space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#DCEEDC] dark:bg-[#16341E] text-[#005223] dark:text-[#8ED799] flex items-center justify-center shrink-0">
                    <Store size={22} />
                  </div>
                  <div>
                    <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">
                      Become an Agri-Input Supplier
                    </h3>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5 leading-relaxed">
                      Sell seeds, fertilizers, pesticides, or cattle feed directly to local farmers in the KisanSaathi Agri Shop.
                    </p>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Shop / Business Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={supplierShopName}
                    onChange={(e) => setSupplierShopName(e.target.value)}
                    placeholder="e.g. Punjab Kisan Agro Store"
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:border-[#005223]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-semibold rounded-full text-sm transition-colors"
                >
                  Enable Supplier Mode
                </button>
              </form>
            ) : (
            <>
            <div className="grid grid-cols-2 gap-1.5 bg-[#ECEFE7] dark:bg-[#272B26] p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => setAgriInputsSubTab('listings')}
                className={`min-h-[40px] rounded-xl text-xs font-bold transition-all ${
                  agriInputsSubTab === 'listings'
                    ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                    : 'text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                My Listings
              </button>
              <button
                type="button"
                onClick={() => setAgriInputsSubTab('orders')}
                className={`min-h-[40px] rounded-xl text-xs font-bold transition-all ${
                  agriInputsSubTab === 'orders'
                    ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                    : 'text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                Incoming Orders
              </button>
            </div>

            {agriInputsSubTab === 'listings' && (
              <>
            <button
              type="button"
              onClick={() => {
                setEditingInput(null);
                setImageError(null);
                setNewInput({
                  name: '',
                  category: 'Seeds',
                  price: 0,
                  unit: 'kg',
                  quantity: 0,
                  description: '',
                  image: '',
                  status: 'Listed'
                });
                setShowAddModal(true);
              }}
              className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-2xl flex items-center justify-center gap-2 text-sm font-bold transition-all"
            >
              <Plus size={18} />
              <span>Add New Agri Input</span>
            </button>

            {agriInputs.length === 0 ? (
              <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
                <Store size={36} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-2.5" />
                <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No Agri Inputs Listed</h3>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">List seeds, fertilizers or feed to sell to farmers.</p>
              </div>
            ) : (
              agriInputs.map(p => (
                <div key={p.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] overflow-hidden flex">
                  <div className="w-24 relative flex-shrink-0 bg-[#F1F5ED] dark:bg-[#272B26] flex items-center justify-center">
                    {p.image ? (
                      <img src={p.image} alt={p.name} className="w-full h-full object-cover p-2 rounded-2xl" />
                    ) : (
                      <div className="text-[#005223] dark:text-[#8ED799]">
                        {p.category === 'Fertilizers' && <Package size={32} />}
                        {p.category === 'Seeds' && <Leaf size={32} />}
                        {p.category === 'Pesticides' && <Bug size={32} />}
                        {p.category === 'Feed' && <Wheat size={32} />}
                        {!['Fertilizers', 'Seeds', 'Pesticides', 'Feed'].includes(p.category) && <Sprout size={32} />}
                      </div>
                    )}
                    <div className="absolute top-1.5 left-1.5 bg-[#101410]/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                      {p.status}
                    </div>
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] leading-tight truncate">{p.name}</h3>
                      {p.description && (
                        <p className="text-[11px] text-[#404940] dark:text-[#BFC9BD] mt-0.5 line-clamp-1">{p.description}</p>
                      )}
                      <p className="text-xs font-tabular text-[#404940] dark:text-[#BFC9BD] mt-0.5">{p.category} • {p.quantity} {p.unit} left</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
                      <div className="text-base font-bold font-tabular text-[#005223] dark:text-[#8ED799]">
                        ₹{p.price}<span className="text-xs text-[#404940] dark:text-[#BFC9BD] font-normal">/{p.unit}</span>
                      </div>
                      <div className="flex gap-1.5 flex-wrap justify-end">
                        <button type="button" onClick={() => handleToggleAgriInputStock(p)} className={`px-2.5 py-1 text-[10px] font-bold rounded-lg ${p.status === 'Listed' ? 'bg-[#FEB64D]/25 text-[#835400] dark:text-[#FEB64D]' : 'bg-[#236B38]/12 text-[#005223] dark:text-[#8ED799]'}`}>
                          {p.status === 'Listed' ? 'Out' : 'List'}
                        </button>
                        <button type="button" onClick={() => {
                          setEditingInput(p);
                          setImageError(null);
                          setNewInput({
                            name: p.name,
                            category: p.category,
                            price: p.price,
                            unit: p.unit,
                            quantity: p.quantity,
                            description: p.description || '',
                            image: p.image || '',
                            status: p.status
                          });
                          setShowAddModal(true);
                        }} className="px-2.5 py-1 bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] text-[10px] font-bold rounded-lg">
                          Edit
                        </button>
                        <button type="button" onClick={() => handleDeleteAgriInput(p.id)} className="px-2.5 py-1 bg-red-50 dark:bg-red-950/40 text-[#BA1A1A] dark:text-red-400 text-[10px] font-bold rounded-lg">
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
              </>
            )}

            {agriInputsSubTab === 'orders' && (
              <div className="space-y-3.5">
                {incomingOrders.length === 0 ? (
                  <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
                    <ShoppingBag size={36} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-2.5" />
                    <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No Orders Yet</h3>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Farmer orders for your agri inputs will appear here.</p>
                  </div>
                ) : (
                  incomingOrders.map(o => (
                    <div key={o.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl p-4 border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col gap-3">
                      <div className="flex justify-between items-start pb-2 border-b border-[#BFC9BD]/40 dark:border-[#404940]">
                        <div>
                          <div className="text-[10px] font-bold font-tabular text-[#404940] dark:text-[#BFC9BD]">ORDER #{o.id?.slice(0, 8).toUpperCase()}</div>
                          <div className="font-display text-sm text-[#181D18] dark:text-[#E0E4DC] mt-0.5">{o.buyerName || 'Farmer'}</div>
                          <div className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5"><MapPin size={10} className="inline mr-1" />{o.deliveryAddress}</div>
                          {o.buyerPhone && <div className="text-xs text-[#005223] dark:text-[#8ED799] font-bold font-tabular mt-1">📞 {o.buyerPhone}</div>}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-display text-lg font-tabular text-[#005223] dark:text-[#8ED799]">₹{o.totalAmount}</div>
                          <div className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold inline-block mt-1 ${
                            o.status === 'Delivered' ? 'bg-[#236B38]/12 text-[#005223] dark:bg-[#8ED799]/15 dark:text-[#8ED799]' :
                            o.status === 'Dispatched' ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' :
                            o.status === 'Accepted' ? 'bg-[#FEB64D]/25 text-[#835400] dark:bg-[#FEB64D]/15 dark:text-[#FEB64D]' :
                            'bg-[#ECEFE7] text-[#404940] dark:bg-[#272B26] dark:text-[#BFC9BD]'
                          }`}>
                            {o.status || 'Pending'}
                          </div>
                          <div className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold block mt-1 ${
                            o.paymentStatus === 'Done' ? 'bg-[#236B38]/12 text-[#005223] dark:bg-[#8ED799]/15 dark:text-[#8ED799]' : 'bg-[#FEB64D]/25 text-[#835400] dark:bg-[#FEB64D]/15 dark:text-[#FEB64D]'
                          }`}>
                            Pay: {o.paymentStatus || 'Pending'}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {o.items?.map((item: any, idx: number) => (
                          <div key={idx} className="flex justify-between text-xs">
                            <span className="text-[#404940] dark:text-[#BFC9BD]">{item.productName} (x{item.quantity})</span>
                            <span className="font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">₹{item.price * item.quantity}</span>
                          </div>
                        ))}
                      </div>

                      {o.status !== 'Delivered' && (
                        <div className="pt-2 flex gap-2 flex-wrap">
                          {o.status === 'Pending' && (
                            <button type="button" onClick={() => {
                              dbClient.update('orders', o.id, { status: 'Accepted' });
                            }} className="min-h-[40px] bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold px-3 rounded-xl flex-1 transition-colors">Accept</button>
                          )}
                          {o.status === 'Accepted' && (
                            <button type="button" onClick={() => {
                              dbClient.update('orders', o.id, { status: 'Dispatched' });
                            }} className="min-h-[40px] bg-[#1A73E8] text-white text-xs font-bold px-3 rounded-xl flex-1 transition-colors">Dispatch</button>
                          )}
                          {o.status === 'Dispatched' && (
                            <button type="button" onClick={() => {
                              dbClient.update('orders', o.id, { status: 'Delivered', paymentStatus: 'Done' });
                            }} className="min-h-[40px] bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold px-3 rounded-xl flex-1 transition-colors">Mark Delivered</button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
            </>
            )}
          </div>
        )}
      </main>

      {/* Cart FAB (leaves space for FloatingAIFab on the right) */}
      {cart.length > 0 && !showCheckout && activeTab === 'shop' && (
        <div className="fixed bottom-20 left-0 right-0 pl-4 pr-20 z-40 max-w-md mx-auto">
          <motion.button
            type="button"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            onClick={() => setShowCheckout(true)}
            className="w-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] rounded-2xl p-3.5 shadow-xl flex items-center justify-between border border-[#FEB64D]/40"
          >
            <div className="flex items-center gap-2.5">
              <div className="bg-white/20 dark:bg-[#003916]/15 w-8 h-8 rounded-full flex items-center justify-center font-bold font-tabular text-sm">
                {cart.reduce((s, i) => s + i.quantity, 0)}
              </div>
              <span className="font-bold text-sm tracking-tight">View Cart &amp; Checkout</span>
            </div>
            <div className="font-display font-tabular text-base">₹{cartTotal.toLocaleString('en-IN')}</div>
          </motion.button>
        </div>
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <div
          onClick={() => setShowCheckout(false)}
          className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-xs"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Checkout Basket"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            className="bg-[#FFFFFF] dark:bg-[#1C211C] w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 safe-area-bottom overflow-y-auto max-h-[90vh] shadow-2xl relative border-t-4 border-[#005223] dark:border-[#8ED799]"
          >
            <div className="flex justify-between items-center mb-5">
              <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">Checkout Basket</h2>
              <button type="button" onClick={() => setShowCheckout(false)} className="text-[#404940] dark:text-[#BFC9BD] font-bold text-xs bg-[#F1F5ED] dark:bg-[#272B26] px-3 py-1.5 rounded-full">Dismiss</button>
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
                    <button type="button" onClick={() => removeFromCart(item.product.id)} className="w-7 h-7 text-[#404940] dark:text-[#BFC9BD] font-bold text-sm hover:text-[#BA1A1A]">-</button>
                    <span className="font-bold font-tabular text-xs text-[#181D18] dark:text-[#E0E4DC] min-w-[16px] text-center">{item.quantity}</span>
                    <button type="button" onClick={() => addToCart(item.product)} className="w-7 h-7 text-[#005223] dark:text-[#8ED799] font-bold text-sm">+</button>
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
                    onChange={e => setAddress(e.target.value)}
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
                  onChange={e => setPhone(e.target.value)}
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
                    <input type="checkbox" className="sr-only peer" checked={isGroupBuy} onChange={e => setIsGroupBuy(e.target.checked)} />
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
                        onChange={e => setSocietyCode(e.target.value)}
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
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0, y: 80 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 80 }}
              className="bg-[#FFFFFF] dark:bg-[#1C211C] w-full max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border-t sm:border border-[#BFC9BD]/70 dark:border-[#404940]"
            >
              <div className="flex justify-between items-center px-5 py-4 border-b border-[#BFC9BD]/50 dark:border-[#404940]">
                <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">{editingInput ? 'Edit Agri Input' : 'New Agri Input'}</h3>
                <button type="button" onClick={() => setShowAddModal(false)} className="w-9 h-9 bg-[#F1F5ED] dark:bg-[#272B26] rounded-full text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={(e) => { e.preventDefault(); handleSaveAgriInput(); }} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto safe-area-bottom">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Product Name</label>
                  <input
                    type="text"
                    value={newInput.name}
                    onChange={(e) => setNewInput({...newInput, name: e.target.value})}
                    placeholder="e.g. Organic Urea (50kg)"
                    className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-4 text-sm outline-none focus:border-[#005223]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Category</label>
                    <select
                      value={newInput.category}
                      onChange={(e) => setNewInput({...newInput, category: e.target.value})}
                      className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-3 text-sm outline-none"
                    >
                      <option>Seeds</option>
                      <option>Fertilizers</option>
                      <option>Pesticides</option>
                      <option>Feed</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Unit</label>
                    <select
                      value={newInput.unit}
                      onChange={(e) => setNewInput({...newInput, unit: e.target.value})}
                      className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-3 text-sm outline-none"
                    >
                      <option>kg</option>
                      <option>gram</option>
                      <option>liter</option>
                      <option>ml</option>
                      <option>bag</option>
                      <option>packet</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Price (₹)</label>
                    <input
                      type="number"
                      value={newInput.price || ''}
                      onChange={(e) => setNewInput({...newInput, price: Number(e.target.value)})}
                      placeholder="500"
                      className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-4 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Quantity</label>
                    <input
                      type="number"
                      value={newInput.quantity || ''}
                      onChange={(e) => setNewInput({...newInput, quantity: Number(e.target.value)})}
                      placeholder="10"
                      className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-4 text-sm outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Product Image</label>
                  {isValidImageSrc(newInput.image) && (
                    <div className="relative mb-2 rounded-xl overflow-hidden border border-[#BFC9BD] dark:border-[#404940] h-36 bg-[#F1F5ED] dark:bg-[#101410]">
                      <img src={newInput.image} alt="Product preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        aria-label="Remove product image"
                        onClick={() => setNewInput({ ...newInput, image: '' })}
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <label className="flex-1 min-h-[44px] rounded-xl border border-dashed border-[#005223]/50 dark:border-[#8ED799]/50 bg-[#DCEEDC]/40 dark:bg-[#16341E]/50 text-[#005223] dark:text-[#8ED799] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus size={15} />
                      <span>{imageUploading ? 'Processing...' : 'Upload Photo'}</span>
                      <input type="file" accept="image/*" onChange={handleInputImageUpload} className="sr-only" disabled={imageUploading} />
                    </label>
                  </div>
                  <input
                    type="url"
                    value={newInput.image?.startsWith('data:') ? '' : (newInput.image || '')}
                    onChange={(e) => setNewInput({ ...newInput, image: e.target.value })}
                    placeholder="Or paste image URL (https://...)"
                    className="mt-2 w-full min-h-[42px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-3.5 text-xs outline-none focus:border-[#005223]"
                  />
                  {imageError && <p className="text-[11px] text-[#BA1A1A] dark:text-red-400 mt-1">{imageError}</p>}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Description</label>
                  <textarea
                    rows={2}
                    maxLength={280}
                    value={newInput.description || ''}
                    onChange={(e) => setNewInput({ ...newInput, description: e.target.value })}
                    placeholder="e.g. Certified high-yield Rabi seed, suitable for irrigated fields."
                    className="w-full bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[#005223] resize-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={imageUploading || !newInput.name || newInput.price === undefined || newInput.price === 0 || newInput.quantity === undefined || newInput.quantity === 0}
                    className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-bold rounded-xl shadow-sm transition-all disabled:opacity-50"
                  >
                    {editingInput ? 'Update Agri Input' : 'List Agri Input'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
