import { ArrowRight, Check, Mic, ShieldCheck, Users } from 'lucide-react';
import { PLAN_SPECS, type PlanTier } from '../types';
import { PWAInstallButton } from './PWAControls';
import heroImage from '../assets/images/hero_homestead_coop_1797787265841.jpg';
import flockImage from '../assets/images/heritage_flock_pasture_1797787263102.jpg';

export function AuthLanding({
  onSignIn,
  signingIn,
  authError,
}: {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string;
}) {
  const tiers: PlanTier[] = ['free', 'plus', 'pro'];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: 3 zones, single-line */}
      <header className="w-full bg-white border-b border-[#E2E8F0] pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#top" className="text-lg sm:text-xl font-bold font-display tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
            Feathers and Fluff
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a href="#features" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Operations
            </a>
            <a href="#lineage" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Family Tree
            </a>
            <a href="#workers" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Family Access
            </a>
            <a href="#plans" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Plans
            </a>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-sm text-[#006045] font-medium">
                Multi-coop poultry &amp; flock management
              </p>
              <h1 className="text-4xl lg:text-5xl font-bold font-display tracking-tight text-[#0F172A] leading-[1.1] [text-wrap:balance]">
                Every coop, bird, basket, and feed silo in one ledger
              </h1>
              <p className="text-base text-[#475569] leading-relaxed max-w-xl">
                Track daily eggs, meat harvests, feed levels with browser alerts while the app is open, recurring maintenance, and multi-generation chicken pedigrees. Invite family members as coop workers while keeping final verification and delete control with the owner.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-medium bg-[#006045] text-white rounded-xl hover:bg-[#007A55] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer active:scale-[0.98]"
                >
                  Continue with Google
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="min-w-[140px]">
                  <PWAInstallButton compact />
                </div>
                <a
                  href="#plans"
                  className="px-3 py-3 text-sm font-medium text-[#0F172A] hover:text-[#006045] transition-colors whitespace-nowrap"
                >
                  Compare plans
                </a>
              </div>
              {authError && (
                <p className="text-sm text-[#B91C1C]" role="alert">
                  {authError}
                </p>
              )}
            </div>

            <div className="lg:col-span-6 min-h-[280px] rounded-xl overflow-hidden bg-[#E2E8F0]">
              <img
                src={heroImage}
                alt="Timber chicken coop on green pasture at sunrise"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Capabilities strip */}
        <section id="features" className="bg-white border-y border-[#E2E8F0] py-14">
          <div className="max-w-6xl mx-auto px-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div className="space-y-2">
                <h2 className="text-lg font-semibold font-display text-[#0F172A]">Eggs, Meat &amp; Feed</h2>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Separate layer tractors, broiler houses, and breeding pens. Record daily baskets, dressed meat yields with withdrawal checks, and feed burn with low-stock browser alerts.
                </p>
              </div>
              <div id="lineage" className="space-y-2">
                <h2 className="text-lg font-semibold font-display text-[#0F172A]">Named Flock &amp; Lineage</h2>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Name every bird, record leg-band IDs and weights, and inspect interactive multi-generation sire, dam, grandparent, and progeny family trees.
                </p>
              </div>
              <div id="workers" className="space-y-2">
                <h2 className="text-lg font-semibold font-display text-[#0F172A]">Voice &amp; Family Verification</h2>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Log chores hands-free with voice commands in the barn. Workers enter updates as pending records until the coop owner verifies or removes them.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Secondary Feature Split */}
        <section className="max-w-6xl mx-auto px-6 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 min-h-[260px] rounded-xl overflow-hidden bg-[#E2E8F0]">
              <img
                src={flockImage}
                alt="Heritage hens foraging beside mobile wooden coop"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <h2 className="text-2xl lg:text-3xl font-bold font-display text-[#0F172A] [text-wrap:balance]">
                Built for real family chores, not cluttered spreadsheets
              </h2>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#006045] shrink-0 mt-0.5" />
                  <p className="text-sm text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Owner-locked verification:</span> Family members signed in with Google can submit eggs, feed refills, harvests, and completed tasks as pending entries—only the farm owner can verify them permanent or delete records.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Mic className="w-5 h-5 text-[#006045] shrink-0 mt-0.5" />
                  <p className="text-sm text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Hands-free barn mode:</span> Say &ldquo;Log 12 eggs from Layer Tractor&rdquo; or &ldquo;Refill 50 pounds feed&rdquo; while carrying buckets.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Users className="w-5 h-5 text-[#006045] shrink-0 mt-0.5" />
                  <p className="text-sm text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Portable data exports:</span> Download CSV spreadsheets or a JSON export of synced farm records.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Subscription Plans */}
        <section id="plans" className="bg-white border-t border-[#E2E8F0] py-14">
          <div className="max-w-6xl mx-auto px-6 space-y-8">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-2xl lg:text-3xl font-bold font-display text-[#0F172A]">Simple farm plans</h2>
              <p className="text-sm text-[#475569]">
                Start free. Paid subscriptions will be available when billing is ready.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {tiers.map((tierId) => {
                const spec = PLAN_SPECS[tierId];
                const featured = tierId === 'plus';
                return (
                  <div
                    key={tierId}
                    className={`rounded-xl p-6 flex flex-col justify-between gap-6 border ${
                      featured ? 'border-[#006045] bg-[#F7FEF9]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="space-y-4">
                      <div>
                        <p className="text-xs text-[#475569]">{spec.tagline}</p>
                        <h3 className="text-xl font-bold font-display text-[#0F172A] mt-0.5">{spec.name}</h3>
                      </div>
                      <p className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
                        ${spec.priceMonthly.toFixed(spec.priceMonthly === 0 ? 0 : 2)}
                        <span className="text-sm font-sans font-normal text-[#475569]"> / month</span>
                      </p>
                      <div className="text-xs text-[#475569] flex items-center gap-2 border-t border-[#E2E8F0] pt-3">
                        <span className="font-medium text-[#0F172A]">{spec.birdLimitLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#0F172A]">{spec.workerLimitLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{spec.adsRemoved ? 'Ad-free' : 'Ad-supported'}</span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-[#475569]">
                        {spec.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-[#006045] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={onSignIn}
                      disabled={signingIn || tierId !== 'free'}
                      className={`w-full py-2.5 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                        featured
                          ? 'bg-[#006045] text-white hover:bg-[#007A55]'
                          : 'bg-[#F8FAFC] text-[#0F172A] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {tierId === 'free' ? 'Get started with Google' : 'Paid plan coming soon'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-6 pb-safe">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#475569]">
          <span>Feathers and Fluff — Poultry &amp; Rabbit Manager</span>
          <span>Google Sign-In · Cloud Firestore Sync · Installable PWA</span>
        </div>
      </footer>
    </div>
  );
}
