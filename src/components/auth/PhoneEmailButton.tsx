import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

declare global {
  interface Window {
    phoneEmailListener?: (userObj: { user_json_url?: string }) => void;
  }
}

interface PhoneEmailButtonProps {
  clientId: string;
  expectedPhone?: string;
  onVerified: (verifiedPhone: string) => void;
  onError: (message: string) => void;
}

export function PhoneEmailButton({
  clientId,
  expectedPhone,
  onVerified,
  onError,
}: PhoneEmailButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [verifying, setVerifying] = useState(false);

  // Keep latest callbacks/props in refs so the global listener never goes stale
  const onVerifiedRef = useRef(onVerified);
  const onErrorRef = useRef(onError);
  const expectedPhoneRef = useRef(expectedPhone);

  onVerifiedRef.current = onVerified;
  onErrorRef.current = onError;
  expectedPhoneRef.current = expectedPhone;

  useEffect(() => {
    window.phoneEmailListener = async (userObj) => {
      const userJsonUrl = userObj?.user_json_url;
      if (!userJsonUrl) {
        onErrorRef.current('Phone verification did not return a valid token.');
        return;
      }

      setVerifying(true);
      try {
        const res = await fetch('/api/otp/verify-phone-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userJsonUrl,
            expectedPhone: expectedPhoneRef.current,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Phone verification failed.');
        }
        onVerifiedRef.current(data.verifiedPhone || expectedPhoneRef.current || '');
      } catch (err: any) {
        onErrorRef.current(err?.message || 'Could not verify phone number.');
      } finally {
        setVerifying(false);
      }
    };

    const existing = containerRef.current;
    if (existing) {
      // Remove any previous injected script to ensure the button initializes cleanly
      const oldScript = existing.querySelector('script[data-phone-email]');
      if (oldScript) oldScript.remove();

      const script = document.createElement('script');
      script.src = 'https://www.phone.email/sign_in_button_v1.js';
      script.async = true;
      script.setAttribute('data-phone-email', 'true');
      existing.appendChild(script);
    }

    return () => {
      delete window.phoneEmailListener;
    };
  }, [clientId]);

  return (
    <div className="flex flex-col items-center gap-1.5 w-full">
      {verifying && (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0C6B43]">
          <Loader2 size={13} className="animate-spin" />
          <span>Confirming phone verification...</span>
        </div>
      )}
      <div
        ref={containerRef}
        className="pe_signin_button w-full flex justify-center"
        data-client-id={clientId}
      />
    </div>
  );
}
