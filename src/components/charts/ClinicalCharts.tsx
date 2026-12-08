import { useState } from 'react';
import type {
  CalibrationBin,
  ModelEvaluation,
  RiskCategory,
  ShapFeatureAttribution,
} from '../../ml/types';

interface ShapChartProps {
  attributions: ShapFeatureAttribution[];
  maxItems?: number;
}

export function ShapWaterfallChart({ attributions, maxItems = 10 }: ShapChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safeAttributions = Array.isArray(attributions) ? attributions : [];
  const items = safeAttributions.slice(0, maxItems);
  const maxAbs = Math.max(
    1,
    ...items.map((a) => Math.abs(a.probabilityImpactPct))
  );

  return (
    <div className="space-y-2.5" data-testid="shap-chart">
      <div className="flex items-center justify-between text-xs text-[#625B73] dark:text-slate-400 pb-1 border-b border-[#E7E2F0] dark:border-slate-800">
        <span>Feature &amp; Measured Input</span>
        <span>SHAP Probability Shift (pp)</span>
      </div>

      {items.map((item, idx) => {
        const pct = item.probabilityImpactPct;
        const barWidthPct = Math.min(100, (Math.abs(pct) / maxAbs) * 100);
        const isPositive = pct > 0;
        const isNeutral = Math.abs(pct) < 0.05;
        const isHovered = hoveredIdx === idx;

        return (
          <div
            key={item.feature}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className={`rounded-lg px-2.5 py-2 transition-colors ${
              isHovered ? 'bg-[#F0ECF9] dark:bg-slate-800/70' : 'bg-transparent'
            }`}
          >
            <div className="flex items-center justify-between gap-4 text-sm">
              <div className="min-w-0 flex items-baseline gap-2">
                <span className="font-medium text-[#342C50] dark:text-slate-200 truncate">
                  {item.label}
                </span>
                <span className="font-mono text-xs text-[#625B73] dark:text-slate-400 tabular-nums shrink-0">
                  {item.rawValue} {item.unit}
                </span>
              </div>
              <span
                className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                  isNeutral
                    ? 'text-[#625B73] dark:text-slate-400'
                    : isPositive
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-teal-700 dark:text-teal-400'
                }`}
              >
                {pct >= 0 ? '+' : ''}
                {pct.toFixed(1)} pp
              </span>
            </div>

            <div className="mt-1.5 grid grid-cols-2 items-center gap-0.5 h-2.5">
              <div className="flex justify-end h-full bg-[#E9E3F8]/70 dark:bg-slate-800 rounded-l-sm overflow-hidden">
                {!isPositive && !isNeutral && (
                  <div
                    className="h-full bg-teal-600 dark:bg-teal-500 transition-all duration-200"
                    style={{ width: `${barWidthPct}%` }}
                  />
                )}
              </div>
              <div className="flex justify-start h-full bg-[#E9E3F8]/70 dark:bg-slate-800 rounded-r-sm overflow-hidden">
                {isPositive && !isNeutral && (
                  <div
                    className="h-full bg-rose-600 dark:bg-rose-500 transition-all duration-200"
                    style={{ width: `${barWidthPct}%` }}
                  />
                )}
              </div>
            </div>

            {isHovered && (
              <p className="mt-1.5 text-xs text-[#625B73] dark:text-slate-300 leading-relaxed">
                {item.plainExplanation}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex items-center justify-between pt-2 border-t border-[#E7E2F0] dark:border-slate-800 text-xs text-[#625B73] dark:text-slate-400">
        <span className="text-teal-700 dark:text-teal-400 font-medium">Decreases Risk (Teal)</span>
        <span className="text-rose-700 dark:text-rose-400 font-medium">Increases Risk (Crimson)</span>
      </div>
    </div>
  );
}

interface RiskDistributionProps {
  data: { category: RiskCategory; count: number }[];
}

export function RiskDistributionChart({ data }: RiskDistributionProps) {
  const safeData = Array.isArray(data) ? data : [];
  const total = safeData.reduce((sum, d) => sum + d.count, 0);

  const colorMap: Record<RiskCategory, string> = {
    'Low Risk': 'bg-emerald-600 dark:bg-emerald-500',
    'Moderate Risk': 'bg-amber-500 dark:bg-amber-400',
    'High Risk': 'bg-rose-600 dark:bg-rose-500',
  };

  return (
    <div className="space-y-4" data-testid="risk-distribution-chart">
      {safeData.map((item) => {
        const share = total > 0 ? (item.count / total) * 100 : 0;
        return (
          <div key={item.category} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-[#342C50] dark:text-slate-300">{item.category}</span>
              <span className="font-mono text-xs text-[#625B73] dark:text-slate-400 tabular-nums">
                {item.count} ({share.toFixed(0)}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-sm bg-[#E9E3F8]/70 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full ${colorMap[item.category]} transition-all duration-300`}
                style={{ width: `${Math.max(item.count > 0 ? 4 : 0, share)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface RocChartProps {
  evaluations: ModelEvaluation[];
}

const ALG_THEME: Record<
  string,
  { strokeClass: string; fillClass: string; swatchClass: string; dash?: string }
> = {
  logistic_regression: {
    strokeClass: 'stroke-blue-600 dark:stroke-teal-400',
    fillClass: 'fill-blue-600 dark:fill-teal-400',
    swatchClass: 'bg-blue-600 dark:bg-teal-400',
  },
  random_forest: {
    strokeClass: 'stroke-[#7661B5] dark:stroke-blue-400',
    fillClass: 'fill-[#7661B5] dark:fill-blue-400',
    swatchClass: 'bg-[#7661B5] dark:bg-blue-400',
  },
  gradient_boosting: {
    strokeClass: 'stroke-[#342C50] dark:stroke-amber-400',
    fillClass: 'fill-[#342C50] dark:fill-amber-400',
    swatchClass: 'bg-[#342C50] dark:bg-amber-400',
    dash: '5 3',
  },
};

export function RocCurveChart({ evaluations }: RocChartProps) {
  const width = 420;
  const height = 270;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (fpr: number) => padL + fpr * plotW;
  const toY = (tpr: number) => padT + (1 - tpr) * plotH;

  return (
    <div className="space-y-3" data-testid="roc-curve-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label="Receiver Operating Characteristic ROC curve comparing evaluated algorithms"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <g key={tick}>
            <line
              x1={padL}
              y1={toY(tick)}
              x2={width - padR}
              y2={toY(tick)}
              className="stroke-[#E7E2F0] dark:stroke-slate-700"
              strokeWidth={1}
            />
            <line
              x1={toX(tick)}
              y1={padT}
              x2={toX(tick)}
              y2={height - padB}
              className="stroke-[#E7E2F0] dark:stroke-slate-700"
              strokeWidth={1}
            />
            <text
              x={padL - 8}
              y={toY(tick) + 4}
              textAnchor="end"
              className="fill-[#625B73] dark:fill-slate-400 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
            <text
              x={toX(tick)}
              y={height - padB + 14}
              textAnchor="middle"
              className="fill-[#625B73] dark:fill-slate-400 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          className="stroke-[#B9B0CE] dark:stroke-slate-500"
          strokeDasharray="4 4"
          strokeWidth={1.2}
        />

        {(Array.isArray(evaluations) ? evaluations : []).map((ev) => {
          const pts = [...(Array.isArray(ev.rocCurve) ? ev.rocCurve : [])].sort((a, b) => a.fpr - b.fpr);
          const d = pts
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.fpr).toFixed(1)} ${toY(p.tpr).toFixed(1)}`)
            .join(' ');
          const theme = ALG_THEME[ev.algorithm] ?? ALG_THEME.random_forest;
          return (
            <path
              key={ev.algorithm}
              d={d}
              fill="none"
              className={theme.strokeClass}
              strokeWidth={ev.isSelected ? 2.5 : 1.75}
              strokeDasharray={theme.dash}
            />
          );
        })}

        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-[#625B73] dark:fill-slate-400 text-[11px]"
        >
          False Positive Rate (1 - Specificity)
        </text>
        <text
          x={12}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${padT + plotH / 2})`}
          className="fill-[#625B73] dark:fill-slate-400 text-[11px]"
        >
          True Positive Rate
        </text>
      </svg>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#625B73] dark:text-slate-300">
        {(Array.isArray(evaluations) ? evaluations : []).map((ev) => {
          const theme = ALG_THEME[ev.algorithm] ?? ALG_THEME.random_forest;
          return (
            <span key={ev.algorithm} className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span className={`inline-block w-4 h-0.5 ${theme.swatchClass}`} />
              <span>
                {ev.algorithmName} (AUC {Number(ev.rocAuc ?? 0).toFixed(3)})
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

interface CalibrationChartProps {
  evaluations: ModelEvaluation[];
}

export function CalibrationCurveChart({ evaluations }: CalibrationChartProps) {
  const width = 420;
  const height = 270;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (p: number) => padL + p * plotW;
  const toY = (obs: number) => padT + (1 - obs) * plotH;

  return (
    <div className="space-y-3" data-testid="calibration-curve-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label="Probability calibration reliability curve"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <g key={tick}>
            <line
              x1={padL}
              y1={toY(tick)}
              x2={width - padR}
              y2={toY(tick)}
              className="stroke-[#E7E2F0] dark:stroke-slate-700"
              strokeWidth={1}
            />
            <line
              x1={toX(tick)}
              y1={padT}
              x2={toX(tick)}
              y2={height - padB}
              className="stroke-[#E7E2F0] dark:stroke-slate-700"
              strokeWidth={1}
            />
            <text
              x={padL - 8}
              y={toY(tick) + 4}
              textAnchor="end"
              className="fill-[#625B73] dark:fill-slate-400 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
            <text
              x={toX(tick)}
              y={height - padB + 14}
              textAnchor="middle"
              className="fill-[#625B73] dark:fill-slate-400 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          className="stroke-[#B9B0CE] dark:stroke-slate-500"
          strokeDasharray="4 4"
          strokeWidth={1.2}
        />

        {(Array.isArray(evaluations) ? evaluations : []).map((ev) => {
          const bins = (Array.isArray(ev.calibrationCurve) ? ev.calibrationCurve : []).filter(
            (b: CalibrationBin) => b.count > 0
          );
          if (bins.length === 0) return null;
          const d = bins
            .map(
              (b, i) =>
                `${i === 0 ? 'M' : 'L'} ${toX(b.meanPredicted).toFixed(1)} ${toY(b.observedPositiveRate).toFixed(1)}`
            )
            .join(' ');
          const theme = ALG_THEME[ev.algorithm] ?? ALG_THEME.random_forest;

          return (
            <g key={ev.algorithm}>
              <path
                d={d}
                fill="none"
                className={theme.strokeClass}
                strokeWidth={ev.isSelected ? 2.5 : 1.75}
                strokeDasharray={theme.dash}
              />
              {bins.map((b, idx) => (
                <circle
                  key={idx}
                  cx={toX(b.meanPredicted)}
                  cy={toY(b.observedPositiveRate)}
                  r={3.5}
                  className={theme.fillClass}
                />
              ))}
            </g>
          );
        })}

        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-[#625B73] dark:fill-slate-400 text-[11px]"
        >
          Mean Predicted Probability
        </text>
        <text
          x={12}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${padT + plotH / 2})`}
          className="fill-[#625B73] dark:fill-slate-400 text-[11px]"
        >
          Observed Positive Fraction
        </text>
      </svg>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#625B73] dark:text-slate-300">
        {(Array.isArray(evaluations) ? evaluations : []).map((ev) => {
          const theme = ALG_THEME[ev.algorithm] ?? ALG_THEME.random_forest;
          return (
            <span key={ev.algorithm} className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span className={`inline-block w-4 h-0.5 ${theme.swatchClass}`} />
              <span>
                {ev.algorithmName} (Brier {Number(ev.brierScore ?? 0).toFixed(3)})
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
