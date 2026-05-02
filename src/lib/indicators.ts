import { CandleData } from "../services/geminiService";

export function calculateRSI(candles: CandleData[], period: number = 14): number[] {
  if (candles.length < period) return [];

  const rsis: number[] = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  rsis.push(avgLoss === 0 ? 100 : 100 - (100 / (rs + 1)));

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      rsis.push(100);
    } else {
      const currentRS = avgGain / avgLoss;
      rsis.push(100 - (100 / (currentRS + 1)));
    }
  }

  return rsis;
}

export function calculateEMA(candles: CandleData[], period: number): number[] {
  if (candles.length < period) return [];
  const k = 2 / (period + 1);
  const emaValues: number[] = [];
  
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let prevEMA = sum / period;
  emaValues.push(prevEMA);

  for (let i = period; i < candles.length; i++) {
    const ema = (candles[i].close - prevEMA) * k + prevEMA;
    emaValues.push(ema);
    prevEMA = ema;
  }

  return emaValues;
}

export function calculateSMA(candles: { close: number }[], period: number): number[] {
  if (candles.length < period) return [];
  const smas: number[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const sum = slice.reduce((acc, c) => acc + c.close, 0);
    smas.push(sum / period);
  }
  return smas;
}

export function calculateBollingerBands(candles: CandleData[], period: number = 20, multiplier: number = 2) {
  if (candles.length < period) return null;
  
  const bands: { middle: number; upper: number; lower: number }[] = [];
  
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const middle = slice.reduce((sum, c) => sum + c.close, 0) / period;
    
    const variance = slice.reduce((sum, c) => sum + Math.pow(c.close - middle, 2), 0) / period;
    const stdDev = Math.sqrt(variance);
    
    bands.push({
      middle,
      upper: middle + (multiplier * stdDev),
      lower: middle - (multiplier * stdDev)
    });
  }
  
  return bands;
}

export function calculateMACD(candles: CandleData[], fast: number = 12, slow: number = 26, signal: number = 9) {
  if (candles.length < slow + signal) return null;

  const emaFast = calculateEMA(candles, fast);
  const emaSlow = calculateEMA(candles, slow);

  // Align lengths
  const sliceFast = emaFast.slice(emaFast.length - emaSlow.length);
  const macdLine = sliceFast.map((f, i) => f - emaSlow[i]);

  // Calculate Signal Line (EMA of MACD Line)
  // We need to wrap macdLine into a format calculateEMA expects
  const macdData = macdLine.map(m => ({ close: m } as any));
  const signalLine = calculateEMA(macdData, signal);

  if (!signalLine.length) return null;

  const finalMACD = macdLine.slice(macdLine.length - signalLine.length);
  const histogram = finalMACD.map((m, i) => m - signalLine[i]);

  return {
    macd: finalMACD,
    signal: signalLine,
    histogram
  };
}
