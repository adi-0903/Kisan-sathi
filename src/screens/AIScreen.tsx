import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Send, Mic, Sparkles, Volume2, Square, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { fetchChatResponse } from '../lib/api';
import { useSubscription } from '../lib/subscription';
import { motion } from 'motion/react';
import { PremiumModal } from '../components/PremiumModal';
import { useAuth } from '../lib/AuthContext';
import { VoiceWaveBars } from '../components/Motion3D';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface SpeechRecognitionLike {
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function AIScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isExpired } = useSubscription();
  const { user } = useAuth();

  const isConsumer = user?.role === 'consumer';
  const buildGreeting = () =>
    isConsumer
      ? `${t('greeting')}! I am Kisan GPT. How can I help you discover fresh organic farm produce, understand nutritional values, or support local Indian farmers today?`
      : `${t('greeting')}! I am Kisan GPT. How can I help you with your farm today?`;

  const [showPremiumOptions, setShowPremiumOptions] = useState(isExpired);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'greeting', role: 'model', text: buildGreeting() }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'greeting') {
        return [{ id: 'greeting', role: 'model', text: buildGreeting() }];
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.language, user?.role]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Clean up TTS and SpeechRecognition on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
    };
  }, []);

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const lang = i18n.language;
    if (lang.startsWith('hi')) utterance.lang = 'hi-IN';
    else if (lang.startsWith('pa')) utterance.lang = 'pa-IN';
    else utterance.lang = 'en-IN';

    utterance.onstart = () => {
      if (isMountedRef.current) setIsSpeaking(true);
    };
    utterance.onend = () => {
      if (isMountedRef.current) setIsSpeaking(false);
    };
    utterance.onerror = () => {
      if (isMountedRef.current) setIsSpeaking(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const handleSend = async (text: string = input, wasVoice: boolean = false) => {
    if (isExpired) {
      setShowPremiumOptions(true);
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setInlineError(null);
    const newMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, newMsg]);
    setInput('');
    setLoading(true);

    try {
      const responseText = await fetchChatResponse(trimmed, i18n.language, user?.role);
      const reply = responseText || 'I did not receive a response. Please try asking again.';
      if (!isMountedRef.current) return;
      setMessages((prev) => [...prev, { id: `m_${Date.now()}`, role: 'model', text: reply }]);
      if (wasVoice) {
        speakText(reply);
      }
    } catch {
      if (!isMountedRef.current) return;
      setMessages((prev) => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'model', text: 'Sorry, I am having trouble connecting right now. Please try again.' }
      ]);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  };

  const handleVoiceData = () => {
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setInlineError('Voice input is not supported on this browser.');
      return;
    }

    setInlineError(null);
    const recognition = new SpeechRecognition();
    recognition.lang = i18n.language.startsWith('hi')
      ? 'hi-IN'
      : i18n.language.startsWith('pa')
        ? 'pa-IN'
        : 'en-IN';
    recognitionRef.current = recognition;
    setIsListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0]?.transcript || '';
      if (!isMountedRef.current) return;
      setIsListening(false);
      recognitionRef.current = null;
      if (transcript.trim()) {
        setInput(transcript);
        void handleSend(transcript, true);
      }
    };

    recognition.onerror = () => {
      if (isMountedRef.current) {
        setIsListening(false);
        setInlineError('Could not capture voice. Please try again.');
      }
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      if (isMountedRef.current) setIsListening(false);
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
      setInlineError('Microphone could not be started.');
    }
  };

  const suggestions = isConsumer
    ? [
        'Explain benefits of organic millets?',
        'How is Vedic Cow Ghee prepared?',
        'Healthy breakfast choices from local crops?'
      ]
    : ['Wheat yellowing?', "Today's Mandi price?", 'Scheme for tractor?'];

  return (
    <div className="flex flex-col h-[100dvh] bg-[#F7FAF3] dark:bg-[#101410]">
      <header className="flex items-center justify-between p-4 pt-safe bg-white dark:bg-[#181D18] border-b border-[#BFC9BD]/60 dark:border-[#404940] shadow-xs z-10">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => { navigate(-1); }}
            aria-label="Go back"
            className="mr-3 p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] hover:bg-[#E0E4DC] dark:hover:bg-[#323631] transition-colors"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-[#005223]/10 dark:bg-[#236B38]/60 flex items-center justify-center">
              <Sparkles className="text-[#C4841D] dark:text-[#FFB956]" size={18} aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-display font-bold leading-none text-[#181D18] dark:text-[#E0E4DC]">Kisan GPT</h1>
              <p className="text-[11px] text-[#404940] dark:text-[#BFC9BD] mt-0.5">AI Farming Assistant</p>
            </div>
          </div>
        </div>
        {isSpeaking && (
          <button
            type="button"
            onClick={stopSpeaking}
            aria-label="Stop reading aloud"
            className="px-3 py-1.5 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-full text-xs font-bold flex items-center space-x-1.5"
          >
            <Square size={12} className="fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}
      </header>

      <div role="log" aria-live="polite" className="flex-1 overflow-y-auto p-4 space-y-4">
        {inlineError && (
          <div
            role="alert"
            className="flex items-center gap-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold px-3.5 py-2.5 rounded-2xl"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            <span>{inlineError}</span>
          </div>
        )}

        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl p-3.5 px-4 shadow-sm ${
                msg.role === 'user'
                  ? 'bg-gradient-to-br from-[#005223] to-[#236B38] text-white rounded-br-sm border border-[#FEB64D]/25'
                  : 'ks-depth-card text-[#181D18] dark:text-[#E0E4DC] rounded-bl-sm'
              }`}
            >
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
              {msg.role === 'model' && (
                <div className="mt-2 pt-1.5 border-t border-[#BFC9BD]/40 dark:border-[#404940] flex justify-end">
                  <button
                    type="button"
                    onClick={() => { speakText(msg.text); }}
                    aria-label="Read message aloud"
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#005223] dark:text-[#8ED799] hover:opacity-80 px-2 py-0.5 rounded-full bg-[#236B38]/8 dark:bg-[#8ED799]/10 transition-colors"
                  >
                    {isSpeaking ? <VoiceWaveBars className="h-3" /> : <Volume2 size={14} aria-hidden="true" />}
                    <span>{isSpeaking ? 'Speaking' : 'Listen'}</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        ))}

        {loading && (
          <div className="flex justify-start" aria-label="Kisan GPT is thinking">
            <div className="ks-depth-card rounded-2xl px-4 py-3.5 rounded-bl-sm flex items-center gap-2.5 text-[#005223] dark:text-[#8ED799]">
              <VoiceWaveBars active />
              <span className="text-xs font-semibold">Thinking...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="bg-white dark:bg-[#181D18] border-t border-[#BFC9BD]/60 dark:border-[#404940] p-3 pt-2 safe-area-bottom">
        <div className="flex space-x-2 overflow-x-auto no-scrollbar mb-3 pb-1">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={loading}
              onClick={() => handleSend(s, false)}
              className="whitespace-nowrap bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-medium px-3 py-1.5 rounded-full border border-gray-200 dark:border-gray-700 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-center space-x-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={handleVoiceData}
            aria-label={isListening ? 'Stop voice input' : 'Speak to ask'}
            aria-pressed={isListening}
            className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center transition-colors ${
              isListening
                ? 'bg-[#C4841D] text-white ring-4 ring-[#FEB64D]/40'
                : 'bg-[#F1F5ED] dark:bg-[#272B26] text-[#005223] dark:text-[#8ED799]'
            }`}
          >
            {isListening ? <VoiceWaveBars active className="h-4" /> : <Mic size={20} aria-hidden="true" />}
          </motion.button>
          <input
            type="text"
            aria-label="Ask Kisan GPT"
            value={input}
            onChange={(e) => { setInput(e.target.value); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSend(input, false);
              }
            }}
            placeholder={t('ask_ai_placeholder')}
            className="flex-1 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 rounded-full px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
          <button
            type="button"
            onClick={() => { void handleSend(input, false); }}
            disabled={!input.trim() || loading}
            aria-label="Send message"
            className="p-3 bg-primary hover:bg-primary-dark text-primary-foreground rounded-full shrink-0 disabled:opacity-50 transition-colors"
          >
            <Send size={20} className="ml-0.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <PremiumModal
        isOpen={showPremiumOptions}
        onClose={() => { setShowPremiumOptions(false); }}
        message="Your 30-day free trial has expired. Upgrade to keep using Kisan GPT."
      />
    </div>
  );
}
