import React, { useState, useEffect } from 'react';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  Plus, X, Trash2, Sprout, Pencil,
  Droplets, FlaskConical, Shield, Eye, Clipboard,
  Calendar, CheckCircle
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import { getLocalISODate, parseLocalISODate } from '../lib/date';
import { motion, AnimatePresence } from 'motion/react';

const CATEGORIES = [
  { id: 'fertilizer', label: 'Fertilizer (खाद)', icon: '🧪', defaultTitle: 'Fertilizer Applied', placeholder: 'e.g. Applied 2 bags of Urea (100 kg total).' },
  { id: 'irrigation', label: 'Irrigation (सिंचाई)', icon: '💧', defaultTitle: 'Irrigation', placeholder: 'e.g. Watered the entire field for 4 hours.' },
  { id: 'pesticide', label: 'Pesticide Spray (कीटनाशक)', icon: '🛡️', defaultTitle: 'Pesticide Sprayed', placeholder: 'e.g. Sprayed Neem Oil solution for aphid prevention.' },
  { id: 'weeding', label: 'Weeding (निराई-गुड़ाई)', icon: '🌱', defaultTitle: 'Weeding Done', placeholder: 'e.g. Completed manual weeding on rows 1 to 12.' },
  { id: 'inspection', label: 'Inspection (निरीक्षण)', icon: '🔍', defaultTitle: 'Crop Inspected', placeholder: 'e.g. Crop leaves checked; growth is healthy and normal.' },
  { id: 'other', label: 'Other Work (अन्य कार्य)', icon: '📝', defaultTitle: 'Milestone logged', placeholder: 'e.g. Cleaned drainage channels, set up mulch, etc.' }
];

// Utility to parse localized date or raw date back to HTML input YYYY-MM-DD (local timezone)
const toInputDate = (dateStr: string) => {
  const d = parseLocalISODate(dateStr);
  if (!Number.isNaN(d.getTime())) {
    return getLocalISODate(d);
  }
  return getLocalISODate();
};

import type { CropRecord, ActivityRecord } from '../lib/models';

const getActivityCategory = (activity: ActivityRecord) => {
  if (activity.category) return activity.category;
  
  const title = (activity.title || '').toLowerCase();
  if (title.includes('fertilizer') || title.includes('urea') || title.includes('dap') || title.includes('khad') || title.includes('feed') || title.includes('potash') || title.includes('nutrient')) {
    return 'fertilizer';
  }
  if (title.includes('water') || title.includes('irrigation') || title.includes('droplet') || title.includes('sinchai') || title.includes('sprinkler')) {
    return 'irrigation';
  }
  if (title.includes('spray') || title.includes('pest') || title.includes('insecticide') || title.includes('fungicide') || title.includes('chemical') || title.includes('neem')) {
    return 'pesticide';
  }
  if (title.includes('weed') || title.includes('till') || title.includes('plow') || title.includes('hoe') || title.includes('nirai') || title.includes('gudai')) {
    return 'weeding';
  }
  if (title.includes('inspect') || title.includes('check') || title.includes('health') || title.includes('look') || title.includes('visit')) {
    return 'inspection';
  }
  if (title.includes('harvest') || title.includes('yield')) {
    return 'harvest';
  }
  return 'other';
};

const getCategoryIcon = (category: string) => {
  switch (category) {
    case 'irrigation': return <Droplets size={16} className="text-blue-500" />;
    case 'fertilizer': return <FlaskConical size={16} className="text-emerald-500" />;
    case 'pesticide': return <Shield size={16} className="text-amber-500" />;
    case 'weeding': return <Sprout size={16} className="text-green-500" />;
    case 'inspection': return <Eye size={16} className="text-indigo-500" />;
    case 'harvest': return <CheckCircle size={16} className="text-purple-500" />;
    default: return <Clipboard size={16} className="text-gray-500" />;
  }
};

