import type { TicketTier } from '../types';

interface Props {
  tiers: TicketTier[];
  selectedTierId: string;
  onSelectTier: (tierId: string) => void;
}

export function TicketCatalog({ tiers, selectedTierId, onSelectTier }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {tiers.map((tier) => {
        const isSoldOut = tier.availableQuantity === 0;
        const isSelected = tier.id === selectedTierId;
        const pctRemaining = Math.round(
          (tier.availableQuantity / tier.totalQuantity) * 100
        );

        return (
          <div
            key={tier.id}
            onClick={() => !isSoldOut && onSelectTier(tier.id)}
            className={`rounded-xl border-2 p-5 transition-all ${
              isSoldOut
                ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                : isSelected
                  ? 'cursor-pointer border-blue-600 bg-blue-50/60 shadow-sm'
                  : 'cursor-pointer border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {tier.name}
              </h3>
              <span className="text-lg font-bold text-blue-700">
                ${tier.priceUsd} USD
              </span>
            </div>

            <div className="mb-2 text-sm text-slate-600">
              <strong className="text-slate-900">{tier.availableQuantity}</strong> /{' '}
              {tier.totalQuantity} available
            </div>

            <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${pctRemaining}%` }}
              />
            </div>

            <button
              type="button"
              disabled={isSoldOut}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTier(tier.id);
              }}
              className={`w-full rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                isSoldOut
                  ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                  : isSelected
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isSoldOut ? 'Sold Out' : isSelected ? 'Selected' : 'Select Tier'}
            </button>
          </div>
        );
      })}
    </div>
  );
}