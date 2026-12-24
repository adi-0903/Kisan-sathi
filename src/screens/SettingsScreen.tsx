import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Moon, Sun, Bell, Lock, Key, CheckCircle2, Check } from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { useTheme } from '../lib/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../lib/useNotifications';

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { permission, requestPermission } = useNotifications();
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const changeLang = (lang: string) => {
    void i18n.changeLanguage(lang);
    setNotice(null);
  };

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(t("password_updated"));
    setShowPasswordChange(false);
    setCurrentPassword('');
    setNewPassword('');
  };

  const lang = i18n.language || 'en';
  const isLang = (code: string) => lang.startsWith(code);

  const languages = [
    { code: 'en', label: t('english'), native: 'EN' },
    { code: 'hi', label: t('hindi'), native: 'हिं' },
    { code: 'pa', label: t('punjabi'), native: 'ਪੰ' },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410]">
      <ScreenHeader
        title={t("settings")}
        subtitle="Language, theme & security"
        onBack={() => { navigate(-1); }}
      />

      <div className="p-4 space-y-5 flex-1 pb-24">
        {notice && (
          <div role="status" className="flex items-center gap-2 text-xs font-semibold px-4 py-3 rounded-2xl bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] border border-[#236B38]/25 dark:border-[#8ED799]/30">
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
        )}

        {/* App Language */}
        <section className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#BFC9BD]/50 dark:border-[#404940] flex items-center gap-2 bg-[#F1F5ED] dark:bg-[#181D18]">
            <Globe size={16} className="text-[#005223] dark:text-[#8ED799]" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">{t("app_language")}</h2>
          </div>
          <div className="p-2 grid grid-cols-1 gap-1">
            {languages.map((item) => {
              const active = isLang(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { changeLang(item.code); }}
                  className={`w-full min-h-[48px] flex items-center justify-between px-4 text-sm rounded-xl font-semibold transition-all ${
                    active
                      ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] border border-[#005223]/25 dark:border-[#8ED799]/35'
                      : 'text-[#181D18] dark:text-[#E0E4DC] border border-transparent hover:bg-[#F7FAF3] dark:hover:bg-[#272B26]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-[#ECEFE7] dark:bg-[#272B26] text-xs font-bold flex items-center justify-center">
                      {item.native}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {active && <Check size={18} strokeWidth={2.5} />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Appearance & Alerts */}
        <section className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#BFC9BD]/50 dark:border-[#404940] flex items-center gap-2 bg-[#F1F5ED] dark:bg-[#181D18]">
            <Moon size={16} className="text-[#835400] dark:text-[#FEB64D]" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">{t("appearance_alerts")}</h2>
          </div>
          <div className="divide-y divide-[#BFC9BD]/40 dark:divide-[#404940]">
            <div className="flex items-center justify-between px-4 py-3.5 min-h-[60px]">
              <div className="flex items-center gap-3 text-sm text-[#181D18] dark:text-[#E0E4DC] font-semibold">
                <span className="w-9 h-9 rounded-xl bg-[#F1F5ED] dark:bg-[#272B26] flex items-center justify-center">
                  {theme === 'dark' ? (
                    <Moon size={18} className="text-[#8ED799]" aria-hidden="true" />
                  ) : (
                    <Sun size={18} className="text-[#C4841D]" aria-hidden="true" />
                  )}
                </span>
                <span>{t("dark_mode")}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label={t("dark_mode")}
                onClick={toggleTheme}
                className={`w-12 h-7 rounded-full p-1 transition-colors ${
                  theme === 'dark' ? 'bg-[#8ED799]' : 'bg-[#BFC9BD]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full shadow-xs transition-transform ${
                    theme === 'dark' ? 'translate-x-5 bg-[#003916]' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between px-4 py-3.5 min-h-[60px] gap-3">
              <div className="flex items-center gap-3 text-sm text-[#181D18] dark:text-[#E0E4DC] font-semibold min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#F1F5ED] dark:bg-[#272B26] flex items-center justify-center shrink-0">
                  <Bell size={18} className="text-[#1A73E8] dark:text-blue-300" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block">{t("task_notifications")}</span>
                  <p className="text-xs text-[#404940] dark:text-[#BFC9BD] font-normal truncate">
                    {permission === 'denied' ? 'Blocked in browser settings' : t("task_notif_desc")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={permission === 'granted'}
                aria-label={t("task_notifications")}
                onClick={requestPermission}
                disabled={permission === 'granted' || permission === 'denied'}
                className={`w-12 h-7 rounded-full p-1 shrink-0 transition-colors disabled:cursor-not-allowed ${
                  permission === 'granted' ? 'bg-[#005223] dark:bg-[#8ED799]' : 'bg-[#BFC9BD] dark:bg-[#404940]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    permission === 'granted' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Account Security */}
        <section className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#BFC9BD]/50 dark:border-[#404940] flex items-center gap-2 bg-[#F1F5ED] dark:bg-[#181D18]">
            <Lock size={16} className="text-[#005223] dark:text-[#8ED799]" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">{t("account_security")}</h2>
          </div>
          <div className="p-4">
            {!showPasswordChange ? (
              <button
                type="button"
                onClick={() => { setShowPasswordChange(true); }}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-[#F1F5ED] dark:bg-[#272B26] hover:bg-[#ECEFE7] dark:hover:bg-[#333832] text-[#181D18] dark:text-[#E0E4DC] rounded-xl transition-colors font-semibold text-sm border border-[#BFC9BD]/70 dark:border-[#404940]"
              >
                <Key size={16} aria-hidden="true" />
                <span>{t("change_password")}</span>
              </button>
            ) : (
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <div>
                  <label htmlFor="settings-curr-pw" className="block text-xs font-semibold text-[#404940] dark:text-[#BFC9BD] mb-1">
                    {t("current_password")}
                  </label>
                  <input
                    id="settings-curr-pw"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => { setCurrentPassword(e.target.value); }}
                    className="w-full min-h-[44px] px-3 bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl outline-none focus:border-[#005223] text-sm text-[#181D18] dark:text-[#E0E4DC]"
                  />
                </div>
                <div>
                  <label htmlFor="settings-new-pw" className="block text-xs font-semibold text-[#404940] dark:text-[#BFC9BD] mb-1">
                    {t("new_password")}
                  </label>
                  <input
                    id="settings-new-pw"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => { setNewPassword(e.target.value); }}
                    className="w-full min-h-[44px] px-3 bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl outline-none focus:border-[#005223] text-sm text-[#181D18] dark:text-[#E0E4DC]"
                  />
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => { setShowPasswordChange(false); setCurrentPassword(''); setNewPassword(''); }}
                    className="flex-1 min-h-[44px] px-4 bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] rounded-xl text-sm font-semibold transition-colors"
                  >
                    {t("cancel")}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] px-4 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-xl text-sm font-semibold transition-colors"
                  >
                    {t("save_changes")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
