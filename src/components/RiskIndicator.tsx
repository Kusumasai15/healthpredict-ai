import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { RiskCategory } from '../ml/types';

interface RiskIndicatorProps {
  category: RiskCategory;
  size?: 'sm' | 'lg';
}

export function RiskIndicator({ category, size = 'sm' }: RiskIndicatorProps) {
  const config =
    category === 'Low Risk'
      ? {
          icon: CheckCircle2,
          textColor: 'text-emerald-700 dark:text-emerald-400',
          bg: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
        }
      : category === 'Moderate Risk'
        ? {
            icon: Info,
            textColor: 'text-amber-700 dark:text-amber-400',
            bg: 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
          }
        : {
            icon: AlertTriangle,
            textColor: 'text-rose-700 dark:text-rose-400',
            bg: 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800',
          };

  const Icon = config.icon;

  if (size === 'lg') {
    return (
      <div
        className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border ${config.bg} ${config.textColor}`}
      >
        <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span className="font-semibold text-base whitespace-nowrap">{category}</span>
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium text-sm ${config.textColor} whitespace-nowrap`}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{category}</span>
    </span>
  );
}
