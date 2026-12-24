import { GoogleGenAI } from "@google/genai";

export const isGeminiEnabled = () => !!process.env.GEMINI_API_KEY;

let genAI: GoogleGenAI | null = null;

export const initGemini = () => {
  if (!genAI) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return genAI;
};
