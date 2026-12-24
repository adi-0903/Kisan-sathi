import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Loader2,
  ShieldCheck,
  Lock,
  MessageSquare,
  Phone,
  Mail,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { dbClient } from '../lib/dbClient';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PhoneInput, PinBoxInput } from '../components/auth/AuthInputs';

type LoginMode = 'PIN' | 'OTP';

export function LoginScreen() {
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [otp, setOtp] = useState('');
  const [loginMode, setLoginMode] = useState<LoginMode>('PIN');
  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [error, setError] = useState('');
  const [errorKey, setErrorKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  const { login, setSessionUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setTimeout(() => setResendTimer((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const showError = (msg: string) => {
    setError(msg);
    setErrorKey((k) => k + 1);
  };

  const formatPhoneNumber = (num: string) => {
    let cleaned = num.replace(/\D/g, '');
    if (num.startsWith('+')) return '+' + cleaned;
    if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
    if (cleaned.length === 10) return '+91' + cleaned;
    return '+' + cleaned;
  };

  const switchMode = (mode: LoginMode) => {
    setLoginMode(mode);
    setError('');
    if (mode === 'OTP') {
      setStep('PHONE');
      setOtp('');
    }
  };

  const sendOtpRequest = async () => {
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      showError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanedEmail }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to send verification code');
      }

      const data = await response.json();
      if (data.success) {
        setStep('OTP');
        setResendTimer(30);
      } else {
        throw new Error(data.message || 'Failed to send verification code');
      }
    } catch (err: any) {
      console.error('Login OTP send error:', err);
      showError(err.message || 'Could not send verification OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      showError('Please enter your email address');
      return;
    }
    await sendOtpRequest();
  };

  const handleVerifyOtpAndLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (otp.replace(/\D/g, '').length < 6) {
      showError('Please enter the 6-digit OTP verification code');
      return;
    }

    setLoading(true);
    try {
      const cleanedEmail = email.trim().toLowerCase();
      const response = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanedEmail, code: otp }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Incorrect code. Please try again.');
      }

      const verifyData = await response.json();
      if (!verifyData.success) {
        throw new Error('Incorrect code. Please try again.');
      }

      let userData: any = null;
      let foundUser = false;

      try {
        const res = await fetch('/api/db/list?collection=users', {
          headers: { 'x-session-uid': 'otp_lookup' },
        });
        if (res.ok) {
          const users = await res.json();
          const matched = users.find(
            (u: any) => u.email && String(u.email).trim().toLowerCase() === cleanedEmail
          );
          if (matched) {
            userData = matched;
            foundUser = true;
          }
        }
      } catch (dbErr) {
        console.warn('Database lookup failed:', dbErr);
      }

      if (!foundUser) {
        const localUsersJson = localStorage.getItem('ks_db_users');
        if (localUsersJson) {
          const localUsers = JSON.parse(localUsersJson);
          const matched = localUsers.find(
            (u: any) => u.email && String(u.email).trim().toLowerCase() === cleanedEmail
          );
          if (matched) {
            userData = matched;
            foundUser = true;
          }
        }
      }

      if (foundUser && userData) {
        setSessionUser(userData);
        navigate('/');
      } else {
        throw new Error('No account found for this email address. Please create an account first!');
      }
    } catch (err: any) {
      console.error('Login OTP Verification Error:', err);
      showError(err.message || 'Invalid verification code. Please check and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePINLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!phone.trim() || pin.length < 4) {
      showError('Please enter your mobile number and 4-digit Security PIN');
      return;
    }
    setLoading(true);
    try {
      const success = await login(phone, pin);
      if (!success) {
        showError('Invalid phone number or Security Code');
      }
    } catch (e: any) {
      showError(e.message || 'Invalid phone number or Security Code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout backgroundImage="/images/login-bg.jpg">
      <div className="w-full max-w-sm mx-auto flex flex-col justify-center">
        {/* Sliding Segmented Toggle */}
        <div className="bg-[#EEF4EC]/95 p-1 rounded-full grid grid-cols-2 gap-1 shadow-inner border border-emerald-900/10 mb-3.5">
          <button
            type="button"
            onClick={() => switchMode('PIN')}
            className={`relative flex items-center justify-center gap-1.5 py-2 rounded-full text-[13px] font-bold transition-colors z-10 ${
              loginMode === 'PIN' ? 'text-white' : 'text-emerald-950/75'
            }`}
          >
            {loginMode === 'PIN' && (
              <motion.div
                layoutId="auth-login-tab"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 bg-gradient-to-r from-[#0B5D3B] to-[#064329] rounded-full shadow-md -z-10"
              />
            )}
            <Lock size={14} />
            <span>{t('security_pin_tab', 'Security PIN')}</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('OTP')}
            className={`relative flex items-center justify-center gap-1.5 py-2 rounded-full text-[13px] font-bold transition-colors z-10 ${
              loginMode === 'OTP' ? 'text-white' : 'text-emerald-950/75'
            }`}
          >
            {loginMode === 'OTP' && (
              <motion.div
                layoutId="auth-login-tab"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 bg-gradient-to-r from-[#0B5D3B] to-[#064329] rounded-full shadow-md -z-10"
              />
            )}
            <MessageSquare size={14} />
            <span>{t('sms_otp_tab', 'SMS OTP')}</span>
          </button>
        </div>

        {/* Heading */}
        <div className="text-center mb-3">
          <h1 className="text-xl font-black tracking-tight text-gray-900">
            {t('login_to_account', 'Login to Your Account')}
          </h1>
          <p className="text-[11px] font-medium text-gray-600 mt-0.5">
            {t('login_secure_sub', 'Access your farm data securely')}
          </p>
        </div>

        {/* Error Alert with Subtle Shake */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key={errorKey}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35 }}
              className="mb-4 flex items-start gap-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs font-semibold px-3.5 py-3 rounded-2xl"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Auth Form Body */}
        <AnimatePresence mode="wait">
          {loginMode === 'PIN' ? (
            <motion.form
              key="mode-pin"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.22 }}
              onSubmit={handlePINLogin}
              className="space-y-2.5"
            >
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-800 ml-1">
                  {t('phone_number', 'Phone Number')}
                </label>
                <PhoneInput value={phone} onChange={setPhone} />
              </div>

              <div className="space-y-1.5 pt-0.5">
                <label className="block text-xs font-bold text-gray-800 text-center">
                  {t('enter_4digit_pin', 'Enter 4-Digit PIN')}
                </label>
                <PinBoxInput
                  value={pin}
                  onChange={setPin}
                  length={4}
                  maskable
                  defaultMasked
                  autoComplete="current-password"
                />
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-900/80">
                <ShieldCheck size={13} className="text-emerald-700" />
                <span>{t('data_encrypted', 'Your data is encrypted & private')}</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold py-3 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-70"
              >
                {loading && <Loader2 size={17} className="animate-spin" />}
                <span>{loading ? t('verifying', 'Verifying...') : t('login', 'Login')}</span>
                {!loading && <ArrowRight size={17} />}
              </button>

              <div className="flex items-center gap-3 py-0.5">
                <span className="h-px flex-1 bg-emerald-900/15" />
                <span className="text-[10px] font-bold tracking-wider text-gray-500">
                  {t('or_divider', 'OR')}
                </span>
                <span className="h-px flex-1 bg-emerald-900/15" />
              </div>

              <button
                type="button"
                onClick={() => switchMode('OTP')}
                className="w-full bg-[#E3F1E0]/95 hover:bg-[#D5E9D0] text-[#064A2D] font-bold text-[13px] py-2.5 rounded-full border border-emerald-700/20 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Mail size={15} />
                <span>{t('login_with_mobile', 'Login with Email OTP')}</span>
              </button>
            </motion.form>
          ) : step === 'PHONE' ? (
            <motion.form
              key="mode-otp-phone"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.22 }}
              onSubmit={handleSendOtp}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-800 ml-1">
                  {t('email_address', 'Email Address')}
                </label>
                <div className="flex items-center bg-white border border-emerald-900/15 rounded-2xl px-3.5 focus-within:ring-2 focus-within:ring-emerald-600/35 focus-within:border-emerald-600 shadow-xs transition-all">
                  <Mail size={16} className="text-emerald-700/60 mr-2.5 shrink-0" />
                  <input
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full bg-transparent py-3 text-[15px] font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-900/80 pt-1">
                <ShieldCheck size={14} className="text-emerald-700" />
                <span>{t('data_encrypted', 'Your data is encrypted & private')}</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold py-3.5 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-70"
              >
                {loading && <Loader2 size={18} className="animate-spin" />}
                <span>
                  {loading
                    ? t('sending_otp', 'Sending OTP...')
                    : t('send_verification_otp', 'Send Verification Code')}
                </span>
                {!loading && <ArrowRight size={18} />}
              </button>
            </motion.form>
          ) : (
            <motion.form
              key="mode-otp-verify"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.22 }}
              onSubmit={handleVerifyOtpAndLogin}
              className="space-y-4"
            >
              <div className="text-center">
                <p className="text-xs text-gray-600">
                  {t('enter_otp_sent_to', "We've sent a 6-digit code to")}
                </p>
                <p className="text-sm font-black text-emerald-900 mt-0.5 break-all">
                  {email.trim().toLowerCase()}
                </p>
              </div>

              <PinBoxInput
                value={otp}
                onChange={setOtp}
                length={6}
                maskable={false}
                autoFocus
                autoComplete="one-time-code"
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#0C6B43] to-[#064A2D] hover:from-[#0A5A38] hover:to-[#043A23] text-white font-bold py-3.5 rounded-full shadow-lg shadow-emerald-900/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-70"
              >
                {loading && <Loader2 size={18} className="animate-spin" />}
                <span>
                  {loading
                    ? t('verifying', 'Verifying...')
                    : t('verify_and_login', 'Verify & Login')}
                </span>
                {!loading && <ArrowRight size={18} />}
              </button>

              <div className="flex items-center justify-between text-xs font-bold px-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('PHONE');
                    setOtp('');
                    setError('');
                  }}
                  className="text-gray-500 dark:text-emerald-200/65 hover:text-emerald-800 dark:hover:text-white"
                >
                  {t('change_phone', 'Change Phone Number')}
                </button>
                <button
                  type="button"
                  disabled={resendTimer > 0 || loading}
                  onClick={sendOtpRequest}
                  className="inline-flex items-center gap-1 text-emerald-700 dark:text-amber-300 disabled:text-gray-400 dark:disabled:text-gray-500"
                >
                  <RefreshCw size={12} />
                  {resendTimer > 0
                    ? t('resend_in', { count: resendTimer, defaultValue: `Resend in ${resendTimer}s` })
                    : t('resend_otp', 'Resend OTP')}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Footer Switch */}
        <p className="mt-3 text-center text-xs font-medium text-gray-700">
          {t('dont_have_account', "Don't have an account?")}{' '}
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="font-extrabold text-[#0A623C] hover:underline"
          >
            {t('create_account_cta', 'Create Account')}
          </button>
        </p>
      </div>
    </AuthLayout>
  );
}
