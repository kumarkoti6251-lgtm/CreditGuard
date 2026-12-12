export default function LoadingSpinner({ label = 'Loading data...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-[#6E5850]" role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 rounded-full border-2 border-[#E5D8C5] border-t-[#7A1F2B] animate-spin" />
        <span className="text-sm font-medium">{label}</span>
      </div>
    </div>
  );
}
