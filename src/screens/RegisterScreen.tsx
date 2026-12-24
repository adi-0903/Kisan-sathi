import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  MapPin,
  Home,
  Loader2,
  ArrowRight,
  Pencil,
  X,
  User as UserIcon,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Mail,
  Phone,
} from 'lucide-react';
import { useAuth, UserRole } from '../lib/AuthContext';
import { authClient } from '../lib/dbClient';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PhoneInput, PinBoxInput } from '../components/auth/AuthInputs';
import { FarmerIllustration, ConsumerIllustration } from '../components/auth/AuthIllustrations';
import type { ConfirmationResult } from 'firebase/auth';
import {
  sendFirebasePhoneOtp,
  confirmFirebasePhoneOtp,
  clearFirebaseRecaptcha,
} from '../lib/firebasePhoneAuth';

type RegisterStep = 'ROLE' | 'OTP' | 'DETAILS';

const STEP_LIST: Array<{ id: RegisterStep; num: number; labelKey: string; fallback: string }> = [
  { id: 'ROLE', num: 1, labelKey: 'step_role_phone', fallback: 'Role & Area' },
  { id: 'OTP', num: 2, labelKey: 'step_verify_otp', fallback: 'Verify OTP' },
  { id: 'DETAILS', num: 3, labelKey: 'step_pin_farm', fallback: 'Set PIN & Farm' },
];

const LAND_CHIPS = ['2', '5', '10', '20'];

