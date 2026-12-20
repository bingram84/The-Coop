import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { PlanTier } from '../types';

const BANNER_ADS = [
  {
    sponsor: 'Tractor & Feed Supply',
    headline: 'Organic 16% Layer Pellets — Save $4/bag on 4+ bag homestead orders.',
    cta: 'View Plans to Remove Ads',
  },
  {
    sponsor: 'PastureMesh Fencing',
    headline: 'Solar poultry netting kits built for predator-safe mobile tractors.',
    cta: 'Upgrade Ad-Free',
  },
  {
    sponsor: 'Heritage Hatchery',
    headline: 'Spring chick pre-orders open for Olive Eggers, Marans & Barred Rocks.',
    cta: 'Go Ad-Free ($9.99/mo)',
  },
];

export function TopBannerAd({ plan, onUpgradeClick }: { plan: PlanTier; onUpgradeClick: () => void }) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setIdx((n) => (n + 1) % BANNER_ADS.length), 15000);
    return () => window.clearInterval(timer);
  }, []);

  if (plan !== 'free') return null;
  const ad = BANNER_ADS[idx];

  return (
    <div className="w-full bg-[#0F172A] text-white px-3 sm:px-4 py-1 flex items-center justify-between gap-3 text-[11px] leading-tight shrink-0">
      <div className="flex items-center gap-1.5 min-w-0 truncate">
        <span className="font-mono text-[10px] tracking-wider uppercase text-white/60 shrink-0">Ad</span>
        <span className="text-white/50 shrink-0">·</span>
        <span className="font-medium text-white/90 truncate">{ad.sponsor}:</span>
        <span className="text-white/80 truncate hidden sm:inline">{ad.headline}</span>
      </div>
      <button
        type="button"
        onClick={onUpgradeClick}
        className="text-white/90 hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer py-0.5"
      >
        {ad.cta}
      </button>
    </div>
  );
}

export function InterstitialAdModal({
  open,
  countToday,
  maxPerDay,
  onClose,
  onUpgrade,
}: {
  open: boolean;
  countToday: number;
  maxPerDay: number;
  onClose: () => void;
  onUpgrade: () => void;
}) {
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!open) return;
    setCountdown(3);
    const interval = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Advertisement"
    >
      <div className="max-w-lg w-full bg-white rounded-t-3xl sm:rounded-xl overflow-hidden border border-[#E2E8F0] pb-safe">
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
          <div className="flex items-center gap-2">
            <span className="font-mono uppercase tracking-wider">Sponsored</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {countToday} / {maxPerDay} today
            </span>
          </div>
          <button
            type="button"
            disabled={countdown > 0}
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
          >
            {countdown > 0 ? (
              <span className="tabular-nums">Close in {countdown}s</span>
            ) : (
              <>
                <X className="w-3.5 h-3.5" />
                Continue
              </>
            )}
          </button>
        </div>

        <div className="relative h-40 sm:h-44 bg-[#0F172A]">
          <img
            src="/src/assets/images/fresh_eggs_basket_1797787264453.jpg"
            alt="Fresh pasture eggs"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-5">
            <p className="text-xs text-white/80">The Coop Free Plan Sponsor</p>
            <h3 className="text-xl font-semibold text-white font-display leading-snug">
              Keep your flock productive without interruptions
            </h3>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#475569] leading-relaxed">
            Starter displays a top banner and up to {maxPerDay} brief interstitials per day (spaced at least 3 minutes apart). Upgrade to <strong className="text-[#0F172A]">Homestead Plus ($9.99/mo)</strong> to remove all ads, invite 2 coop workers, and track up to 100 birds.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={countdown > 0}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Stay on Starter
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onUpgrade();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#166534] text-white rounded-lg hover:bg-[#14532D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              Remove Ads — $9.99/mo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
