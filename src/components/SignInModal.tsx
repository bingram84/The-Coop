import { Lock, LogIn, X } from 'lucide-react';

export function SignInPromptModal({
  open,
  actionLabel,
  signingIn,
  authError,
  onSignIn,
  onClose,
}: {
  open: boolean;
  actionLabel: string;
  signingIn: boolean;
  authError: string;
  onSignIn: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in required"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8F0] p-6 pb-safe sm:pb-6 space-y-5 shadow-xl">
        <div className="w-10 h-1.5 bg-[#CBD5E1] rounded-full mx-auto -mt-2 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#006045] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold font-display text-[#0F172A]">Sign in to save changes</h3>
              <p className="text-xs text-[#475569]">Read-only preview mode</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center text-[#475569] hover:text-[#0F172A] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#475569] leading-relaxed">
          You can browse every screen, graph, and family tree in preview mode. To{' '}
          <strong className="text-[#0F172A]">{actionLabel || 'save changes'}</strong>, track your own flock across devices, invite family workers, and keep your ad tier synced, sign in with your Google account.
        </p>

        {authError && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {authError}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#006045] text-white rounded-xl hover:bg-[#007A55] disabled:opacity-60 active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-xl cursor-pointer"
          >
            Keep Browsing
          </button>
        </div>
      </div>
    </div>
  );
}