export function RegisterScreen() {
  const { t } = useTranslation();
  const { register, pendingVerification, setPendingVerification } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<RegisterStep>(() => {
    if (pendingVerification?.step === 'OTP') return 'OTP';
    if (pendingVerification?.step === 'DETAILS') return 'DETAILS';
    return 'ROLE';
  });

  // Sub-phase inside Step 2 (Phone entry vs 6-digit OTP entry)
  const [otpSent, setOtpSent] = useState(() => pendingVerification?.step === 'OTP');

  const [role, setRole] = useState<UserRole>(() => pendingVerification?.role || 'supplier');
  const [name, setName] = useState(() => pendingVerification?.name || '');
  const [phone, setPhone] = useState(() => pendingVerification?.phone || '');
  const [email, setEmail] = useState(() => pendingVerification?.email || '');
  const [emailOtp, setEmailOtp] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [smsSendError, setSmsSendError] = useState('');
  const [emailSendError, setEmailSendError] = useState('');
  const [verifyingChannel, setVerifyingChannel] = useState<'email' | 'sms' | null>(null);
  const [resendingChannel, setResendingChannel] = useState<'email' | 'sms' | 'both' | null>(null);
  const [phoneOtpMode, setPhoneOtpMode] = useState<'sandbox' | 'firebase'>('sandbox');
  const [sandboxSmsCode, setSandboxSmsCode] = useState<string>('');
  const firebaseConfirmRef = React.useRef<ConfirmationResult | null>(null);
  const [pin, setPin] = useState('');

  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  // Location States
  const [state, setState] = useState(() => pendingVerification?.state || '');
  const [district, setDistrict] = useState(() => pendingVerification?.district || '');
  const [city, setCity] = useState(() => pendingVerification?.city || '');
  const [village, setVillage] = useState(() => pendingVerification?.village || '');
  const [pincode, setPincode] = useState(() => pendingVerification?.pincode || '');
  const [landSize, setLandSize] = useState(() => pendingVerification?.landSize || '');
  const [showManualLocation, setShowManualLocation] = useState(false);

  const [statesList, setStatesList] = useState<string[]>([]);
  const [districtsList, setDistrictsList] = useState<string[]>([]);
  const [citiesList, setCitiesList] = useState<string[]>([]);
  const [pincodesList, setPincodesList] = useState<string[]>([]);
  const [villageSuggestions, setVillageSuggestions] = useState<string[]>([]);

  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingPincodes, setLoadingPincodes] = useState(false);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [error, setError] = useState('');
  const [errorKey, setErrorKey] = useState(0);

  const currentStepIdx = STEP_LIST.findIndex((s) => s.id === step);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setTimeout(() => { setResendTimer((c) => c - 1); }, 1000);
    return () => { clearTimeout(id); };
  }, [resendTimer]);

  const showError = (msg: string) => {
    setError(msg);
    setErrorKey((k) => k + 1);
  };

  // Load states immediately on mount since Location is now Step 1
  useEffect(() => {
    fetch('/api/otp/config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.phoneMode === 'firebase') setPhoneOtpMode('firebase');
        else setPhoneOtpMode('sandbox');
      })
      .catch(() => { setPhoneOtpMode('sandbox'); });

    setLoadingStates(true);
    fetch('/api/locations/states')
      .then((res) => res.json())
      .then((data) => {
        setStatesList(data);
        setLoadingStates(false);
      })
      .catch(() => {
        setLoadingStates(false);
        setStatesList([
          'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
          'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
          'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
          'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
          'Uttarakhand', 'West Bengal', 'Delhi', 'Jammu and Kashmir',
        ]);
      });
  }, []);

  const handleStateChange = (selectedState: string) => {
    setState(selectedState);
    setDistrict('');
    setCity('');
    setPincode('');
    setDistrictsList([]);
    setCitiesList([]);
    setPincodesList([]);
    setVillageSuggestions([]);
    if (!selectedState) return;

    setLoadingDistricts(true);
    fetch(`/api/locations/districts?state=${encodeURIComponent(selectedState)}`)
      .then((res) => res.json())
      .then((data) => {
        setDistrictsList(data);
        setLoadingDistricts(false);
      })
      .catch(() => { setLoadingDistricts(false); });
  };

  const handleDistrictChange = (selectedDistrict: string) => {
    setDistrict(selectedDistrict);
    setCity('');
    setPincode('');
    setCitiesList([]);
    setPincodesList([]);
    if (!state || !selectedDistrict) return;

    setLoadingCities(true);
    fetch(`/api/locations/cities-tehsils?state=${encodeURIComponent(state)}&district=${encodeURIComponent(selectedDistrict)}`)
      .then((res) => res.json())
      .then((data) => {
        setCitiesList(data);
        setLoadingCities(false);
      })
      .catch(() => { setLoadingCities(false); });
  };

  const handleCityChange = (selectedCity: string) => {
    setCity(selectedCity);
    setPincode('');
    setPincodesList([]);
    if (!state || !district || !selectedCity) return;

    setLoadingPincodes(true);
    fetch(`/api/locations/pincodes?state=${encodeURIComponent(state)}&district=${encodeURIComponent(district)}&city=${encodeURIComponent(selectedCity)}`)
      .then((res) => res.json())
      .then((data) => {
        setPincodesList(data);
        setLoadingPincodes(false);
      })
      .catch(() => { setLoadingPincodes(false); });
  };

  const pincodeAbortRef = React.useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      pincodeAbortRef.current?.abort();
      clearFirebaseRecaptcha();
    };
  }, []);

  const handlePincodeInputChange = (val: string) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 6);
    setPincode(cleaned);
    if (cleaned.length < 6) {
      pincodeAbortRef.current?.abort();
      setState('');
      setDistrict('');
      setCity('');
      setVillage('');
      setVillageSuggestions([]);
      setDistrictsList([]);
      setCitiesList([]);
      setPincodesList([]);
      return;
    }

    pincodeAbortRef.current?.abort();
    const controller = new AbortController();
    pincodeAbortRef.current = controller;

    setLoadingLookup(true);
    setError('');
    fetch(`/api/locations/lookup-pincode?pincode=${cleaned}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Lookup failed');
        return res.json();
      })
      .then((records) => {
        setLoadingLookup(false);
        if (Array.isArray(records) && records.length > 0) {
          const first = records[0];
          setState(first.state);
          setDistrict(first.district);
          setCity(first.city);
          const villages = Array.from(
            new Set<string>(records.map((r: { village?: string }) => String(r.village || '')))
          ).filter(Boolean);
          setVillageSuggestions(villages);
          if (villages.length > 0) {
            setVillage(villages[0]);
          }
          setDistrictsList([first.district]);
          setCitiesList([first.city]);
          setPincodesList([cleaned]);
          setShowManualLocation(false);
        } else {
          showError('Pincode details not found. Please select manually.');
          setShowManualLocation(true);
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setLoadingLookup(false);
        showError('Failed to connect to location service. Please enter manually.');
        setShowManualLocation(true);
      });
  };

  const clearLocation = () => {
    setPincode('');
    setState('');
    setDistrict('');
    setCity('');
    setVillage('');
    setVillageSuggestions([]);
    setShowManualLocation(false);
  };

  const formatPhoneNumber = (num: string) => {
    let cleaned = num.replace(/\D/g, '');
    if (num.startsWith('+')) return '+' + cleaned;
    if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
    if (cleaned.length === 10) return '+91' + cleaned;
    return '+' + cleaned;
  };

  const handleBack = () => {
    setError('');
    if (step === 'DETAILS') {
      setStep('OTP');
      setOtpSent(true);
    } else if (step === 'OTP') {
      if (otpSent) {
        setOtpSent(false);
        setEmailOtp('');
        setPhoneOtp('');
        setEmailVerified(false);
        setPhoneVerified(false);
        setSmsSendError('');
        setEmailSendError('');
        setSandboxSmsCode('');
        firebaseConfirmRef.current = null;
        clearFirebaseRecaptcha();
        setResendTimer(0);
      } else {
        setStep('ROLE');
      }
    } else {
      navigate('/login');
    }
  };

  // Step 1 → Step 2
  const handleStepOneNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!state || !district || !city || pincode.length !== 6) {
      setShowManualLocation(true);
      showError('Please enter a valid 6-digit pincode or select your location');
      return;
    }
    if (!village.trim()) {
      showError('Please select or enter your Village / Town');
      return;
    }
    setStep('OTP');
    setOtpSent(false);
  };

  // Step 2a: Send Email OTP (Brevo) + Phone OTP (Firebase Phone Auth)
  const sendEmailViaServer = async (cleanedEmail: string) => {
    const response = await fetch('/api/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanedEmail, name: name.trim(), channel: 'email' }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Failed to send verification email');
    }
  };

  const sendOtpRequest = async (onlyChannel?: 'email' | 'sms') => {
    const cleanedEmail = email.trim().toLowerCase();
    const rawDigits = phone.replace(/\D/g, '');
    const formattedPhone = formatPhoneNumber(phone);

    if (onlyChannel !== 'sms') {
      if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
        showError('Please enter a valid email address');
        return;
      }
    }
    if (onlyChannel !== 'email') {
      if (rawDigits.length < 10) {
        showError('Please enter a valid 10-digit mobile number');
        return;
      }
    }

    setLoading(true);
    setResendingChannel(onlyChannel || 'both');
    setError('');
    if (onlyChannel === 'sms' || !onlyChannel) setSmsSendError('');
    if (onlyChannel === 'email' || !onlyChannel) setEmailSendError('');

    try {
      // Pre-check uniqueness before sending OTP so duplicates are blocked immediately
      const checkRes = await fetch('/api/auth/check-availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(onlyChannel !== 'sms' ? { email: cleanedEmail } : {}),
          ...(onlyChannel !== 'email' ? { phone: formattedPhone } : {}),
        }),
      });
      const checkData = await checkRes.json().catch(() => ({}));
      if (checkRes.ok && checkData.available === false) {
        throw new Error(
          checkData.error || 'An account with this phone number or email already exists.'
        );
      }

      const wantEmail = onlyChannel !== 'sms';
      const wantSms = onlyChannel !== 'email';

      const sendSmsOtp = async () => {
        if (phoneOtpMode === 'firebase') {
          return await sendFirebasePhoneOtp(formattedPhone, 'firebase-recaptcha-container');
        }
        const response = await fetch('/api/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: formattedPhone, channel: 'sms' }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Failed to generate sandbox SMS OTP');
        }
        if (data.sandboxCode) {
          setSandboxSmsCode(String(data.sandboxCode));
        }
        return null;
      };

      const [emailRes, smsRes] = await Promise.allSettled([
        wantEmail ? sendEmailViaServer(cleanedEmail) : Promise.resolve(),
        wantSms ? sendSmsOtp() : Promise.resolve(null),
      ]);

      const emailOk = !wantEmail || emailRes.status === 'fulfilled';
      const smsOk = !wantSms || smsRes.status === 'fulfilled';

      const emailErrMsg =
        wantEmail && emailRes.status === 'rejected'
          ? (emailRes.reason?.message || 'Failed to send email OTP')
          : '';
      const smsErrMsg =
        wantSms && smsRes.status === 'rejected'
          ? (smsRes.reason?.message || 'Failed to send SMS OTP')
          : '';

      if (wantSms && smsRes.status === 'fulfilled') {
        firebaseConfirmRef.current = smsRes.value;
        setPhoneVerified(false);
      }
      if (wantEmail && emailRes.status === 'fulfilled') {
        setEmailVerified(false);
      }

      if (emailErrMsg) setEmailSendError(emailErrMsg);
      if (smsErrMsg) setSmsSendError(smsErrMsg);

      if ((wantEmail && !emailOk) && (wantSms && !smsOk)) {
        throw new Error(`Email: ${emailErrMsg} | SMS: ${smsErrMsg}`);
      }
      if (onlyChannel === 'email' && !emailOk) {
        throw new Error(emailErrMsg);
      }
      if (onlyChannel === 'sms' && !smsOk) {
        throw new Error(smsErrMsg);
      }

      if (wantEmail && wantSms && (!emailOk || !smsOk)) {
        showError(
          emailOk
            ? `Email OTP sent. SMS failed: ${smsErrMsg}`
            : `SMS OTP sent. Email failed: ${emailErrMsg}`
        );
      }

      setOtpSent(true);
      setResendTimer(30);
      setPendingVerification({
        step: 'OTP',
        name,
        phone: formattedPhone,
        email: cleanedEmail,
        role,
        village,
        city,
        pincode,
        state,
        district,
        landSize,
      });
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Could not send verification code. Please try again.');
    } finally {
      setLoading(false);
      setResendingChannel(null);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !email.trim()) {
      showError('Please fill in your Name, Mobile Number, and Email');
      return;
    }
    await sendOtpRequest();
  };

  // Step 2b: Verify Email OTP (Brevo)
  const verifyEmailOtp = async () => {
    if (verifyingChannel) return;
    const code = emailOtp.replace(/\D/g, '');
    if (code.length < 6) {
      showError('Please enter the 6-digit Email OTP');
      return;
    }

    setVerifyingChannel('email');
    setError('');
    try {
      const response = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code, channel: 'email' }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Incorrect email verification code.');
      }

      setEmailVerified(true);
      setEmailSendError('');
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Invalid email verification code.');
    } finally {
      setVerifyingChannel(null);
    }
  };

  // Step 2b: Verify Phone OTP (Sandbox backend OR Firebase Phone Auth)
  const verifyPhoneOtp = async () => {
    if (verifyingChannel) return;
    const code = phoneOtp.replace(/\D/g, '');
    if (code.length < 6) {
      showError('Please enter the 6-digit SMS OTP');
      return;
    }

    setVerifyingChannel('sms');
    setError('');
    try {
      const formattedPhone = formatPhoneNumber(phone);

      if (phoneOtpMode === 'sandbox') {
        const response = await fetch('/api/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: formattedPhone, code, channel: 'sms' }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Incorrect SMS verification code.');
        }
        setSandboxSmsCode('');
        setPhoneVerified(true);
        setSmsSendError('');
        return;
      }

      if (!firebaseConfirmRef.current) {
        throw new Error('SMS session expired. Please tap Resend on the phone box.');
      }

      const { idToken } = await confirmFirebasePhoneOtp(firebaseConfirmRef.current, code);

      const response = await fetch('/api/otp/verify-firebase-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, phone: formattedPhone }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Could not confirm phone verification.');
      }

      firebaseConfirmRef.current = null;
      clearFirebaseRecaptcha();
      setPhoneVerified(true);
      setSmsSendError('');
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Invalid SMS verification code.');
    } finally {
      setVerifyingChannel(null);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!emailVerified || !phoneVerified) {
      showError('Please verify both your Email OTP and Phone OTP to continue');
      return;
    }

    const formattedPhone = formatPhoneNumber(phone);
    setStep('DETAILS');
    setPendingVerification({
      step: 'DETAILS',
      name,
      phone: formattedPhone,
      email: email.trim().toLowerCase(),
      role,
      village,
      city,
      pincode,
      state,
      district,
      landSize,
    });
  };

  // Step 3: Set PIN & Complete Registration
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (pin.replace(/\D/g, '').length < 4) {
      showError('Please set a 4-digit Security PIN');
      return;
    }
    if (!state || !district || !city || !pincode || !village.trim()) {
      setStep('ROLE');
      showError('Please complete your location details');
      return;
    }

    if (loading) return;
    setLoading(true);
    try {
      await register({
        uid: authClient.getCurrentUser()?.uid,
        name: name.trim(),
        phone: formatPhoneNumber(phone),
        email: email.trim().toLowerCase(),
        pin,
        role,
        village: village.trim(),
        state,
        district,
        city,
        pincode,
        landSize,
      });
      navigate('/');
    } catch (e: unknown) {
      showError(e instanceof Error ? e.message : 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  const hasResolvedLocation = !!(state && district && city);

  return (
    <AuthLayout
      onBack={handleBack}
      compactHeader
      showTagline={false}
      backgroundImage="/images/register-bg.jpg"
    >
      <div className="w-full max-w-sm mx-auto flex flex-col justify-center">
        {/* Labeled 3-Step Stepper */}
        <div className="flex items-start justify-between relative px-3 mb-4">
          <div className="absolute top-3 left-10 right-10 h-0.5 bg-emerald-900/15">
            <motion.div
              className="h-full bg-gradient-to-r from-[#0C6B43] to-amber-400"
              initial={false}
              animate={{ width: `${(currentStepIdx / (STEP_LIST.length - 1)) * 100}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>

          {STEP_LIST.map((item, idx) => {
            const isCompleted = idx < currentStepIdx;
            const isActive = idx === currentStepIdx;
            return (
              <div key={item.id} className="relative z-10 flex flex-col items-center w-22 text-center">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black transition-all ${
                    isCompleted
                      ? 'bg-[#0C6B43] text-white shadow-sm'
                      : isActive
                        ? 'bg-amber-400 text-[#05291A] ring-4 ring-emerald-700/20 border-2 border-[#064A2D] shadow-md'
                        : 'bg-white text-gray-500 border-2 border-emerald-900/15'
                  }`}
                >
                  {isCompleted ? <Check size={12} strokeWidth={3} /> : item.num}
                </div>
                <span
                  className={`mt-1 text-[10px] leading-tight font-bold ${
                    isActive
                      ? 'text-emerald-950'
                      : isCompleted
                        ? 'text-emerald-800'
                        : 'text-gray-500'
                  }`}
                >
                  {t(item.labelKey, item.fallback)}
                </span>
              </div>
            );
          })}
        </div>

        {/* Elevated Warm Card Container (wrapped around Step 2 & 3 forms; Step 1 splits card + location exactly like Image 1) */}
        <div
          className={
            step === 'ROLE'
              ? 'text-gray-900'
              : 'bg-white/88 backdrop-blur-sm rounded-[24px] border border-emerald-900/10 shadow-lg shadow-emerald-950/5 p-3.5 sm:p-4 text-gray-900'
          }
        >
          {/* Error Banner */}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                key={errorKey}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: [0, -5, 5, -3, 3, 0] }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.35 }}
                className="mb-3 flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3 py-2 rounded-2xl"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {/* STEP 1: Role + Pincode + Village (matches user's exact layout) */}
            {step === 'ROLE' && (
              <motion.form
                key="reg-step-role"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.24 }}
                onSubmit={handleStepOneNext}
                className="space-y-3.5"
              >
                {/* Choose Your Role Card */}
                <div className="bg-white/90 backdrop-blur-xs rounded-[24px] border border-emerald-900/10 shadow-md shadow-emerald-950/5 px-4 py-4 space-y-3">
                  <div className="text-center">
                    <h1 className="text-xl font-black text-gray-900 tracking-tight">
                      {t('choose_your_role', 'Choose Your Role')}
                    </h1>
                    <p className="text-[11px] font-medium text-gray-600 mt-0.5">
                      {t('choose_role_sub', 'Tell us how you want to use Kisan Saathi')}
                    </p>
                  </div>

                  {/* Illustrated Role Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => { setRole('supplier'); }}
                      className={`relative rounded-[20px] overflow-visible px-2 pt-2 pb-3 text-center transition-all border flex flex-col items-center ${
                        role === 'supplier'
                          ? 'bg-gradient-to-b from-[#DDEFE0] via-[#3A955B] to-[#055A29] border-[#055A29]/80 text-white shadow-lg shadow-emerald-900/25'
                          : 'bg-[#FEF7EA] border-amber-200/80 text-gray-800 hover:border-emerald-500/40'
                      }`}
                    >
                      {role === 'supplier' && (
                        <span className="absolute -top-2 -right-2 z-20 w-7 h-7 rounded-full bg-[#0A7A3A] border-2 border-white flex items-center justify-center shadow-md">
                          <Check size={14} strokeWidth={3.5} className="text-white" />
                        </span>
                      )}
                      <div className="relative w-full h-[96px] flex items-end justify-center overflow-hidden rounded-t-[16px]">
                        <FarmerIllustration className="w-[104px] h-[96px] scale-[1.06] origin-bottom" />
                        {role === 'supplier' && (
                          <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#247D47] via-[#247D47]/55 to-transparent pointer-events-none" />
                        )}
                      </div>
                      <span className="relative z-10 -mt-2 text-[15px] font-black leading-tight drop-shadow-xs">
                        {t('role_farmer', 'Farmer')}
                      </span>
                      <span
                        className={`relative z-10 text-[10px] leading-[1.35] mt-1 max-w-[118px] text-balance ${
                          role === 'supplier' ? 'text-emerald-50/95' : 'text-gray-600'
                        }`}
                      >
                        {t('role_farmer_desc', 'Manage crops, dairy & sell direct')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setRole('consumer'); }}
                      className={`relative rounded-[20px] overflow-visible px-2 pt-2 pb-3 text-center transition-all border flex flex-col items-center ${
                        role === 'consumer'
                          ? 'bg-gradient-to-b from-[#DDEFE0] via-[#3A955B] to-[#055A29] border-[#055A29]/80 text-white shadow-lg shadow-emerald-900/25'
                          : 'bg-[#FEF7EA] border-amber-200/80 text-gray-800 hover:border-emerald-500/40'
                      }`}
                    >
                      {role === 'consumer' && (
                        <span className="absolute -top-2 -right-2 z-20 w-7 h-7 rounded-full bg-[#0A7A3A] border-2 border-white flex items-center justify-center shadow-md">
                          <Check size={14} strokeWidth={3.5} className="text-white" />
                        </span>
                      )}
                      <div className="relative w-full h-[96px] flex items-end justify-center overflow-hidden rounded-t-[16px]">
                        <ConsumerIllustration className="w-[100px] h-[90px]" />
                      </div>
                      <span className="relative z-10 mt-0 text-[15px] font-black leading-tight">
                        {t('role_consumer', 'Consumer')}
                      </span>
                      <span
                        className={`relative z-10 text-[10px] leading-[1.35] mt-1 max-w-[118px] text-balance ${
                          role === 'consumer' ? 'text-emerald-50/95' : 'text-gray-600'
                        }`}
                      >
                        {t('role_consumer_desc', 'Buy fresh local produce & subscribe')}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Pincode Auto-Lookup */}
                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-gray-800 ml-1">
                    <MapPin size={14} className="text-[#0C6B43]" />
                    <span>{t('enter_your_pincode', 'Enter Your Pincode')}</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => { handlePincodeInputChange(e.target.value); }}
                      placeholder="141401"
                      className={`w-full bg-white border border-emerald-900/15 rounded-2xl px-4 py-2.5 pr-10 text-[15px] font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-600 shadow-xs ${
                        pincode ? 'tracking-[0.14em] font-bold' : ''
                      }`}
                      required={!hasResolvedLocation}
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
                      {loadingLookup ? (
                        <Loader2 size={16} className="text-emerald-600 animate-spin" />
                      ) : pincode ? (
                        <button
                          type="button"
                          onClick={clearLocation}
                          className="p-1 rounded-full bg-gray-400/75 text-white hover:bg-gray-500 transition-colors"
                          aria-label="Clear pincode"
                        >
                          <X size={11} strokeWidth={3} />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Green resolved summary pill */}
                  {hasResolvedLocation ? (
                    <div className="flex items-center justify-between bg-[#E3F1E0] border border-emerald-600/20 rounded-full px-3 py-1.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#064A2D] truncate">
                        <span className="w-4 h-4 rounded-full bg-[#0C6B43] text-white flex items-center justify-center shrink-0">
                          <Check size={10} strokeWidth={3.5} />
                        </span>
                        <span className="truncate">
                          {city}, {district}, {state}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => { setShowManualLocation((v) => !v); }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A623C] ml-2 shrink-0"
                      >
                        <span>{showManualLocation ? t('done', 'Done') : t('edit', 'Edit')}</span>
                        <Pencil size={11} />
                      </button>
                    </div>
                  ) : (
                    !showManualLocation && (
                      <p className="text-[10px] text-gray-500 ml-1">
                        {t('pincode_hint', 'Type 6 digits for automatic location lookup')}
                      </p>
                    )
                  )}
                </div>

                {/* Expandable Manual Location Dropdowns */}
                <AnimatePresence>
                  {showManualLocation && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden space-y-2 bg-emerald-50/80 p-2.5 rounded-2xl border border-emerald-900/10"
                    >
                      <div>
                        <label className="text-[10px] font-bold text-gray-600 ml-1">
                          {t('state', 'State')} * {loadingStates && '...'}
                        </label>
                        <select
                          value={state}
                          onChange={(e) => { handleStateChange(e.target.value); }}
                          className="w-full mt-0.5 bg-white border border-emerald-900/15 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                          required
                        >
                          <option value="">Select State</option>
                          {statesList.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-gray-600 ml-1">
                            {t('district', 'District')} * {loadingDistricts && '...'}
                          </label>
                          <select
                            value={district}
                            onChange={(e) => { handleDistrictChange(e.target.value); }}
                            className="w-full mt-0.5 bg-white border border-emerald-900/15 rounded-xl px-2 py-1.5 text-xs font-semibold disabled:opacity-50"
                            disabled={!state}
                            required
                          >
                            <option value="">District</option>
                            {districtsList.map((dst) => (
                              <option key={dst} value={dst}>
                                {dst}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-600 ml-1">
                            City / Tehsil * {loadingCities && '...'}
                          </label>
                          <select
                            value={city}
                            onChange={(e) => { handleCityChange(e.target.value); }}
                            className="w-full mt-0.5 bg-white border border-emerald-900/15 rounded-xl px-2 py-1.5 text-xs font-semibold disabled:opacity-50"
                            disabled={!district}
                            required
                          >
                            <option value="">Tehsil</option>
                            {citiesList.map((ct) => (
                              <option key={ct} value={ct}>
                                {ct}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {pincodesList.length > 0 && (
                        <div>
                          <label className="text-[10px] font-bold text-gray-600 ml-1">
                            Pincode {loadingPincodes && '...'}
                          </label>
                          <select
                            value={pincode}
                            onChange={(e) => { setPincode(e.target.value); }}
                            className="w-full mt-0.5 bg-white border border-emerald-900/15 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <option value="">Select Pincode</option>
                            {pincodesList.map((pc) => (
                              <option key={pc} value={pc}>
                                {pc}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Village / Town Chips */}
                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-gray-800 ml-1">
                    <Home size={14} className="text-[#0C6B43]" />
                    <span>{t('select_village_town', 'Select Village / Town')}</span>
                  </label>

                  {villageSuggestions.length > 0 ? (
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {villageSuggestions.map((v, idx) => {
                        const selected = village === v;
                        return (
                          <button
                            key={`${v}_${idx}`}
                            type="button"
                            onClick={() => { setVillage(v); }}
                            className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1 transition-all shrink-0 ${
                              selected
                                ? 'bg-[#0C6B43] border-[#0C6B43] text-white shadow-sm'
                                : 'bg-white border-emerald-900/15 text-gray-700 hover:border-emerald-500'
                            }`}
                          >
                            <span>{v}</span>
                            {selected && <Check size={12} strokeWidth={3} />}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={village}
                      onChange={(e) => { setVillage(e.target.value); }}
                      placeholder="Enter village / town name"
                      className="w-full bg-white border border-emerald-900/15 rounded-2xl px-4 py-2.5 text-[15px] font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-600 shadow-xs"
                      required
                    />
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold text-base py-3 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                >
                  <span>{t('next_step', 'Next Step')}</span>
                  <ArrowRight size={17} />
                </button>
              </motion.form>
            )}

            {/* STEP 2: Full Name, Mobile Number & OTP Verification */}
            {step === 'OTP' && !otpSent && (
              <motion.form
                key="reg-step-phone-input"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.24 }}
                onSubmit={handleSendOtp}
                className="space-y-3.5"
              >
                <div className="text-center">
                  <div className="w-11 h-11 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2">
                    <ShieldCheck size={24} />
                  </div>
                  <h2 className="text-lg font-black text-gray-900">
                    {t('step_verify_otp', 'Verify OTP')}
                  </h2>
                  <p className="text-[11px] font-medium text-gray-500 mt-0.5">
                    {village ? `${village}, ${district}` : t('login_secure_sub', 'Enter your name and mobile number')}
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 ml-1">
                    {t('full_name', 'Full Name')} *
                  </label>
                  <div className="flex items-center bg-white border border-emerald-900/15 rounded-2xl px-3 focus-within:ring-2 focus-within:ring-emerald-600/35 focus-within:border-emerald-600 transition-all">
                    <UserIcon size={15} className="text-emerald-700/60 mr-2 shrink-0" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => { setName(e.target.value); }}
                      placeholder={t('full_name', 'Full Name')}
                      required
                      autoFocus
                      className="w-full bg-transparent py-2.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 ml-1">
                    {t('phone_number', 'Phone Number')} * <span className="text-[10px] font-medium text-emerald-700">(for SMS OTP)</span>
                  </label>
                  <PhoneInput value={phone} onChange={setPhone} />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 ml-1">
                    {t('email_address', 'Email Address')} * <span className="text-[10px] font-medium text-emerald-700">(for Email OTP)</span>
                  </label>
                  <div className="flex items-center bg-white border border-emerald-900/15 rounded-2xl px-3 focus-within:ring-2 focus-within:ring-emerald-600/35 focus-within:border-emerald-600 transition-all">
                    <Mail size={15} className="text-emerald-700/60 mr-2 shrink-0" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); }}
                      placeholder="you@example.com"
                      required
                      className="w-full bg-transparent py-2.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold text-base py-3 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-70"
                >
                  {loading && <Loader2 size={17} className="animate-spin" />}
                  <span>
                    {loading
                      ? t('sending_otp', 'Sending OTP...')
                      : t('send_verification_otp', 'Send Verification Code')}
                  </span>
                  {!loading && <ArrowRight size={17} />}
                </button>
              </motion.form>
            )}

            {step === 'OTP' && otpSent && (
              <motion.form
                key="reg-step-otp-verify"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.24 }}
                onSubmit={handleVerifyOtp}
                className="space-y-3"
              >
                <div className="text-center">
                  <h2 className="text-lg font-black text-gray-900">
                    Verify Phone &amp; Email
                  </h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Enter the verification codes sent to your phone and email
                  </p>
                </div>

                {/* Phone OTP Block (Firebase Phone Auth) */}
                <div className={`rounded-2xl border p-2.5 space-y-2 transition-colors ${phoneVerified ? 'bg-[#E7F5E4] border-emerald-500/40' : smsSendError ? 'bg-red-50/70 border-red-200' : 'bg-[#F8FAF7] border-emerald-900/12'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-gray-800 truncate">
                      <Phone size={13} className="text-[#0C6B43] shrink-0" />
                      <span className="truncate">{formatPhoneNumber(phone)}</span>
                    </span>
                    {phoneVerified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#064A2D] shrink-0">
                        <Check size={12} className="bg-emerald-600 text-white rounded-full p-0.5" />
                        Verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={resendTimer > 0 || loading}
                        onClick={() => { void sendOtpRequest('sms'); }}
                        className="text-[10px] font-bold text-[#0A623C] disabled:text-gray-400 shrink-0"
                      >
                        {resendingChannel === 'sms' ? 'Sending...' : resendTimer > 0 ? `${resendTimer}s` : 'Resend'}
                      </button>
                    )}
                  </div>
                  {phoneOtpMode === 'sandbox' && !phoneVerified && sandboxSmsCode && (
                    <div className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-300/80 rounded-xl px-2.5 py-1.5 text-[10.5px] text-amber-900">
                      <span className="font-semibold">
                        Sandbox OTP: <strong className="font-mono tracking-wider text-xs">{sandboxSmsCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => { setPhoneOtp(sandboxSmsCode); }}
                        className="px-2 py-0.5 rounded-lg bg-amber-400 text-[#05291A] font-bold text-[10px] hover:bg-amber-300"
                      >
                        Fill
                      </button>
                    </div>
                  )}
                  {smsSendError && !phoneVerified && (
                    <p className="text-[10.5px] font-semibold text-red-700 leading-snug">{smsSendError}</p>
                  )}
                  {!phoneVerified && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={phoneOtp}
                        onChange={(e) => { setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); }}
                        placeholder="6-digit SMS OTP"
                        className="flex-1 min-w-0 bg-white border border-emerald-900/15 rounded-xl px-3 py-2 text-center text-sm font-black tracking-[0.22em] focus:outline-none focus:ring-2 focus:ring-emerald-600/35"
                      />
                      <button
                        type="button"
                        disabled={verifyingChannel === 'sms' || phoneOtp.length < 6}
                        onClick={() => { void verifyPhoneOtp(); }}
                        className="px-3.5 py-2 rounded-xl bg-[#0C6B43] text-white text-xs font-bold disabled:opacity-50 shrink-0"
                      >
                        {verifyingChannel === 'sms' ? <Loader2 size={14} className="animate-spin" /> : 'Verify'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Email OTP Block (Brevo) */}
                <div className={`rounded-2xl border p-2.5 space-y-2 transition-colors ${emailVerified ? 'bg-[#E7F5E4] border-emerald-500/40' : emailSendError ? 'bg-red-50/70 border-red-200' : 'bg-[#F8FAF7] border-emerald-900/12'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-gray-800 truncate">
                      <Mail size={13} className="text-[#0C6B43] shrink-0" />
                      <span className="truncate">{email.trim().toLowerCase()}</span>
                    </span>
                    {emailVerified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#064A2D] shrink-0">
                        <Check size={12} className="bg-emerald-600 text-white rounded-full p-0.5" />
                        Verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={resendTimer > 0 || loading}
                        onClick={() => { void sendOtpRequest('email'); }}
                        className="text-[10px] font-bold text-[#0A623C] disabled:text-gray-400 shrink-0"
                      >
                        {resendingChannel === 'email' ? 'Sending...' : resendTimer > 0 ? `${resendTimer}s` : 'Resend'}
                      </button>
                    )}
                  </div>
                  {emailSendError && !emailVerified && (
                    <p className="text-[10.5px] font-semibold text-red-700 leading-snug">{emailSendError}</p>
                  )}
                  {!emailVerified && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={emailOtp}
                        onChange={(e) => { setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); }}
                        placeholder="6-digit email OTP"
                        className="flex-1 min-w-0 bg-white border border-emerald-900/15 rounded-xl px-3 py-2 text-center text-sm font-black tracking-[0.22em] focus:outline-none focus:ring-2 focus:ring-emerald-600/35"
                      />
                      <button
                        type="button"
                        disabled={verifyingChannel === 'email' || emailOtp.length < 6}
                        onClick={() => { void verifyEmailOtp(); }}
                        className="px-3.5 py-2 rounded-xl bg-[#0C6B43] text-white text-xs font-bold disabled:opacity-50 shrink-0"
                      >
                        {verifyingChannel === 'email' ? <Loader2 size={14} className="animate-spin" /> : 'Verify'}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!emailVerified || !phoneVerified}
                  className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold text-base py-3 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-45"
                >
                  <span>{t('verify_and_continue', 'Verify & Continue')}</span>
                  <ArrowRight size={17} />
                </button>

                <div className="flex items-center justify-between text-xs font-bold px-1">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="text-gray-500 hover:text-emerald-800"
                  >
                    Edit Phone / Email
                  </button>
                  {!(emailVerified && phoneVerified) && (
                    <button
                      type="button"
                      disabled={resendTimer > 0 || loading}
                      onClick={() => {
                        if (emailVerified && !phoneVerified) {
                          void sendOtpRequest('sms');
                          return;
                        }
                        if (phoneVerified && !emailVerified) {
                          void sendOtpRequest('email');
                          return;
                        }
                        void sendOtpRequest();
                      }}
                      className="inline-flex items-center gap-1 text-emerald-700 disabled:text-gray-400"
                    >
                      <RefreshCw size={12} />
                      {resendTimer > 0
                        ? t('resend_in', { count: resendTimer, defaultValue: `Resend in ${resendTimer}s` })
                        : emailVerified
                          ? 'Resend SMS'
                          : phoneVerified
                            ? 'Resend Email'
                            : 'Resend Both'}
                    </button>
                  )}
                </div>
              </motion.form>
            )}

            {/* STEP 3: Set PIN & Optional Farm Size */}
            {step === 'DETAILS' && (
              <motion.form
                key="reg-step-details"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.24 }}
                onSubmit={handleRegister}
                className="space-y-4"
              >
                <div className="flex items-center justify-between bg-[#E7F5E4] border border-emerald-600/20 px-3 py-2 rounded-full">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#064A2D]">
                    <Check size={12} className="bg-emerald-600 text-white rounded-full p-0.5" />
                    Email &amp; Phone Verified
                  </span>
                  <span className="text-[10.5px] font-bold text-emerald-900/80 shrink-0 ml-2">
                    {formatPhoneNumber(phone)}
                  </span>
                </div>

                <div className="space-y-2 text-center">
                  <label className="block text-sm font-black text-gray-900">
                    {t('set_4digit_pin', 'Set 4-Digit Security PIN')} *
                  </label>
                  <PinBoxInput value={pin} onChange={setPin} length={4} maskable defaultMasked autoFocus />
                  <p className="text-[11px] text-gray-500">
                    {t('pin_helper', 'Use this PIN for quick login anytime')}
                  </p>
                </div>

                {role === 'supplier' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between ml-0.5">
                      <label className="text-xs font-bold text-gray-800">
                        {t('total_land', 'Total Land')} ({t('acres', 'ACRES')})
                      </label>
                      <span className="text-[10px] font-semibold text-gray-400">
                        {t('optional_label', 'Optional')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {LAND_CHIPS.map((val) => {
                        const active = landSize === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => { setLandSize(val); }}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                              active
                                ? 'bg-amber-400 border-amber-500 text-[#05291A] shadow-xs'
                                : 'bg-white border-emerald-900/15 text-gray-700'
                            }`}
                          >
                            {val === '20' ? '20+' : val}
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min={0}
                        value={landSize}
                        onChange={(e) => { setLandSize(e.target.value); }}
                        placeholder="Other"
                        className="w-full min-w-0 bg-white border border-emerald-900/15 rounded-full px-3 py-1.5 text-xs font-bold text-center text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/35"
                      />
                    </div>
                  </div>
                )}

                <div className="bg-[#F6F9F4] rounded-2xl p-3 text-xs text-gray-600 flex items-center justify-between border border-emerald-900/10">
                  <span className="truncate font-semibold text-gray-800">
                    <MapPin size={13} className="inline mr-1 text-[#0C6B43]" />
                    {village}, {district} ({pincode})
                  </span>
                  <button
                    type="button"
                    onClick={() => { setStep('ROLE'); }}
                    className="text-[11px] font-bold text-[#0A623C] ml-2 shrink-0"
                  >
                    {t('edit', 'Edit')}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold text-base py-3 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-70"
                >
                  {loading && <Loader2 size={17} className="animate-spin" />}
                  <span>{loading ? t('verifying', 'Creating...') : t('create_account', 'Create Account')}</span>
                  {!loading && <ArrowRight size={17} />}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        <p className="mt-3 text-center text-xs font-medium text-gray-700">
          {t('have_account', 'Already have an account?')}{' '}
          <button
            type="button"
            onClick={() => { navigate('/login'); }}
            className="font-extrabold text-[#0A623C] hover:underline"
          >
            {t('sign_in', 'Sign in')}
          </button>
        </p>
        {/* Persistent invisible container for Firebase Phone Auth reCAPTCHA */}
        <div id="firebase-recaptcha-container" />
      </div>
    </AuthLayout>
  );
}