const getCategoryBg = (category: string) => {
  switch (category) {
    case 'irrigation': return 'bg-blue-50 dark:bg-blue-900/10 border-blue-100 dark:border-blue-800/20';
    case 'fertilizer': return 'bg-emerald-50 dark:bg-emerald-900/10 border-emerald-100 dark:border-emerald-800/20';
    case 'pesticide': return 'bg-amber-50 dark:bg-amber-900/10 border-amber-100 dark:border-amber-800/20';
    case 'weeding': return 'bg-green-50 dark:bg-green-900/10 border-green-100 dark:border-green-800/20';
    case 'inspection': return 'bg-indigo-50 dark:bg-indigo-900/10 border-indigo-100 dark:border-indigo-800/20';
    case 'harvest': return 'bg-purple-50 dark:bg-purple-900/10 border-purple-100 dark:border-purple-800/20';
    default: return 'bg-gray-50 dark:bg-gray-800 border-gray-100 dark:border-gray-700';
  }
};

export function CropLogScreen() {
  const navigate = useNavigate();
  const { id } = useParams();
  
  const [crops, setCrops] = useSyncState<CropRecord[]>('ks_crops', []);
  const crop = crops.find(c => c.id === Number(id));

  const [activities, setActivities] = useSyncState<ActivityRecord[]>('ks_activities', []);
  
  // Crop edit state
  const [showEditCrop, setShowEditCrop] = useState(false);
  const [editName, setEditName] = useState('');
  const [editVariety, setEditVariety] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editSown, setEditSown] = useState('');

  // Activity log/edit state
  const [showAdd, setShowAdd] = useState(false);
  const [editingActivity, setEditingActivity] = useState<ActivityRecord | null>(null);
  const [showHarvest, setShowHarvest] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('other');
  const [yieldAmount, setYieldAmount] = useState(crop?.yield || '');

  useEffect(() => {
    if (crop?.yield !== undefined) {
      setYieldAmount(crop.yield || '');
    }
  }, [crop?.yield]);

  const cropActivities = activities
    .filter(a => Number(a.cropId) === Number(id))
    .sort((a, b) => {
      const ta = parseLocalISODate(a.rawDate || a.date).getTime();
      const tb = parseLocalISODate(b.rawDate || b.date).getTime();
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });

  if (!crop) {
    return (
      <div className="p-4 flex flex-col items-center justify-center min-h-screen">
        <p className="text-gray-500 mb-4">Crop not found</p>
        <button onClick={() => { navigate(-1); }} className="bg-primary text-white px-4 py-2 rounded-lg">Go Back</button>
      </div>
    );
  }

  const handleDeleteCrop = () => {
    if (window.confirm('Are you sure you want to delete this crop? All activities associated with it will also be deleted.')) {
      setCrops(crops.filter(c => Number(c.id) !== Number(id)));
      setActivities(activities.filter(a => Number(a.cropId) !== Number(id)));
      navigate(-1);
    }
  };

  const handleOpenEditCrop = () => {
    setEditName(crop.name || '');
    setEditVariety(crop.variety || 'Standard');
    setEditArea(crop.area ? String(crop.area).replace(/[^\d.]/g, '') : '');
    setEditSown(toInputDate(crop.sown || ''));
    setShowEditCrop(true);
  };

  const handleSaveCropDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editSown.trim()) return;

    let displaySown = editSown;
    try {
      const d = new Date(editSown);
      if (!isNaN(d.getTime())) {
        displaySown = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
    } catch(e) {}

    const updatedCrops = crops.map(c => 
      c.id === crop.id 
        ? { 
            ...c, 
            name: editName, 
            variety: editVariety || 'Standard', 
            sown: displaySown, 
            area: editArea ? `${editArea} Acres` : '1 Acre' 
          } 
        : c
    );
    setCrops(updatedCrops);
    setShowEditCrop(false);
  };

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date.trim()) return;

    let displayDate = date;
    try {
      const d = new Date(date);
      if (!isNaN(d.getTime())) {
        displayDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
    } catch(e) {}

    if (editingActivity) {
      // Edit existing
      const updated = activities.map(a => 
        a.id === editingActivity.id 
          ? { 
              ...a, 
              title: title.trim(), 
              date: displayDate, 
              rawDate: date, 
              description: description.trim(), 
              category: selectedCategory 
            } 
          : a
      );
      setActivities(updated);
    } else {
      // Add new
      const newActivity = {
        id: Date.now(),
        cropId: crop.id,
        title: title.trim(),
        date: displayDate,
        rawDate: date,
        description: description.trim(),
        category: selectedCategory
      };
      setActivities([newActivity, ...activities]);
    }

    setShowAdd(false);
    setEditingActivity(null);
    setTitle('');
    setDate('');
    setDescription('');
    setSelectedCategory('other');
  };

  const handleEditActivityClick = (activity: ActivityRecord) => {
    setEditingActivity(activity);
    setTitle(activity.title || '');
    setDate(activity.rawDate || toInputDate(activity.date));
    setDescription(activity.description || '');
    setSelectedCategory(activity.category || getActivityCategory(activity));
    setShowAdd(true);
  };

  const handleDeleteActivity = (activityId: string | number) => {
    if (window.confirm('Are you sure you want to delete this activity?')) {
      setActivities(activities.filter(a => a.id !== activityId));
    }
  };

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    const catObj = CATEGORIES.find(c => c.id === catId);
    if (catObj) {
      setTitle(catObj.defaultTitle);
    }
  };

  const handleHarvest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!yieldAmount) return;

    // Update crop
    const updatedCrops = crops.map(c => 
      c.id === crop.id ? { ...c, yield: yieldAmount } : c
    );
    setCrops(updatedCrops);

    // Add activity
    const newActivity = {
      id: Date.now(),
      cropId: crop.id,
      title: 'Harvested',
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      rawDate: toInputDate(new Date().toISOString()),
      description: `Yield recorded: ${yieldAmount} t/ha`,
      category: 'harvest'
    };
    setActivities([newActivity, ...activities]);

    setShowHarvest(false);
  };

  const getPlaceholder = () => {
    const cat = CATEGORIES.find(c => c.id === selectedCategory);
    return cat ? cat.placeholder : 'e.g. Details about the action...';
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <ScreenHeader
        title="Crop Diary"
        subtitle={`${crop.name}${crop.variety && crop.variety !== 'Standard' ? ` • ${crop.variety}` : ''}`}
        onBack={() => { navigate(-1); }}
        rightSlot={
          <button
            type="button"
            onClick={() => {
              setEditingActivity(null);
              setTitle('');
              setDate(toInputDate(new Date().toISOString()));
              setDescription('');
              setSelectedCategory('other');
              setShowAdd(true);
            }}
            className="min-h-[40px] px-3.5 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-full shadow-xs inline-flex items-center gap-1 text-xs font-bold active:scale-95 transition-all"
            title="Add Timeline Entry"
          >
            <Plus size={16} />
            <span>Log</span>
          </button>
        }
      />

      <div className="p-4 space-y-5">
      {/* Crop Info Card */}
      <div className="bg-[#FFFFFF] dark:bg-[#1C211C] p-5 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940]">
        <span className="text-[10px] font-bold text-[#005223] dark:text-[#8ED799] uppercase tracking-wider">Active Plot</span>
        <div className="flex justify-between items-start gap-2 mt-0.5 mb-4">
          <div className="font-display text-2xl text-[#181D18] dark:text-[#E0E4DC] leading-tight">
            {crop.name} {crop.variety !== 'Standard' && <span className="text-base text-[#404940] dark:text-[#BFC9BD] font-sans font-semibold">{crop.variety}</span>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Edit crop details"
              onClick={handleOpenEditCrop}
              className="w-10 h-10 text-[#005223] dark:text-[#8ED799] bg-[#236B38]/10 dark:bg-[#8ED799]/15 rounded-full flex items-center justify-center hover:bg-[#236B38]/20 transition"
              title="Edit Crop Details"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              aria-label="Delete crop"
              onClick={handleDeleteCrop}
              className="w-10 h-10 text-[#BA1A1A] dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-full flex items-center justify-center hover:bg-red-100 transition"
              title="Delete Crop"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3.5">
          <div className="bg-[#F1F5ED] dark:bg-[#272B26] p-3 rounded-xl">
            <div className="text-[10px] text-[#404940] dark:text-[#BFC9BD] font-bold uppercase tracking-wider mb-0.5">Area</div>
            <div className="text-sm font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">{crop.area}</div>
          </div>
          <div className="bg-[#F1F5ED] dark:bg-[#272B26] p-3 rounded-xl">
            <div className="text-[10px] text-[#404940] dark:text-[#BFC9BD] font-bold uppercase tracking-wider mb-0.5">Sown Date</div>
            <div className="text-sm font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">{crop.sown}</div>
          </div>
        </div>

        <div className="flex justify-between items-center gap-3 bg-[#236B38]/10 dark:bg-[#8ED799]/10 p-3.5 rounded-xl border border-[#005223]/20 dark:border-[#8ED799]/25">
          <div>
            <div className="text-[10px] text-[#005223] dark:text-[#8ED799] font-bold uppercase tracking-wider mb-0.5">Recorded Yield</div>
            <div className="text-sm font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">{crop.yield ? `${crop.yield} t/ha` : 'Not recorded'}</div>
          </div>
          <button
            type="button"
            onClick={() => { setShowHarvest(true); }}
            className="min-h-[40px] flex items-center gap-1.5 text-xs font-bold text-white dark:text-[#003916] bg-[#005223] dark:bg-[#8ED799] px-3.5 rounded-xl active:scale-95 transition-transform"
          >
            <Sprout size={14} aria-hidden="true" /> Log Harvest
          </button>
        </div>
      </div>

      <h3 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase px-1">Activity Timeline</h3>

      {cropActivities.length === 0 ? (
        <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
          <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center">
            <Clipboard size={24} />
          </div>
          <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No activities logged yet</p>
          <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Tap Log to record irrigation, fertilizer, sprays, and harvest milestones.</p>
        </div>
      ) : (
        <div className="relative pl-4 space-y-4 before:absolute before:inset-0 before:ml-5 before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-[#BFC9BD] dark:before:via-[#404940] before:to-transparent">
          {cropActivities.map((activity, i) => {
            const cat = getActivityCategory(activity);
            return (
              <div key={activity.id} className="relative flex items-start justify-between group">
                <div className={`flex items-center justify-center w-6 h-6 rounded-full border-2 border-[#F7FAF3] dark:border-[#101410] shadow-xs shrink-0 mt-4 ${i === 0 ? 'bg-[#005223] dark:bg-[#8ED799]' : 'bg-[#BFC9BD] dark:bg-[#404940]'}`}>
                  <div className="w-2 h-2 rounded-full bg-white dark:bg-[#003916]"></div>
                </div>
                <div className={`w-[calc(100%-2.5rem)] p-4 rounded-2xl border ${getCategoryBg(cat)} relative transition-all`}>

                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold font-tabular text-[#404940] dark:text-[#BFC9BD] flex items-center gap-1">
                      <Calendar size={12} />
                      {activity.date}
                    </span>
                    <span className="w-7 h-7 rounded-full bg-white/80 dark:bg-[#1C211C] flex items-center justify-center border border-[#BFC9BD]/50 dark:border-[#404940]" title={cat}>
                      {getCategoryIcon(cat)}
                    </span>
                  </div>

                  <div className="text-sm text-[#181D18] dark:text-[#E0E4DC] font-bold mb-1">{activity.title}</div>
                  {activity.description && (
                    <div className="text-xs text-[#404940] dark:text-[#BFC9BD] bg-white/70 dark:bg-[#101410]/40 p-2.5 rounded-xl border border-[#BFC9BD]/40 dark:border-[#404940]/60 mt-1 whitespace-pre-wrap leading-relaxed">
                      {activity.description}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 mt-3 pt-2 border-t border-[#BFC9BD]/40 dark:border-[#404940]/60">
                    <button
                      type="button"
                      onClick={() => { handleEditActivityClick(activity); }}
                      className="text-xs font-semibold text-[#404940] dark:text-[#BFC9BD] hover:text-[#005223] dark:hover:text-[#8ED799] flex items-center gap-1 py-1.5 px-2.5 rounded-lg hover:bg-white/60 dark:hover:bg-[#1C211C] transition"
                    >
                      <Pencil size={12} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { handleDeleteActivity(activity.id); }}
                      className="text-xs font-semibold text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] flex items-center gap-1 py-1.5 px-2.5 rounded-lg hover:bg-red-50/70 dark:hover:bg-red-950/30 transition"
                    >
                      <Trash2 size={12} />
                      <span>Delete</span>
                    </button>
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {/* Edit Crop Details Modal */}
      <AnimatePresence>
        {showEditCrop && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-gray-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl h-[80vh] sm:h-auto overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">Edit Crop Details</h2>
                <button onClick={() => { setShowEditCrop(false); }} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300">
                  <X size={20} />
                </button>
              </div>
              
              <form onSubmit={handleSaveCropDetails} className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Crop Name *</label>
                  <input required value={editName} onChange={e => { setEditName(e.target.value); }} type="text" placeholder="e.g. Wheat" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Variety</label>
                  <input value={editVariety} onChange={e => { setEditVariety(e.target.value); }} type="text" placeholder="e.g. HD 3226" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Sown Date *</label>
                  <input required value={editSown} onChange={e => { setEditSown(e.target.value); }} type="date" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white [&::-webkit-calendar-picker-indicator]:dark:invert" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Area (Acres)</label>
                  <input value={editArea} onChange={e => { setEditArea(e.target.value); }} type="number" step="0.1" placeholder="e.g. 5" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" />
                </div>
                <div className="pt-4 flex space-x-3">
                  <button type="button" onClick={() => { setShowEditCrop(false); }} className="w-1/2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold py-4 rounded-xl transition hover:bg-gray-200">
                    Cancel
                  </button>
                  <button type="submit" className="w-1/2 bg-primary text-white font-bold py-4 rounded-xl shadow-md active:scale-95 transition-transform">
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {/* Add/Edit Activity Modal */}
        {showAdd && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-gray-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl h-[90vh] sm:h-auto overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">
                  {editingActivity ? 'Edit Timeline Entry' : 'Log Farm Activity'}
                </h2>
                <button onClick={() => { setShowAdd(false); }} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300">
                  <X size={20} />
                </button>
              </div>

              {/* Quick Category Presets */}
              <div className="mb-4">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                  Select Activity Type (कार्य प्रकार)
                </label>
                <div className="flex flex-wrap gap-2 max-h-[140px] overflow-y-auto pr-1">
                  {CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => { handleCategorySelect(cat.id); }}
                      className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                        selectedCategory === cat.id
                          ? 'bg-primary border-primary text-white'
                          : 'bg-gray-50 dark:bg-gray-700/50 border-gray-100 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              
              <form onSubmit={handleAddActivity} className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Activity Title *</label>
                  <input 
                    required 
                    value={title} 
                    onChange={e => { setTitle(e.target.value); }} 
                    type="text" 
                    placeholder="e.g. Applied Urea, Irrigation, Spraying" 
                    className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Date *</label>
                  <input 
                    required 
                    value={date} 
                    onChange={e => { setDate(e.target.value); }} 
                    type="date" 
                    className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white [&::-webkit-calendar-picker-indicator]:dark:invert" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Description / Notes</label>
                  <textarea 
                    value={description} 
                    onChange={e => { setDescription(e.target.value); }} 
                    placeholder={getPlaceholder()} 
                    className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white min-h-[100px]" 
                  />
                </div>
                <div className="pt-2 flex space-x-3">
                  <button type="button" onClick={() => { setShowAdd(false); }} className="w-1/2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold py-4 rounded-xl transition hover:bg-gray-200">
                    Cancel
                  </button>
                  <button type="submit" className="w-1/2 bg-primary text-white font-bold py-4 rounded-xl shadow-md active:scale-95 transition-transform">
                    {editingActivity ? 'Save Changes' : 'Log Activity'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {/* Harvest Yield Modal */}
        {showHarvest && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-gray-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl h-[50vh] sm:h-auto overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">Log Harvest Yield</h2>
                <button onClick={() => { setShowHarvest(false); }} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300">
                  <X size={20} />
                </button>
              </div>
              
              <form onSubmit={handleHarvest} className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Total Yield (t/ha) *</label>
                  <input required value={yieldAmount} onChange={e => { setYieldAmount(e.target.value); }} type="number" step="0.1" placeholder="e.g. 4.5" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" />
                </div>
                <div className="pt-4 flex space-x-3">
                  <button type="button" onClick={() => { setShowHarvest(false); }} className="w-1/2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold py-4 rounded-xl transition hover:bg-gray-200">
                    Cancel
                  </button>
                  <button type="submit" className="w-1/2 bg-green-600 hover:bg-green-700 text-white font-bold py-4 rounded-xl shadow-md active:scale-95 transition-transform">
                    Save Yield Data
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


