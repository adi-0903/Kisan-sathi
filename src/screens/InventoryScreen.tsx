import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Package, AlertCircle, Plus, Edit2, Trash2 } from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { useNavigate } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import { createSecureId } from '../lib/id';
import { motion } from 'motion/react';

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Seed' | 'Fertilizer' | 'Pesticide' | 'Harvest';
  quantity: number;
  unit: string;
  lowStockThreshold: number;
}

export function InventoryScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [items, setItems] = useSyncState<InventoryItem[]>('ks_inventory', []);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const defaultForm: Partial<InventoryItem> = { name: '', category: 'Fertilizer', quantity: 0, unit: 'kg', lowStockThreshold: 10 };
  const [formData, setFormData] = useState<Partial<InventoryItem>>(defaultForm);

  const categories: InventoryItem['category'][] = ['Seed', 'Fertilizer', 'Pesticide', 'Harvest'];
  const units = ['kg', 'liters', 'bags', 'quintals', 'tons'];

  const resetForm = () => {
    setIsAdding(false);
    setEditingId(null);
    setFormData(defaultForm);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = (formData.name || '').trim();
    const quantity = Number(formData.quantity);
    const lowStockThreshold = Number(formData.lowStockThreshold);
    if (!name || !Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(lowStockThreshold) || lowStockThreshold < 0) {
      return;
    }
    const cleanItem: Omit<InventoryItem, 'id'> = {
      name,
      category: formData.category || 'Fertilizer',
      quantity,
      unit: formData.unit || 'kg',
      lowStockThreshold,
    };
    if (editingId) {
      setItems(items.map(item => item.id === editingId ? { ...item, ...cleanItem } : item));
    } else {
      setItems([...items, { ...cleanItem, id: createSecureId('inv') }]);
    }
    resetForm();
  };

  const editItem = (item: InventoryItem) => {
    setFormData(item);
    setEditingId(item.id);
    setIsAdding(true);
  };

  const deleteItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  // Alert generation
  const lowStockItems = items.filter(item => item.quantity <= item.lowStockThreshold);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <ScreenHeader
        title={t('inventory')}
        subtitle={`${items.length} items • ${lowStockItems.length} low stock`}
        onBack={() => { navigate(-1); }}
        rightSlot={
          <button
            type="button"
            aria-label="Add inventory item"
            onClick={() => { setFormData(defaultForm); setEditingId(null); setIsAdding(true); }}
            className="min-h-[40px] px-3.5 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] inline-flex items-center gap-1 text-xs font-bold active:scale-95 transition-transform"
          >
            <Plus size={16} />
            <span>Add</span>
          </button>
        }
      />

      <div className="p-4 space-y-5">
        {lowStockItems.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-[#FEB64D]/20 dark:bg-[#FEB64D]/10 border border-[#C4841D]/35 rounded-2xl p-4">
            <div className="flex items-center gap-2 text-[#835400] dark:text-[#FEB64D] font-bold text-xs uppercase tracking-wider mb-1.5">
              <AlertCircle size={16} />
              <span>Low Stock Alerts ({lowStockItems.length})</span>
            </div>
            <ul className="space-y-1 text-xs text-[#835400] dark:text-[#FEB64D]/90">
              {lowStockItems.map(item => (
                <li key={item.id}>• {item.name} (<span className="font-tabular font-semibold">{item.quantity} {item.unit}</span> left, threshold {item.lowStockThreshold})</li>
              ))}
            </ul>
          </motion.div>
        )}

        {isAdding && (
          <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} onSubmit={handleSubmit} className="overflow-hidden bg-[#FFFFFF] dark:bg-[#1C211C] p-5 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] space-y-4">
            <h2 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">{editingId ? 'Edit Item' : 'Add New Item'}</h2>

            <div>
              <label htmlFor="inv-name" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Item Name</label>
              <input id="inv-name" required value={formData.name || ''} onChange={e => { setFormData({...formData, name: e.target.value}); }} className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-sm" placeholder="e.g. Urea 46%, Wheat Seeds" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-cat" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Category</label>
                <select id="inv-cat" value={formData.category} onChange={e => { setFormData({...formData, category: e.target.value as InventoryItem['category']}); }} className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm">
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="inv-unit" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Unit</label>
                <select id="inv-unit" value={formData.unit} onChange={e => { setFormData({...formData, unit: e.target.value}); }} className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm">
                  {units.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-qty" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Quantity</label>
                <input id="inv-qty" required type="number" min="0" step="0.1" value={formData.quantity ?? ''} onChange={e => { setFormData({...formData, quantity: e.target.value === '' ? undefined : parseFloat(e.target.value)}); }} className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm" />
              </div>
              <div>
                <label htmlFor="inv-thresh" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Alert Below</label>
                <input id="inv-thresh" required type="number" min="0" step="0.1" value={formData.lowStockThreshold ?? ''} onChange={e => { setFormData({...formData, lowStockThreshold: e.target.value === '' ? undefined : parseFloat(e.target.value)}); }} className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm" />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={resetForm} className="flex-1 min-h-[46px] bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] font-semibold text-sm rounded-xl">Cancel</button>
              <button type="submit" className="flex-1 min-h-[46px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-semibold text-sm rounded-xl">Save</button>
            </div>
          </motion.form>
        )}

        <div className="space-y-2.5">
          {items.length === 0 && !isAdding ? (
            <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center">
                <Package size={24} aria-hidden="true" />
              </div>
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">Inventory is empty</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Track seeds, fertilizers, pesticides, and harvest stock.</p>
              <button type="button" onClick={() => { setIsAdding(true); }} className="mt-4 min-h-[42px] px-5 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold">
                Add items to stock
              </button>
            </div>
          ) : (
            items.map(item => {
              const isLow = item.quantity <= item.lowStockThreshold;
              return (
                <motion.div key={item.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-[#FFFFFF] dark:bg-[#1C211C] p-4 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] flex justify-between items-center gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      isLow
                        ? 'bg-[#FEB64D]/25 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D]'
                        : 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
                    }`}>
                      <Package size={20} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-sm text-[#181D18] dark:text-[#E0E4DC] truncate">{item.name}</h4>
                      <span className="inline-block mt-1 bg-[#F1F5ED] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD] px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider">
                        {item.category}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className={`font-display text-xl font-tabular leading-tight ${isLow ? 'text-[#835400] dark:text-[#FEB64D]' : 'text-[#181D18] dark:text-[#E0E4DC]'}`}>
                        {item.quantity}
                      </div>
                      <div className="text-[10px] text-[#404940] dark:text-[#BFC9BD] uppercase font-bold">{item.unit}</div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button type="button" aria-label={`Edit ${item.name}`} onClick={() => { editItem(item); }} className="w-8 h-8 flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#005223] bg-[#F1F5ED] dark:bg-[#272B26] rounded-lg"><Edit2 size={14}/></button>
                      <button type="button" aria-label={`Delete ${item.name}`} onClick={() => { deleteItem(item.id); }} className="w-8 h-8 flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] bg-[#F1F5ED] dark:bg-[#272B26] rounded-lg"><Trash2 size={14}/></button>
                    </div>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
