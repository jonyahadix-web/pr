import { GoogleGenAI } from "@google/genai";
import { detectCandlePatterns } from "../lib/patterns";
import { calculateRSI, calculateEMA, calculateBollingerBands } from "../lib/indicators";

let aiClient: GoogleGenAI | null = null;

function getAiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in the environment.");
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

export interface CandleData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PredictionResult {
  direction: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  reasoning: string;
  expectedMove: string;
  keyLevels: {
    resistance: number[];
    support: number[];
  };
}

export async function analyzeCandles(candles: CandleData[], interval: string = '1h'): Promise<PredictionResult> {
  const ai = getAiClient();
  const candlesWithPatterns = detectCandlePatterns(candles);
  const rsiValues = calculateRSI(candles);
  const ema20 = calculateEMA(candles, 20);
  const bb = calculateBollingerBands(candles, 20, 2);
  const lastCandles = candlesWithPatterns.slice(-30);
  
  const dataString = lastCandles.map((c, i) => {
    const rsiIdx = rsiValues.length - (lastCandles.length - i);
    const emaIdx = ema20.length - (lastCandles.length - i);
    const bbIdx = bb ? bb.length - (lastCandles.length - i) : -1;
    
    const rsi = rsiIdx >= 0 ? rsiValues[rsiIdx] : 'N/A';
    const ema = emaIdx >= 0 ? ema20[emaIdx] : 'N/A';
    const bBands = bbIdx >= 0 && bb ? bb[bbIdx] : null;
    
    const rsiStr = typeof rsi === 'number' ? rsi.toFixed(2) : rsi;
    const emaStr = typeof ema === 'number' ? ema.toFixed(2) : ema;
    const bbStr = bBands ? `[U:${bBands.upper.toFixed(2)}, M:${bBands.middle.toFixed(2)}, L:${bBands.lower.toFixed(2)}]` : 'N/A';
    
    return `T: ${new Date(c.time).toISOString()}, OHLC: [${c.open}, ${c.high}, ${c.low}, ${c.close}], V: ${c.volume.toFixed(0)}, RSI: ${rsiStr}, EMA20: ${emaStr}, BB: ${bbStr}, P: [${c.patterns.join(', ')}]`;
  }).join('\n');

  const prompt = `You are an elite autonomous Crypto Quant AI. Analyze the BTCUSD ${interval} timeframe data.

Market History (Last 30 Candles):
${dataString}

Instruction:
- Calculate directional bias using advanced price action, EMA20 trend, and RSI divergence.
- Evaluate candlestick patterns in context of Bollinger Bands boundaries.
- Formulate a HIGHLY detailed "smart" paragraph (reasoning) explaining the precise market microstructure, trapped liquidity, and next likely moves. Be professional but aggressive in your quantitative analysis.
- Expected move should be an exact price target.

Output JSON EXACTLY in this format:
{
  "direction": "bullish" | "bearish" | "neutral",
  "confidence": 0.0 - 1.0 (float between 0 and 1),
  "reasoning": "Very detailed paragraph about market psychology, liquidity, and next move.",
  "expectedMove": "Price target string (e.g. '$65,400')",
  "keyLevels": { "resistance": [number, number, number], "support": [number, number, number] }
}
`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const text = response.text;
    if (!text) throw new Error("Empty response from AI");
    
    const parsed = JSON.parse(text) as PredictionResult;
    // ensure confidence is a percentage if ai gives 0-1
    if (parsed.confidence <= 1) {
       parsed.confidence = parsed.confidence * 100;
    }
    return parsed;
  } catch (error) {
    console.error("AI Analysis failed:", error);
    throw new Error("Market intelligence engine currently limited. Retrying...");
  }
}

export interface MarketSentiment {
  sentiment: 'bullish' | 'bearish' | 'neutral';
  score: number;
  reason: string;
}

export async function getMarketSentiment(): Promise<MarketSentiment> {
  try {
    if (!aiClient) {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is not set.");
      }
      aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }

    const ai = aiClient;
    const prompt = `You are a crypto market analyst. Analyze the current overall market sentiment for Bitcoin (BTC) based on general macro conditions, recent news trends, and typical crypto cycles as of the current time.
Return ONLY a JSON object with the following schema:
{
  "sentiment": "bullish" | "bearish" | "neutral",
  "score": 50,
  "reason": "A short 1-sentence explanation of current sentiment drivers based on news and trends."
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const text = response.text;
    if (!text) throw new Error("Empty response from AI");
    
    return JSON.parse(text) as MarketSentiment;
  } catch (error) {
    console.error("AI Sentiment failed:", error);
    return {
      sentiment: "neutral",
      score: 50,
      reason: "Could not fetch active market sentiment. GEMINI_API_KEY may be missing or the service is temporarily down."
    };
  }
}
