import React, { useMemo } from 'react';
import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Bar,
  Cell,
  ReferenceLine,
  ReferenceArea,
  Scatter,
  Brush,
} from 'recharts';
import { format, addHours } from 'date-fns';
import { CandleData, PredictionResult, MarketSentiment } from '../services/geminiService';
import { calculateEMA } from '../lib/indicators';
import { SystemAnalysis } from '../lib/strategy';

interface TradingChartProps {
  data: CandleData[];
  systemAnalysis?: SystemAnalysis | null;
  marketSentiment?: MarketSentiment | null;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-[#050505]/95 backdrop-blur-md border border-slate-700 p-4 shadow-[0_10px_30px_rgba(0,0,0,0.8)] rounded-md text-[10px] font-mono tracking-widest min-w-[200px]">
        <p className="text-slate-500 mb-3 border-b border-slate-800 pb-3 font-bold uppercase">{format(new Date(label), 'MMM d, HH:mm')}</p>
        <div className="space-y-2">
          {(data as any).patterns && (data as any).patterns.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3 pb-3 border-b border-slate-900">
              {(data as any).patterns.map((p: string, i: number) => (
                <span key={i} className="text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded-sm text-[8px] font-bold uppercase">
                  {p}
                </span>
              ))}
            </div>
          )}
          <p className="flex justify-between gap-8 border-b border-slate-900/50 pb-1.5">
            <span className="text-slate-500 uppercase">Open</span> <span className="text-slate-300 font-bold">${data.open.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
          </p>
          <p className="flex justify-between gap-8 border-b border-slate-900/50 pb-1.5">
            <span className="text-slate-500 uppercase">High</span> <span className="text-emerald-400 font-bold">${data.high.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
          </p>
          <p className="flex justify-between gap-8 border-b border-slate-900/50 pb-1.5">
            <span className="text-slate-500 uppercase">Low</span> <span className="text-rose-400 font-bold">${data.low.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
          </p>
          <p className="flex justify-between gap-8 pt-1.5 pb-0.5">
            <span className="text-slate-400 uppercase font-black">Close</span> 
            <span className={data.close >= data.open ? "text-emerald-500 font-black" : "text-rose-500 font-black"}>
              ${data.close.toLocaleString(undefined, {minimumFractionDigits: 2})}
            </span>
          </p>
          {data.ema && (
            <p className="flex justify-between gap-8 pt-2 mt-1 border-t border-slate-800">
              <span className="text-amber-500/70 uppercase font-bold">EMA20</span> <span className="text-amber-400 font-bold">${data.ema.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
            </p>
          )}
        </div>
      </div>
    );
  }
  return null;
};

export const TradingChart: React.FC<TradingChartProps> = ({ data, systemAnalysis, marketSentiment }) => {
  const chartData = useMemo(() => {
    const emaValues = calculateEMA(data, 20);
    const base = data.map((item, i) => ({
      ...item,
      openClose: [item.open, item.close],
      ohlcRange: [item.low, item.high],
      color: item.close >= item.open ? '#22c55e' : '#ef4444',
      isUp: item.close >= item.open,
      ema: i >= 19 ? emaValues[i - 19] : null
    }));

    return base;
  }, [data]);

  if (!data || data.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-700 font-mono text-[10px] tracking-widest uppercase">
        Initializing buffer...
      </div>
    );
  }

  const minPrice = useMemo(() => {
    if (!data.length) return 0;
    const lows = data.map(d => d.low);
    const supports = [
      ...(systemAnalysis?.keyLevels?.support || [])
    ];
    const all = [...lows, ...supports].filter(v => typeof v === 'number' && !isNaN(v));
    return all.length > 0 ? Math.min(...all) * 0.9992 : 0;
  }, [data, systemAnalysis]);

  const maxPrice = useMemo(() => {
    if (!data.length) return 100;
    const highs = data.map(d => d.high);
    const resistances = [
      ...(systemAnalysis?.keyLevels?.resistance || [])
    ];
    const all = [...highs, ...resistances].filter(v => typeof v === 'number' && !isNaN(v));
    return all.length > 0 ? Math.max(...all) * 1.0008 : 100;
  }, [data, systemAnalysis]);

  const lastPrice = data[data.length - 1]?.close;

  // Decide sentiment color overlay
  const sentimentColor = useMemo(() => {
    if (!marketSentiment) return null;
    switch (marketSentiment.sentiment) {
      case 'bullish': return 'rgba(16, 185, 129, 0.03)'; // emerald very light
      case 'bearish': return 'rgba(244, 63, 94, 0.03)'; // rose very light
      default: return 'rgba(245, 158, 11, 0.02)'; // amber extremely light
    }
  }, [marketSentiment]);

  if (chartData.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-700 font-mono text-[10px] tracking-widest uppercase">
        Preparing dataset...
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-[450px] relative">
      {lastPrice && (
        <div className="absolute top-4 right-4 z-10 flex flex-col items-end pointer-events-none">
          <div className="text-[10px] text-slate-500 font-mono uppercase tracking-[0.2em] mb-1">Live Feed</div>
          <div className="text-2xl font-mono font-bold text-white tabular-nums drop-shadow-sm">
            ${lastPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      )}

      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
        <ComposedChart data={chartData} margin={{ top: 10, right: 60, left: 0, bottom: 20 }}>
          {sentimentColor && (
            <ReferenceArea yAxisId="priceAxis" y1={minPrice} y2={maxPrice} {...{ fill: sentimentColor, opacity: 1, isFront: false } as any} />
          )}
          <CartesianGrid strokeDasharray="0" stroke="#1e293b" vertical={false} opacity={0.3} />
          <XAxis 
            dataKey="time" 
            tickFormatter={(time) => format(new Date(time), 'HH:mm')}
            stroke="#64748b"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            dy={15}
            minTickGap={40}
          />
          <YAxis 
            yAxisId="priceAxis"
            domain={[minPrice, maxPrice]} 
            orientation="right"
            stroke="#64748b"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            tickFormatter={(val) => val >= 1000 ? `${(val/1000).toFixed(1)}k` : val.toFixed(1)}
            dx={10}
            width={60}
          />
          <YAxis 
            yAxisId="volumeAxis"
            hide
            domain={[0, (data: any) => Math.max(...data.map((d: any) => d.volume)) * 4]} 
          />
          <Tooltip 
            content={<CustomTooltip />} 
            cursor={{ stroke: '#475569', strokeWidth: 1, strokeDasharray: '5 5' }} 
            isAnimationActive={false}
          />
          
          <ReferenceLine 
            yAxisId="priceAxis"
            y={lastPrice} 
            stroke="#334155" 
            strokeDasharray="3 3" 
            label={{ 
              position: 'right', 
              value: lastPrice?.toFixed(1), 
              fill: '#94a3b8', 
              fontSize: 10,
              offset: 10
            }} 
          />
          <ReferenceLine 
            yAxisId="priceAxis"
            y={lastPrice} 
            stroke="#334155" 
            strokeOpacity={0.2} 
            strokeWidth={20}
          />

          <Bar 
            yAxisId="volumeAxis" 
            dataKey="volume" 
            fill="#1e293b" 
            opacity={0.15} 
            barSize={12} 
            isAnimationActive={false} 
          />

          {/* System Levels */}
          {systemAnalysis?.keyLevels?.resistance?.map((lvl, index) => (
            <ReferenceLine 
              key={`sys-res-${index}`}
              yAxisId="priceAxis"
              y={lvl} 
              stroke="#ef4444" 
              strokeDasharray="4 4" 
              strokeOpacity={0.15}
              label={{ position: 'left', value: 'SYS_RES', fill: '#ef4444', fontSize: 7, opacity: 0.3 }}
            />
          ))}

          {systemAnalysis?.keyLevels?.support?.map((lvl, index) => (
            <ReferenceLine 
              key={`sys-sup-${index}`}
              yAxisId="priceAxis"
              y={lvl} 
              stroke="#22c55e" 
              strokeDasharray="4 4" 
              strokeOpacity={0.15}
              label={{ position: 'left', value: 'SYS_SUP', fill: '#22c55e', fontSize: 7, opacity: 0.3 }}
            />
          ))}

          <Line 
            yAxisId="priceAxis"
            type="monotone" 
            dataKey="ema" 
            stroke="#f59e0b" 
            strokeWidth={1.5} 
            dot={false} 
            activeDot={false} 
            strokeOpacity={0.5}
            isAnimationActive={false}
          />

          {/* Candle Wicks */}
          <Bar 
            yAxisId="priceAxis"
            dataKey="ohlcRange" 
            barSize={1.5} 
            isAnimationActive={false}
          >
            {chartData.map((entry, index) => (
              <Cell key={`wick-${index}`} fill={entry.color} />
            ))}
          </Bar>

          {/* Candle Bodies */}
          <Bar 
            yAxisId="priceAxis"
            dataKey="openClose" 
            barSize={14} 
            isAnimationActive={false}
            shape={(props: any) => {
              const { x, y, width, height, fill, payload } = props;
              if (x === undefined || y === undefined || height === undefined) return null;
              const isPred = payload.isPrediction;
              const bodyHeight = Math.max(Math.abs(height), 2);
              const bodyY = height >= 0 ? y : y + height;
              return (
                <rect 
                  x={x} 
                  y={bodyY} 
                  width={width} 
                  height={bodyHeight} 
                  fill={fill} 
                  stroke={isPred ? fill.replace('0.4', '1') : 'none'}
                  strokeWidth={isPred ? 1 : 0}
                  strokeDasharray={isPred ? "3 3" : "none"}
                />
              );
            }}
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>

          <Scatter 
            yAxisId="priceAxis"
            data={chartData.filter(d => d.patterns && d.patterns.length > 0)} 
            dataKey="high"
            fill="#38bdf8"
            isAnimationActive={false}
            shape={(props: any) => {
              const { cx, cy, payload } = props;
              if (cx === undefined || cy === undefined || !payload) return null;
              const activePattern = payload.patterns && payload.patterns.length > 0 ? payload.patterns[0] : null;
              if (!activePattern) return null;
              
              const isBullish = activePattern.toLowerCase().includes('bullish') || activePattern.toLowerCase().includes('hammer');
              const color = isBullish ? '#34d399' : '#fb7185';
              const bgOpacity = 0.15;

              return (
                <g className="cursor-pointer">
                  <rect x={cx - 35} y={cy - 30} width={70} height={14} rx={2} fill={color} fillOpacity={bgOpacity} stroke={color} strokeWidth={1} />
                  <circle cx={cx} cy={cy - 12} r={3} fill={color} className="animate-pulse" />
                  <line x1={cx} y1={cy - 12} x2={cx} y2={cy - 16} stroke={color} strokeWidth={1} />
                  <text 
                    x={cx} 
                    y={cy - 20} 
                    textAnchor="middle" 
                    fill={color} 
                    fontSize={7} 
                    fontWeight="black"
                    className="uppercase tracking-tighter"
                  >
                    {activePattern.substring(0, 10)}{activePattern.length > 10 ? '..' : ''}
                  </text>
                </g>
              );
            }}
          />

          <Brush 
            dataKey="time" 
            height={20} 
            stroke="#475569" 
            fill="transparent" 
            tickFormatter={(time) => format(new Date(time), 'HH:mm')} 
            startIndex={Math.max(0, chartData.length - 60)} // Show last 60 candles by default
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
