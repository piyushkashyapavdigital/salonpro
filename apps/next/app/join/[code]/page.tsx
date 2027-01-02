'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, Copy, Download, MapPin, Scissors, Smartphone } from 'lucide-react';

type SalonInfo = { name: string; address: string };

export default function JoinSalonPage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? '').toUpperCase();
  const [salon, setSalon] = useState<SalonInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    setError(null);
    fetch(`/api/catalog/lookup/${encodeURIComponent(code)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error?.message ?? 'This salon code is not valid.');
        return body as { salon?: SalonInfo };
      })
      .then((body) => {
        if (!cancelled) setSalon(body.salon ?? null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'This salon code is not valid.');
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const appLink = `salonpro://join/${code}`;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard may be blocked in some browsers; the code is visible on screen */
    }
  };

  return (
    <main className="min-h-screen bg-background px-5 py-10 sm:px-8 sm:py-16">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center gap-2 font-display text-xl font-medium tracking-[-0.02em] text-foreground">
          <span className="flex size-8 items-center justify-center rounded-lg bg-ink text-canvas">
            <Scissors className="h-4 w-4" />
          </span>
          SalonPro
        </div>

        <div className="mt-8 rounded-2xl border border-line bg-card p-6 shadow-sm sm:p-7">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">You are invited to join</p>
          {salon ? (
            <>
              <h1 className="mt-2 font-display text-3xl font-medium leading-tight tracking-[-0.03em] text-foreground">
                {salon.name}
              </h1>
              <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-ink-soft">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{salon.address}</span>
              </p>
            </>
          ) : error ? (
            <h1 className="mt-2 font-display text-3xl font-medium leading-tight tracking-[-0.03em] text-foreground">
              Salon code not found
            </h1>
          ) : (
            <div className="mt-3 h-9 w-2/3 animate-pulse rounded-lg bg-secondary" />
          )}

          {error ? (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
              {error} Ask the salon for their latest QR code.
            </p>
          ) : null}

          <div className="mt-6 rounded-xl border border-line bg-background p-4 text-center">
            <p className="text-xs font-medium text-muted-foreground">Salon code</p>
            <p className="mt-1 font-display text-3xl font-medium tracking-[0.3em] text-foreground">{code}</p>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy code'}
            </button>
          </div>

          <a
            href={appLink}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            <Smartphone className="h-4 w-4" />
            Open in SalonPro app
          </a>
          <a
            href="https://github.com/piyushkashyapavdigital/salonpro/releases/latest"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-line px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <Download className="h-4 w-4" />
            Download the app
          </a>

          <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
            <li>Install SalonPro from the download link above.</li>
            <li>Open the app and choose “Join a salon”.</li>
            <li className="font-medium text-foreground">Enter this salon code and your mobile number.</li>
          </ol>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            If SalonPro is already installed, “Open in SalonPro app” fills in the code for you. Sign in later with your
            mobile number and the salon PIN.
          </p>
        </div>
      </div>
    </main>
  );
}
