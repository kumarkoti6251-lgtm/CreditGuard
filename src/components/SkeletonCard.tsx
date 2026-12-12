export function KpiSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Loading metrics">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="cg-card p-5 space-y-3 animate-pulse">
          <div className="h-3 w-24 rounded-md bg-[#EFE6D8]" />
          <div className="h-7 w-28 rounded-md bg-[#E7DAC7]" />
          <div className="h-3 w-36 rounded-md bg-[#F3ECE0]" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="cg-card overflow-hidden animate-pulse" aria-label="Loading table rows">
      <div className="p-5 border-b border-[#EAE0D2] flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-44 rounded-md bg-[#E7DAC7]" />
          <div className="h-3 w-64 rounded-md bg-[#F3ECE0]" />
        </div>
        <div className="h-8 w-48 rounded-lg bg-[#F3ECE0]" />
      </div>
      <div className="divide-y divide-[#F0E7DA]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-36 rounded-md bg-[#E7DAC7]" />
              <div className="h-2.5 w-24 rounded-md bg-[#F3ECE0]" />
            </div>
            <div className="h-3 w-28 rounded-md bg-[#F3ECE0] hidden sm:block" />
            <div className="h-3 w-20 rounded-md bg-[#EFE6D8]" />
            <div className="h-3 w-16 rounded-md bg-[#E7DAC7]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AssessmentSkeleton() {
  return (
    <div className="cg-card p-6 space-y-6 animate-pulse" aria-label="Scoring borrower">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-3 w-32 rounded-md bg-[#F3ECE0]" />
          <div className="h-5 w-48 rounded-md bg-[#E7DAC7]" />
        </div>
        <div className="h-8 w-28 rounded-lg bg-[#EFE6D8]" />
      </div>
      <div className="flex justify-center py-4">
        <div className="w-56 h-28 rounded-t-full bg-[#F3ECE0]" />
      </div>
      <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#EAE0D2]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 w-20 rounded-md bg-[#F3ECE0]" />
            <div className="h-5 w-24 rounded-md bg-[#E7DAC7]" />
          </div>
        ))}
      </div>
    </div>
  );
}
