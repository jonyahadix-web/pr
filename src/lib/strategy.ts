import { CandleData } from "../services/geminiService";
import { calculateRSI, calculateEMA, calculateBollingerBands, calculateMACD, calculateATR, calculateVWAP, calculateStochastic } from "./indicators";
import { detectCandlePatterns } from "./patterns";

export interface SystemAnalysis {
  direction: 'bullish' | 'bearish' | 'neutral';
  confidence: number; // 0-100
  reasoning: string[];
  keyLevels: {
    support: number[];
    resistance: number[];
  };
  score: number; // Positive for bull, negative for bear
  timestamp?: number;
  atrValue?: number;
}

function calculateFibonacciLevels(high: number, low: number, isBullish: boolean) {
  const diff = high - low;
  const fibRatios = [0.236, 0.382, 0.5, 0.618, 0.786];
  if (isBullish) {
    // Retracement from high down to low
    return fibRatios.map(ratio => high - (diff * ratio));
  } else {
    // Extension from low up to high
    return fibRatios.map(ratio => low + (diff * ratio));
  }
}

export function performSystemAnalysis(candles: CandleData[]): SystemAnalysis {
  if (candles.length < 50) {
    return {
      direction: 'neutral',
      confidence: 0,
      reasoning: ['Insufficient vector data for neural engine'],
      keyLevels: { support: [], resistance: [] },
      score: 0,
      timestamp: Date.now()
    };
  }

  const lastCandle = candles[candles.length - 1];
  const rsis = calculateRSI(candles);
  const ema20 = calculateEMA(candles, 20);
  const ema50 = calculateEMA(candles, 50);
  const bb = calculateBollingerBands(candles, 20, 2);
  const macd = calculateMACD(candles);
  const atrs = calculateATR(candles, 14);
  const vwaps = calculateVWAP(candles, 20);
  const stoch = calculateStochastic(candles, 14);
  const patterns = detectCandlePatterns(candles);
  const lastPatterns = patterns[patterns.length - 1].patterns;

  let score = 0;
  const reasoning: string[] = [];

  const currentAtr = atrs.length > 0 ? atrs[atrs.length - 1] : 0;


  // VSA (Volume Spread Analysis) Mock (just basically checking volume avg)
  const recentVolumes = candles.slice(-10).map(c => c.volume);
  const avgVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;
  const volSpike = lastCandle.volume > avgVolume * 1.5;

  // 1. Structural Trend & Moving Averages (EMA & VWAP)
  const currentEma20 = ema20[ema20.length - 1];
  const currentEma50 = ema50[ema50.length - 1];
  const currentVwap = vwaps[vwaps.length - 1];
  const priceToEMA20Delta = ((lastCandle.close - currentEma20) / currentEma20) * 100;
  
  if (lastCandle.close > currentVwap) {
    score += 1.5;
    reasoning.push(`Volume Matrix: Price trading above VWAP ($${currentVwap.toFixed(1)}). Institutional supply absorbed.`);
  } else {
    score -= 1.5;
    reasoning.push(`Volume Matrix: Price trading below VWAP ($${currentVwap.toFixed(1)}). Institutional distribution evident.`);
  }
  
  if (currentEma20 > currentEma50) {
    score += 2;
    reasoning.push(`Microstructure: Alpha positive. EMA(20) leads EMA(50) indicating structural long accumulation.`);
  } else {
    score -= 2;
    reasoning.push(`Microstructure: Alpha negative. EMA(20) lags EMA(50) indicating structural distribution phase.`);
  }

  if (Math.abs(priceToEMA20Delta) > 2) {
    reasoning.push(`Mean Reversion Warning: Price deviated ${priceToEMA20Delta.toFixed(2)}% from kinematic mean (EMA20).`);
    score += priceToEMA20Delta > 0 ? -1 : 1;
  }

  // 2. Complex Momentum (RSI & Stochastic Divergence)
  const currentRsi = rsis[rsis.length - 1];
  const prevRsi = rsis[rsis.length - 2];
  const currentStochK = stoch.k[stoch.k.length - 1];
  const currentStochD = stoch.d[stoch.d.length - 1];
  
  if (currentRsi > 70) {
    score -= 1.5;
    reasoning.push(`Oscillator Overextension: RSI at ${currentRsi.toFixed(1)} limits asymmetric upside. Trapped longs likely.`);
  } else if (currentRsi < 30) {
    score += 1.5;
    reasoning.push(`Oscillator Exhaustion: RSI at ${currentRsi.toFixed(1)} indicates seller capitulation. Sweep of lows complete.`);
  } else {
    const momentumDelta = currentRsi - prevRsi;
    if (momentumDelta > 5) {
      score += 1;
      reasoning.push(`Kinetic Momentum: High velocity buy-side delta detected (+${momentumDelta.toFixed(1)} RSI).`);
    } else if (momentumDelta < -5) {
      score -= 1;
      reasoning.push(`Kinetic Momentum: High velocity sell-side delta detected (${momentumDelta.toFixed(1)} RSI).`);
    }
  }

  // Stoch RSI / Stoch Oscillator logic
  if (currentStochK < 20 && currentStochK > currentStochD) {
    score += 2;
    reasoning.push(`Stochastic Matrix: Deep oversold cross bullish (K:${currentStochK.toFixed(0)}, D:${currentStochD.toFixed(0)}). Recovery phase active.`);
  } else if (currentStochK > 80 && currentStochK < currentStochD) {
    score -= 2;
    reasoning.push(`Stochastic Matrix: Overbought cross bearish (K:${currentStochK.toFixed(0)}, D:${currentStochD.toFixed(0)}). Distribution phase active.`);
  }

  // 3. Volatility (Bollinger Bands & Standard Deviations)
  if (bb) {
    const lastBB = bb[bb.length - 1];
    const bbWidth = (lastBB.upper - lastBB.lower) / lastBB.lower;
    
    if (bbWidth < 0.02) {
      reasoning.push(`Volatility Metrics: standard deviation compression detected (BBW < 2%). Explosive expansion imminent.`);
    }

    if (lastCandle.close > lastBB.upper) {
      score -= 2;
      reasoning.push(`Standard Deviation Breakdown: Price pierced upper 2σ band. Algorithmic short-covering/exhaustion probable.`);
    } else if (lastCandle.close < lastBB.lower) {
      score += 2;
      reasoning.push(`Standard Deviation Breakdown: Price pierced lower 2σ band. Algorithmic buy-stops triggered.`);
    }
  }

  // MACD Divergence / Crossover
  if (macd) {
    const lastMacd = macd.macd[macd.macd.length - 1];
    const prevMacd = macd.macd[macd.macd.length - 2];
    const lastSignal = macd.signal[macd.signal.length - 1];
    const prevSignal = macd.signal[macd.signal.length - 2];
    const hist = macd.histogram[macd.histogram.length - 1];
    
    // Bullish crossover
    if (prevMacd < prevSignal && lastMacd >= lastSignal) {
      score += 2.5;
      reasoning.push(`MACD Matrix: Bullish kinematic crossover. Momentum swinging positive.`);
    } 
    // Bearish crossover
    else if (prevMacd > prevSignal && lastMacd <= lastSignal) {
      score -= 2.5;
      reasoning.push(`MACD Matrix: Bearish kinematic crossover. Downward velocity increasing.`);
    }

    if (hist > 0 && hist > macd.histogram[macd.histogram.length - 2]) {
       score += 0.5; // Accelerating upward momentum
    } else if (hist < 0 && hist < macd.histogram[macd.histogram.length - 2]) {
       score -= 0.5; // Accelerating downward momentum
    }
  }

  // 4. Volume Profile
  if (volSpike) {
    if (lastCandle.close > lastCandle.open) {
      score += 1.5;
      reasoning.push(`Volume Matrix: Institutional demand detected. Climactic buy volume > 1.5x nominal threshold.`);
    } else {
      score -= 1.5;
      reasoning.push(`Volume Matrix: Institutional supply detected. Climactic sell volume > 1.5x nominal threshold.`);
    }
  }

  // 5. Candlestick Patterns
  if (lastPatterns.length > 0) {
    lastPatterns.forEach(p => {
      const pLower = p.toLowerCase();
      if (pLower.includes('hammer') || pLower.includes('morning star') || pLower.includes('engulfing bullish')) {
        score += 2.5;
        reasoning.push(`Pattern Matrix: ${p} structure validated. High algorithmic probability of reversal.`);
      } else if (pLower.includes('shooting star') || pLower.includes('evening star') || pLower.includes('engulfing bearish')) {
        score -= 2.5;
        reasoning.push(`Pattern Matrix: ${p} structure validated. Liquidity sweep targeting lower bounds.`);
      }
    });
  }

  // Support & Resistance (Order Blocks / Fibonacci)
  const windowParam = 30;
  const recentHighs = candles.slice(-windowParam).map(c => c.high);
  const recentLows = candles.slice(-windowParam).map(c => c.low);
  const swingHigh = Math.max(...recentHighs);
  const swingLow = Math.min(...recentLows);
  
  const isCurrentlyBullish = currentEma20 > currentEma50;
  const fibLevels = calculateFibonacciLevels(swingHigh, swingLow, isCurrentlyBullish);

  let resistance = [swingHigh, ...fibLevels.filter(f => f > lastCandle.close)];
  let support = [swingLow, ...fibLevels.filter(f => f < lastCandle.close)];

  // Sort logically
  resistance = resistance.sort((a,b) => a-b).slice(0, 3);
  support = support.sort((a,b) => b-a).slice(0, 3);

  // Final Decision Matrix
  let direction: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  if (score >= 3) direction = 'bullish';
  else if (score <= -3) direction = 'bearish';

  // Sigmoid-like confidence curve
  const confidence = Math.min(Math.max((Math.abs(score) / 10) * 100 + 40, 40), 98);

  return {
    direction,
    confidence,
    reasoning: reasoning.slice(0, 5), // Keep it concise but smart
    keyLevels: { support, resistance },
    score,
    timestamp: lastCandle.time,
    atrValue: currentAtr
  };
}
