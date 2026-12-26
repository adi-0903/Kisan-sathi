import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeader } from '../components/ScreenHeader';
import { Store, Plus, Package, TrendingUp, X, CheckCircle, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/AuthContext';
import { dbClient } from '../lib/dbClient';
import { useSyncState } from '../lib/store';
import type { ProductRecord, OrderRecord, OrderItem, FinanceEntry } from '../lib/models';

export function D2CScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'listings' | 'orders'>('listings');
  
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [finances, setFinances] = useSyncState<FinanceEntry[]>('ks_finances', []);

  const [showAddModal, setShowAddModal] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [newProduct, setNewProduct] = useState<Partial<ProductRecord>>({
    name: '',
    category: 'Vegetables',
    price: 0,
    unit: 'kg',
    quantity: 0,
    status: 'Listed'
  });

  // Fetch produce products (exclude agri-inputs)
  useEffect(() => {
    if (user) {
      const unsub = dbClient.subscribe('products', [{ field: 'supplierId', op: '==', value: user.uid }], (items) => {
        setProducts((Array.isArray(items) ? items : []).filter((p: ProductRecord) => !p.isAgriInput));
      });
      return () => { unsub(); };
    }
  }, [user]);

  // Always subscribe orders so the badge count is accurate
  useEffect(() => {
    if (user) {
      const unsub = dbClient.subscribe('orders', [{ field: 'supplierId', op: '==', value: user.uid }], (items) => {
        setOrders((Array.isArray(items) ? items : []).filter((o: OrderRecord) => !o.isAgriInput));
      });
      return () => { unsub(); };
    }
  }, [user]);


  const handleSaveProduct = async () => {
    if (!newProduct.name || !newProduct.price || newProduct.quantity === undefined || !user) return;
    
    try {
      if (editingProduct) {
        await dbClient.update('products', editingProduct.id, {
          name: newProduct.name,
          category: newProduct.category || 'Vegetables',
          price: Number(newProduct.price),
          unit: newProduct.unit || 'kg',
          quantity: Number(newProduct.quantity),
        });
      } else {
        await dbClient.add('products', {
          supplierId: user.uid,
          name: newProduct.name,
          category: newProduct.category || 'Vegetables',
          price: Number(newProduct.price),
          unit: newProduct.unit || 'kg',
          quantity: Number(newProduct.quantity),
          image: newProduct.image || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=200&q=80',
          status: 'Listed',
          createdAt: new Date().toISOString()
        });
      }

      setShowAddModal(false);
      setEditingProduct(null);
      setNewProduct({
        name: '',
        category: 'Vegetables',
        price: 0,
        unit: 'kg',
        quantity: 0,
        status: 'Listed'
      });
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : 'Could not save this product. Please try again.', isError: true });
    }
  };

  const handleEditClick = (p: ProductRecord) => {
    setEditingProduct(p);
    setNewProduct({
      name: p.name,
      category: p.category,
      price: p.price,
      unit: p.unit,
      quantity: p.quantity,
      status: p.status
    });
    setShowAddModal(true);
  };

  const handleDeleteProduct = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this product?')) {
      try {
        await dbClient.delete('products', id);
      } catch (e) {
        setNotice({ text: e instanceof Error ? e.message : 'Could not delete this product. Please try again.', isError: true });
      }
    }
  };

  const handleToggleStock = async (p: ProductRecord) => {
    try {
      await dbClient.update('products', p.id, {
        status: p.status === 'Listed' ? 'Out of Stock' : 'Listed'
      });
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : 'Could not update product status. Please try again.', isError: true });
    }
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    try {
      await dbClient.update('orders', orderId, { 
        status,
        updatedAt: new Date().toISOString()
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleMarkPaymentDone = async (order: OrderRecord) => {
    try {
      await dbClient.update('orders', order.id, { 
        paymentStatus: 'Done',
        updatedAt: new Date().toISOString()
      });
      
      const newEntry: FinanceEntry = {
        id: Date.now(),
        type: 'income',
        amount: order.totalAmount ?? 0,
        category: `D2C Sale: #${order.id.slice(0, 8)}`,
        date: new Date().toISOString().split('T')[0]
      };
      setFinances([newEntry, ...finances].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      setNotice({ text: 'Payment marked as done and recorded in Finance.' });
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : 'Could not update payment status. Please try again.', isError: true });
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <div className="sticky top-0 z-30 bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('d2c_title')}
          subtitle="Sell directly to consumers"
          onBack={() => { navigate(-1); }}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
          rightSlot={
            <div className="w-10 h-10 rounded-full bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center">
              <TrendingUp size={18} aria-hidden="true" />
            </div>
          }
        />

        <div className="px-4 pb-3">
          <div role="tablist" aria-label="D2C storefront tabs" className="grid grid-cols-2 gap-1.5 bg-[#ECEFE7] dark:bg-[#272B26] p-1 rounded-2xl">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'listings'}
              onClick={() => { setActiveTab('listings'); }}
              className={`min-h-[40px] rounded-xl text-xs font-bold transition-all ${
                activeTab === 'listings'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                  : 'text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              My Listings ({products.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => { setActiveTab('orders'); }}
              className={`min-h-[40px] rounded-xl text-xs font-bold transition-all ${
                activeTab === 'orders'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                  : 'text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              Active Orders ({orders.filter(o => o.status !== 'Delivered').length})
            </button>
          </div>
        </div>
      </div>

      <main className="p-4 space-y-4">
        {notice && (
          <div
            role={notice.isError ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-semibold border ${
              notice.isError
                ? 'bg-red-50 dark:bg-red-950/40 text-[#BA1A1A] dark:text-red-300 border-red-200 dark:border-red-900/50'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-[#005223] dark:text-[#8ED799] border-emerald-200 dark:border-emerald-900/50'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => { setNotice(null); }}
              className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        {activeTab === 'listings' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3.5">
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setNewProduct({
                  name: '',
                  category: 'Vegetables',
                  price: 0,
                  unit: 'kg',
                  quantity: 0,
                  status: 'Listed'
                });
                setShowAddModal(true);
              }}
              className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-2xl flex items-center justify-center gap-2 text-sm font-bold shadow-xs active:scale-[0.99] transition-all"
            >
              <Plus size={18} />
              <span>Create New Listing</span>
            </button>

            {products.length === 0 ? (
              <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
                <Store size={36} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-2.5" />
                <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No products listed</h3>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Add your first crop or dairy product to sell directly.</p>
              </div>
            ) : (
              products.map(p => (
                <div key={p.id} className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex">
                  <div className="w-28 h-28 relative flex-shrink-0">
                    <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                    <div className="absolute top-1 left-1 bg-black/60 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      {p.status}
                    </div>
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-bold text-gray-800 dark:text-gray-100 leading-tight">{p.name}</h3>
                      <p className="text-xs text-gray-500 mt-1">{p.category} &bull; {p.quantity} {p.unit} remaining</p>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        ₹{p.price}<span className="text-sm text-gray-500 font-normal">/{p.unit}</span>
                      </div>
                      <div className="flex gap-2 flex-wrap justify-end">
                        <button onClick={() => { void handleToggleStock(p); }} className={`px-3 py-1 text-xs font-bold rounded-lg ${p.status === 'Listed' ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 hover:bg-orange-200 dark:hover:bg-orange-900/50' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-200 dark:hover:bg-emerald-900/50'}`}>
                          {p.status === 'Listed' ? 'No stock' : 'Restock'}
                        </button>
                        <button onClick={() => { handleEditClick(p); }} className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-bold rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600">
                          Edit
                        </button>
                        <button onClick={() => { void handleDeleteProduct(p.id); }} className="px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-xs font-bold rounded-lg hover:bg-red-200 dark:hover:bg-red-900/50">
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </motion.div>
        )}

        {activeTab === 'orders' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            {orders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-gray-500">
                <Package size={48} className="text-gray-300 dark:text-gray-600 mb-4" />
                <p className="font-medium text-lg text-gray-700 dark:text-gray-300 mb-1">No pending orders</p>
                <p className="text-sm">When urban buyers purchase your produce, it will appear here.</p>
              </div>
            ) : (
              orders.map(o => (
                <div key={o.id} className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-xs border border-gray-100 dark:border-gray-700">
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{o.buyerName || 'Customer'}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{o.deliveryAddress || 'Address N/A'} • {o.buyerPhone || 'N/A'}</div>
                    </div>
                    <div className={`text-xs px-2 py-1 rounded-lg font-bold flex items-center gap-1 shrink-0
                      ${o.status === 'Pending' ? 'bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300' :
                        o.status === 'Accepted' ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300' :
                        o.status === 'Dispatched' ? 'bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-300' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300'}`}
                    >
                      {o.status === 'Delivered' ? <CheckCircle size={12} /> : <Clock size={12} />}
                      {o.status || 'Pending'}
                    </div>
                  </div>
                  <div className="space-y-2 mb-3 bg-gray-50 dark:bg-gray-700/50 p-3 rounded-xl border border-gray-100 dark:border-gray-600">
                    {(o.items || []).map((item: OrderItem, i: number) => (
                      <div key={`${item.productId || item.productName || 'item'}_${i}`} className="flex justify-between gap-2 text-sm">
                        <span className="text-gray-800 dark:text-gray-200 truncate"><span className="font-bold">{item.quantity}x</span> {item.productName}</span>
                        <span className="font-medium text-gray-600 dark:text-gray-300 shrink-0">₹{item.totalAmount}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <div className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Total</div>
                    <div className="font-black text-emerald-600 dark:text-emerald-400">₹{Number(o.totalAmount || 0).toLocaleString('en-IN')}</div>
                  </div>
                  
                  {/* Status Actions */}
                  <div className="flex gap-2 pt-3 border-t border-gray-100 dark:border-gray-700">
                    {o.status === 'Pending' && (
                      <button type="button" onClick={() => { void updateOrderStatus(o.id, 'Accepted'); }} className="flex-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold py-2.5 rounded-lg text-sm transition-colors hover:bg-emerald-100 dark:hover:bg-emerald-900/50">
                        Accept Order
                      </button>
                    )}
                    {o.status === 'Accepted' && (
                      <button type="button" onClick={() => { void updateOrderStatus(o.id, 'Dispatched'); }} className="flex-1 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold py-2.5 rounded-lg text-sm transition-colors hover:bg-blue-100 dark:hover:bg-blue-900/50">
                        Mark Dispatched
                      </button>
                    )}
                    {o.status === 'Dispatched' && (
                      <button type="button" onClick={() => { void updateOrderStatus(o.id, 'Delivered'); }} className="flex-1 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-bold py-2.5 rounded-lg text-sm transition-colors hover:bg-purple-100 dark:hover:bg-purple-900/50">
                        Mark Delivered
                      </button>
                    )}
                    {o.status === 'Delivered' && (!o.paymentStatus || o.paymentStatus !== 'Done') && (
                      <button type="button" onClick={() => { void handleMarkPaymentDone(o); }} className="flex-1 bg-green-50 dark:bg-green-950/50 text-green-700 dark:text-green-300 font-bold py-2.5 rounded-lg text-sm transition-colors hover:bg-green-100 dark:hover:bg-green-900/50">
                        Mark Payment Done
                      </button>
                    )}
                    {o.paymentStatus === 'Done' && (
                      <div className="flex-1 text-center bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-300 font-bold py-2.5 rounded-lg text-sm border border-gray-100 dark:border-gray-600">
                        Payment Done
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </motion.div>
        )}
      </main>

      <AnimatePresence>
        {showAddModal && (
          <div onClick={() => { setShowAddModal(false); }} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="d2c-modal-title"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              className="bg-white dark:bg-gray-800 w-full max-w-md rounded-3xl overflow-hidden shadow-xl"
            >
              <div className="flex justify-between items-center p-4 border-b border-gray-100 dark:border-gray-700">
                <h3 id="d2c-modal-title" className="font-bold text-lg text-gray-900 dark:text-white">{editingProduct ? 'Edit Listing' : 'New Listing'}</h3>
                <button type="button" aria-label="Close modal" onClick={() => { setShowAddModal(false); }} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white">
                  <X size={20} />
                </button>
              </div>
              
              <form onSubmit={(e) => { e.preventDefault(); void handleSaveProduct(); }} className="p-5 space-y-4 max-h-[60vh] overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Product Name</label>
                  <input 
                    type="text" 
                    value={newProduct.name}
                    onChange={(e) => { setNewProduct({...newProduct, name: e.target.value}); }}
                    placeholder="e.g. Organic Tomatoes"
                    className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Category</label>
                    <select 
                      value={newProduct.category}
                      onChange={(e) => { setNewProduct({...newProduct, category: e.target.value}); }}
                      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    >
                      <option>Vegetables</option>
                      <option>Fruits</option>
                      <option>Grains</option>
                      <option>Dairy</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Unit</label>
                    <select 
                      value={newProduct.unit}
                      onChange={(e) => { setNewProduct({...newProduct, unit: e.target.value}); }}
                      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    >
                      <option>kg</option>
                      <option>gram</option>
                      <option>liters</option>
                      <option>piece</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Price (₹)</label>
                    <input 
                      type="number" 
                      value={newProduct.price || ''}
                      onChange={(e) => { setNewProduct({...newProduct, price: Number(e.target.value)}); }}
                      placeholder="e.g. 40"
                      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Available Quantity</label>
                    <input 
                      type="number" 
                      value={newProduct.quantity || ''}
                      onChange={(e) => { setNewProduct({...newProduct, quantity: Number(e.target.value)}); }}
                      placeholder="e.g. 50"
                      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                </div>

              
              <div className="pt-4 mt-2 border-t border-gray-100 dark:border-gray-700">
                <button 
                  type="submit"
                  disabled={!newProduct.name || newProduct.price === undefined || newProduct.price === 0 || newProduct.quantity === undefined || newProduct.quantity === 0}
                  className="w-full bg-gradient-to-r from-emerald-600 to-green-500 text-white font-bold py-3.5 rounded-xl shadow-lg hover:shadow-xl transition-all disabled:opacity-50"
                >
                  {editingProduct ? 'Update Product' : 'List Product'}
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

