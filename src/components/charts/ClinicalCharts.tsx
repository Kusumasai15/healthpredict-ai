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
  const items = attributions.slice(0, maxItems);
  const maxAbs = Math.max(
    1,
    ...items.map((a) => Math.abs(a.probabilityImpactPct))
  );

  return (
    <div className="space-y-2.5" data-testid="shap-chart">
      <div className="flex items-center justify-between text-xs text-slate-500 pb-1 border-b border-slate-200">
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
              isHovered ? 'bg-slate-50' : 'bg-transparent'
            }`}
          >
            <div className="flex items-center justify-between gap-4 text-sm">
              <div className="min-w-0 flex items-baseline gap-2">
                <span className="font-medium text-slate-800 truncate">
                  {item.label}
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                  {item.rawValue} {item.unit}
                </span>
              </div>
              <span
                className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                  isNeutral
                    ? 'text-slate-500'
                    : isPositive
                      ? 'text-rose-700'
                      : 'text-teal-700'
                }`}
              >
                {pct >= 0 ? '+' : ''}
                {pct.toFixed(1)} pp
              </span>
            </div>

            {/* Diverging center-axis bar */}
            <div className="mt-1.5 grid grid-cols-2 items-center gap-0.5 h-2.5">
              {/* Left side: risk-decreasing */}
              <div className="flex justify-end h-full bg-slate-100 rounded-l-sm overflow-hidden">
                {!isPositive && !isNeutral && (
                  <div
                    className="h-full bg-teal-600 transition-all duration-200"
                    style={{ width: `${barWidthPct}%` }}
                  />
                )}
              </div>
              {/* Right side: risk-increasing */}
              <div className="flex justify-start h-full bg-slate-100 rounded-r-sm overflow-hidden">
                {isPositive && !isNeutral && (
                  <div
                    className="h-full bg-rose-600 transition-all duration-200"
                    style={{ width: `${barWidthPct}%` }}
                  />
                )}
              </div>
            </div>

            {isHovered && (
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                {item.plainExplanation}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-slate-500">
        <span className="text-teal-700 font-medium">Decreases Risk (Teal)</span>
        <span className="text-rose-700 font-medium">Increases Risk (Crimson)</span>
      </div>
    </div>
  );
}

interface RiskDistributionProps {
  data: { category: RiskCategory; count: number }[];
}

export function RiskDistributionChart({ data }: RiskDistributionProps) {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  const colorMap: Record<RiskCategory, string> = {
    'Low Risk': 'bg-emerald-600',
    'Moderate Risk': 'bg-amber-500',
    'High Risk': 'bg-rose-600',
  };

  return (
    <div className="space-y-4" data-testid="risk-distribution-chart">
      {data.map((item) => {
        const share = total > 0 ? (item.count / total) * 100 : 0;
        return (
          <div key={item.category} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">{item.category}</span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {item.count} ({share.toFixed(0)}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-sm bg-slate-100 overflow-hidden">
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

const ALG_STROKE: Record<string, { color: string; dash?: string }> = {
  logistic_regression: { color: '#0d9488' },
  random_forest: { color: '#1d4ed8' },
  gradient_boosting: { color: '#0f172a', dash: '5 3' },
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
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <line
              x1={toX(tick)}
              y1={padT}
              x2={toX(tick)}
              y2={height - padB}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={padL - 8}
              y={toY(tick) + 4}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
            <text
              x={toX(tick)}
              y={height - padB + 14}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        {/* Random chance baseline */}
        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          strokeWidth={1.2}
        />

        {evaluations.map((ev) => {
          const pts = [...ev.rocCurve].sort((a, b) => a.fpr - b.fpr);
          const d = pts
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.fpr).toFixed(1)} ${toY(p.tpr).toFixed(1)}`)
            .join(' ');
          const style = ALG_STROKE[ev.algorithm] ?? { color: '#2563eb' };
          return (
            <path
              key={ev.algorithm}
              d={d}
              fill="none"
              stroke={style.color}
              strokeWidth={ev.isSelected ? 2.5 : 1.75}
              strokeDasharray={style.dash}
            />
          );
        })}

        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-slate-600 text-[11px]"
        >
          False Positive Rate (1 - Specificity)
        </text>
        <text
          x={12}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${padT + plotH / 2})`}
          className="fill-slate-600 text-[11px]"
        >
          True Positive Rate
        </text>
      </svg>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
        {evaluations.map((ev) => {
          const style = ALG_STROKE[ev.algorithm] ?? { color: '#2563eb' };
          return (
            <span key={ev.algorithm} className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span
                className="inline-block w-4 h-0.5"
                style={{ backgroundColor: style.color }}
              />
              <span>
                {ev.algorithmName} (AUC {ev.rocAuc.toFixed(3)})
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
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <line
              x1={toX(tick)}
              y1={padT}
              x2={toX(tick)}
              y2={height - padB}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={padL - 8}
              y={toY(tick) + 4}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
            <text
              x={toX(tick)}
              y={height - padB + 14}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        {/* Ideal calibration diagonal */}
        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          strokeWidth={1.2}
        />

        {evaluations.map((ev) => {
          const bins = ev.calibrationCurve.filter((b: CalibrationBin) => b.count > 0);
          if (bins.length === 0) return null;
          const d = bins
            .map(
              (b, i) =>
                `${i === 0 ? 'M' : 'L'} ${toX(b.meanPredicted).toFixed(1)} ${toY(b.observedPositiveRate).toFixed(1)}`
            )
            .join(' ');
          const style = ALG_STROKE[ev.algorithm] ?? { color: '#2563eb' };

          return (
            <g key={ev.algorithm}>
              <path
                d={d}
                fill="none"
                stroke={style.color}
                strokeWidth={ev.isSelected ? 2.5 : 1.75}
                strokeDasharray={style.dash}
              />
              {bins.map((b, idx) => (
                <circle
                  key={idx}
                  cx={toX(b.meanPredicted)}
                  cy={toY(b.observedPositiveRate)}
                  r={3.5}
                  fill={style.color}
                />
              ))}
            </g>
          );
        })}

        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-slate-600 text-[11px]"
        >
          Mean Predicted Probability
        </text>
        <text
          x={12}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${padT + plotH / 2})`}
          className="fill-slate-600 text-[11px]"
        >
          Observed Positive Fraction
        </text>
      </svg>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
        {evaluations.map((ev) => {
          const style = ALG_STROKE[ev.algorithm] ?? { color: '#2563eb' };
          return (
            <span key={ev.algorithm} className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span
                className="inline-block w-4 h-0.5"
                style={{ backgroundColor: style.color }}
              />
              <span>
                {ev.algorithmName} (Brier {ev.brierScore.toFixed(3)})
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
