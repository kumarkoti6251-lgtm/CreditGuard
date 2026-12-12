import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

interface ToastBannerProps {
  tone: 'success' | 'error' | 'info';
  message: string;
  onDismiss?: () => void;
}

export default function ToastBanner({ tone, message, onDismiss }: ToastBannerProps) {
  const styles =
    tone === 'success'
      ? 'bg-[#ECFDF3] border-[#BBE7CE] text-[#115E3A]'
      : tone === 'error'
      ? 'bg-[#FEF3F2] border-[#F6C8C5] text-[#8E1C14]'
      : 'bg-[#FEF6E6] border-[#F2D59B] text-[#7D4D0B]';

  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`cg-fade-in px-4 py-3 rounded-xl border text-xs font-medium flex items-start justify-between gap-3 ${styles}`}
    >
      <div className="flex items-start gap-2.5 leading-relaxed">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-0.5 opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
