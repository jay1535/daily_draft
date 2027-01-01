
"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type TurnstileAPI = {
  render: (
    element: HTMLElement,
    options: Record<string, unknown>,
  ) => string;

  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileAPI;
  }
}

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export function HumanCheck({
  onToken,
}: {
  onToken: (token: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  onTokenRef.current = onToken;

  useEffect(() => {
    if (!siteKey || !ready || !box.current || !window.turnstile) {
      return;
    }

    try {
      widgetId.current = window.turnstile.render(box.current, {
        sitekey: siteKey,
        theme: "auto",
        size: "normal",

        callback: (token: string) => {
          setError("");
          onTokenRef.current(token);
        },

        "expired-callback": () => {
          onTokenRef.current("");
        },

        "error-callback": () => {
          onTokenRef.current("");
          setError("Verification failed. Please try again.");
        },
      });
    } catch {
      setError("Unable to load human verification.");
    }

    return () => {
      if (widgetId.current && window.turnstile) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, [ready]);

  if (!siteKey) {
    return (
      <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
        CAPTCHA is not configured. Add
        NEXT_PUBLIC_TURNSTILE_SITE_KEY to your environment variables.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        Verify you are human
      </p>

      <Script
        id="cloudflare-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() => {
          setError("Could not load Cloudflare verification. Check your connection.");
          onTokenRef.current("");
        }}
      />

      <div
        ref={box}
        className="min-h-[65px]"
      />

      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
