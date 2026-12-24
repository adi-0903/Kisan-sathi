import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Sparkles, ChevronLeft, Image as ImageIcon, Loader2, X, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { fetchVisionDiagnosis } from '../lib/api';
import { useSubscription } from '../lib/subscription';
import { useAuth } from '../lib/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { PremiumModal } from '../components/PremiumModal';
import { LaserScanOverlay, Tilt3DCard } from '../components/Motion3D';

interface DiagnosisResult {
  crop?: string;
  disease?: string;
  severity?: string;
  treatment?: string;
  prevention?: string;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function DiseaseDetectorScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isExpired } = useSubscription();
  const { user } = useAuth();
  const [showPremiumOptions, setShowPremiumOptions] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DiagnosisResult | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Please choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image must be smaller than 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result as string);
      setResult(null);
    };
    reader.onerror = () => {
      setError('Could not read the selected image. Please try another file.');
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (isExpired) {
      setShowPremiumOptions(true);
      return;
    }
    if (!image || analyzing) return;
    setAnalyzing(true);
    setError(null);
    try {
      const data = await fetchVisionDiagnosis(image, i18n.language, user?.role);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze image right now. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const severityLevel = (result?.severity || '').toLowerCase();
  const severityBadgeClass = severityLevel.includes('severe')
    ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
    : severityLevel.includes('moderate')
      ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-300'
      : 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300';

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410]">
      <header className="flex items-center p-4 pt-safe bg-white dark:bg-[#181D18] border-b border-[#BFC9BD]/60 dark:border-[#404940] sticky top-0 z-10">
        <button
          type="button"
          onClick={() => { navigate(-1); }}
          aria-label="Go back"
          className="mr-3 p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC]"
        >
          <ChevronLeft size={20} />
        </button>
        <h1 className="text-xl font-display font-bold text-[#181D18] dark:text-[#E0E4DC]">{t('diagnose_disease', 'Disease Detection')}</h1>
      </header>

      <div className="flex-1 p-4 pb-24 space-y-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold px-3.5 py-3 rounded-2xl"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!image ? (
          <Tilt3DCard maxTilt={6} className="border-2 border-dashed border-[#BFC9BD] dark:border-[#404940] rounded-3xl bg-white dark:bg-[#1C211C] p-6 text-center space-y-4 ks-depth-card">
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#005223] to-[#236B38] text-white shadow-[0_10px_22px_-6px_rgba(0,82,35,0.45)] flex items-center justify-center"
            >
              <Camera size={30} aria-hidden="true" />
            </motion.div>
            <div>
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">Upload a clear photo of your crop leaf</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">JPEG, PNG, or WebP • Max 4 MB • AI Leaf Scanner</p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="min-h-[46px] flex items-center justify-center gap-2 px-4 rounded-xl bg-gradient-to-r from-[#005223] to-[#236B38] text-white text-xs font-bold cursor-pointer transition-transform active:scale-95 ks-shimmer shadow-sm">
                <Camera size={16} aria-hidden="true" />
                <span>Take Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  onChange={handleImageUpload}
                />
              </label>
              <label className="min-h-[46px] flex items-center justify-center gap-2 px-4 rounded-xl bg-[#F1F5ED] dark:bg-[#272B26] border border-[#BFC9BD]/70 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] text-xs font-bold cursor-pointer active:scale-95 transition-transform">
                <ImageIcon size={16} aria-hidden="true" />
                <span>Gallery</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleImageUpload}
                />
              </label>
            </div>
          </Tilt3DCard>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            className="rounded-3xl overflow-hidden shadow-lg relative border border-[#BFC9BD]/80 dark:border-[#404940]"
          >
            <img src={image} alt="Selected crop leaf for disease analysis" className="w-full h-64 object-cover" />
            {analyzing && <LaserScanOverlay />}
            <button
              type="button"
              onClick={() => {
                setImage(null);
                setResult(null);
                setError(null);
              }}
              aria-label="Remove photo"
              className="absolute top-3 right-3 z-30 bg-black/60 hover:bg-black/80 text-white p-2 rounded-full backdrop-blur-sm transition-colors"
            >
              <X size={16} />
            </button>
            {analyzing && (
              <div className="absolute bottom-3 left-3 right-3 z-30 bg-[#003916]/85 backdrop-blur-md text-[#9FE9A9] text-xs font-bold px-3.5 py-2 rounded-xl flex items-center justify-center gap-2 border border-[#9FE9A9]/30">
                <Loader2 className="animate-spin" size={14} />
                <span>Scanning leaf texture &amp; lesions...</span>
              </div>
            )}
          </motion.div>
        )}

        {image && !result && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={handleAnalyze}
            disabled={analyzing}
            aria-live="polite"
            className="w-full min-h-[52px] bg-gradient-to-r from-[#005223] to-[#236B38] dark:from-[#8ED799] dark:to-[#56B868] text-white dark:text-[#003916] font-bold rounded-2xl shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-70 ks-shimmer"
          >
            {analyzing ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} />}
            <span>{analyzing ? 'Analyzing Crop...' : 'Scan with Kisan AI'}</span>
          </motion.button>
        )}

        <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
          >
          <Tilt3DCard maxTilt={5} className="ks-depth-card rounded-3xl p-5">
            <h2 className="text-xs font-bold text-[#005223] dark:text-[#8ED799] uppercase tracking-widest mb-4 flex items-center gap-1.5">
              <Sparkles size={14} /> {t('disease_result', 'Diagnosis Result')}
            </h2>

            <div className="space-y-4">
              <div>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mb-0.5">Crop Identified</p>
                <p className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">{result.crop || 'Unknown'}</p>
              </div>

              <div>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mb-1">Issue / Disease</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${severityBadgeClass}`}>
                    {result.severity || 'mild'}
                  </span>
                  <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">{result.disease || 'None detected'}</p>
                </div>
              </div>

              <div className="bg-[#236B38]/8 dark:bg-[#8ED799]/10 p-4 rounded-2xl border border-[#005223]/20 dark:border-[#8ED799]/30">
                <p className="text-xs font-bold text-[#005223] dark:text-[#8ED799] mb-1.5 uppercase tracking-wider">Treatment Plan</p>
                <p className="text-sm text-[#181D18] dark:text-[#E0E4DC] leading-relaxed">
                  {result.treatment || 'No specific treatment needed.'}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold text-[#404940] dark:text-[#BFC9BD] mb-1 uppercase tracking-wider">Prevention</p>
                <p className="text-sm text-[#404940] dark:text-[#BFC9BD] leading-relaxed">
                  {result.prevention || 'Maintain good watering practices.'}
                </p>
              </div>
            </div>
          </Tilt3DCard>
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      <PremiumModal
        isOpen={showPremiumOptions}
        onClose={() => { setShowPremiumOptions(false); }}
        message="Your 30-day free trial has expired. Upgrade to unlock AI Disease Scans."
      />
    </div>
  );
}
