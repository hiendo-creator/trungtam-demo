import { useState } from "react";

export const COLOR_CURRENT = "#16a05a"; // Hy Vọng green — the month being read
export const COLOR_PREVIOUS = "#7d8896"; // context gray (dashed) — the month before

export type RadarAxis = { id: string; label: string; current?: number; previous?: number };

/** Split a label into ≤ 2 lines of ~maxLen chars (word boundaries). */
const wrap = (text: string, maxLen = 16): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [""];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (!cur) lines[lines.length - 1] = w;
    else if ((cur + " " + w).length <= maxLen) lines[lines.length - 1] = cur + " " + w;
    else if (lines.length < 2) lines.push(w);
    else {
      lines[1] = (lines[1] + " " + w).slice(0, maxLen - 1) + "…";
      break;
    }
  }
  return lines;
};

/**
 * Radar of field % (0..100). Current month = green filled polygon, previous
 * month = gray dashed outline. Hover a point for its value.
 */
export function RadarChart({
  axes,
  currentLabel,
  previousLabel,
}: {
  axes: RadarAxis[];
  currentLabel: string;
  previousLabel?: string;
}) {
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const W = 620;
  const H = 440;
  const cx = W / 2;
  const cy = H / 2;
  const R = 140;
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const pt = (i: number, v: number) => {
    const r = (R * Math.max(0, Math.min(100, v))) / 100;
    return [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))] as const;
  };
  // Label anchor outside the 100% ring (no clamping).
  const outside = (i: number, factor: number) =>
    [cx + R * factor * Math.cos(angle(i)), cy + R * factor * Math.sin(angle(i))] as const;
  const polygon = (key: "current" | "previous") =>
    axes.map((a, i) => pt(i, a[key] ?? 0).join(",")).join(" ");
  const hasPrevious = Boolean(previousLabel) && axes.some((a) => a.previous !== undefined);

  return (
    <div className="pg-radar" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Biểu đồ radar kết quả các lĩnh vực tháng ${currentLabel}`}>
        {/* rings 25/50/75/100 */}
        {[25, 50, 75, 100].map((v) => (
          <polygon
            key={v}
            points={axes.map((_, i) => pt(i, v).join(",")).join(" ")}
            fill="none"
            stroke="#e3e8ef"
            strokeWidth={1}
          />
        ))}
        {/* ring values sit just left of the top axis, clear of its label */}
        {[25, 50, 75].map((v) => (
          <text key={`t${v}`} x={cx - 5} y={cy - (R * v) / 100 + 4} textAnchor="end" className="pg-ring-label">
            {v}%
          </text>
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, 100);
          return <line key={a.id} x1={cx} y1={cy} x2={x} y2={y} stroke="#e3e8ef" strokeWidth={1} />;
        })}

        {hasPrevious && (
          <polygon
            points={polygon("previous")}
            fill="none"
            stroke={COLOR_PREVIOUS}
            strokeWidth={2}
            strokeDasharray="6 4"
            strokeLinejoin="round"
          />
        )}
        <polygon
          points={polygon("current")}
          fill={COLOR_CURRENT}
          fillOpacity={0.12}
          stroke={COLOR_CURRENT}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {axes.map((a, i) => {
          if (a.current === undefined) return null;
          const [x, y] = pt(i, a.current);
          const delta =
            a.previous !== undefined ? ` (${a.current - a.previous >= 0 ? "+" : ""}${a.current - a.previous} so với ${previousLabel})` : "";
          return (
            <g key={`p${a.id}`}>
              <circle cx={x} cy={y} r={5} fill={COLOR_CURRENT} stroke="#fff" strokeWidth={2} />
              <circle
                cx={x}
                cy={y}
                r={14}
                fill="transparent"
                onMouseEnter={() => setHover({ x, y, text: `${a.label}: ${a.current}%${delta}` })}
              />
            </g>
          );
        })}

        {axes.map((a, i) => {
          const [x, y] = outside(i, 1.14);
          const cos = Math.cos(angle(i));
          const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
          const lines = wrap(a.label);
          const dy = Math.sin(angle(i)) < -0.5 ? -(lines.length - 1) * 14 : Math.sin(angle(i)) > 0.5 ? 6 : -((lines.length - 1) * 14) / 2;
          return (
            <text key={`l${a.id}`} x={x} y={y + dy} textAnchor={anchor} className="pg-axis-label">
              {lines.map((line, li) => (
                <tspan key={li} x={x} dy={li === 0 ? 0 : 14}>
                  {line}
                </tspan>
              ))}
              {a.current !== undefined && (
                <tspan x={x} dy={14} className="pg-axis-value">
                  {a.current}%
                </tspan>
              )}
            </text>
          );
        })}
      </svg>
      {hover && (
        <div className="pg-tooltip" style={{ left: `${(hover.x / W) * 100}%`, top: `${(hover.y / H) * 100}%` }}>
          {hover.text}
        </div>
      )}
      <div className="pg-legend">
        <span>
          <i className="pg-swatch current" /> Tháng {currentLabel}
        </span>
        {hasPrevious && (
          <span>
            <i className="pg-swatch previous" /> Tháng {previousLabel}
          </span>
        )}
      </div>
    </div>
  );
}

/** Overall % per month (single series line, hover for the value). */
export function TrendLine({
  points,
  activeKey,
  onPick,
}: {
  points: { key: number; label: string; value: number }[];
  activeKey?: number;
  onPick?: (key: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000;
  const H = 220;
  const L = 44;
  const Rm = 20;
  const T = 16;
  const B = 32;
  const x = (i: number) => (points.length === 1 ? (L + W - Rm) / 2 : L + ((W - L - Rm) * i) / (points.length - 1));
  const y = (v: number) => T + ((H - T - B) * (100 - v)) / 100;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const shown = hover !== null ? points[hover] : null;

  return (
    <div className="pg-trend" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kết quả chung theo tháng">
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - Rm} y1={y(v)} y2={y(v)} stroke="#e3e8ef" strokeWidth={1} />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" className="pg-ring-label">
              {v}%
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke={COLOR_CURRENT} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={p.key} onClick={() => onPick?.(p.key)} style={{ cursor: onPick ? "pointer" : undefined }}>
            <circle
              cx={x(i)}
              cy={y(p.value)}
              r={p.key === activeKey ? 6 : 4}
              fill={p.key === activeKey ? COLOR_CURRENT : "#fff"}
              stroke={COLOR_CURRENT}
              strokeWidth={2}
            />
            <rect
              x={x(i) - 18}
              y={T}
              width={36}
              height={H - T - B}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
            {(points.length <= 8 || i === 0 || i === points.length - 1 || p.key === activeKey) && (
              <text
                x={x(i)}
                y={H - 10}
                textAnchor={points.length > 1 && i === 0 ? "start" : points.length > 1 && i === points.length - 1 ? "end" : "middle"}
                className="pg-ring-label"
              >
                {p.label}
              </text>
            )}
          </g>
        ))}
        {shown && (
          <line x1={x(hover!)} x2={x(hover!)} y1={T} y2={H - B} stroke="#c5ced9" strokeWidth={1} />
        )}
      </svg>
      {shown && (
        <div
          className="pg-tooltip"
          style={{ left: `${(x(hover!) / W) * 100}%`, top: `${(y(shown.value) / H) * 100}%` }}
        >
          Tháng {shown.label}: {shown.value}%
        </div>
      )}
    </div>
  );
}
