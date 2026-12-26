import { Router } from "express";
import { aiChatLimiters, aiVisionLimiters } from "../middleware/rateLimiter";
import { requireVerifiedSession } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { chatBodySchema, visionBodySchema } from "../validation/schemas";
import { createErrorResponse, sendSafeServerError } from "../utils/errors";
import { isGeminiEnabled, initGemini } from "../services/ai";
import { asyncHandler } from "../utils/security";
import { validateBase64Image } from "../utils/fileSecurity";

const router = Router();

const LANG_MAP = new Map<string, string>([
  ["en", "English"],
  ["hi", "Hindi"],
  ["pa", "Punjabi"],
  ["English", "English"],
  ["Hindi", "Hindi"],
  ["Punjabi", "Punjabi"],
]);

// Chat API
router.post("/chat", requireVerifiedSession, ...aiChatLimiters, validateBody(chatBodySchema), asyncHandler(async (req, res) => {
  try {
    let { prompt, language, role } = req.body;
    
    // Sanitization
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json(createErrorResponse("Prompt must be a non-empty string.", "BAD_REQUEST"));
      return;
    }
    // Strip HTML
    prompt = prompt.replace(/<[^>]*>?/gm, '');
    prompt = prompt.trim();
    
    if (prompt.length > 2000) {
      res.status(400).json(createErrorResponse("Prompt exceeds the maximum length of 2000 characters.", "PAYLOAD_TOO_LARGE"));
      return;
    }

    language = LANG_MAP.get(String(language || "")) || "English";
    
    let systemPrompt = `You are KisanSaathi AI, a friendly agricultural assistant for Indian farmers. You help with crop advice, cattle health, weather interpretation, government schemes, and market prices. Always: 
1. Respond in the same language the farmer uses (Hindi, Punjabi, or English). The preferred language is currently: ${language}
2. Use simple, non-technical language a village farmer understands. 
3. Give practical, actionable advice specific to North India/Punjab. 
4. When recommending chemicals or medicines, mention generic names and suggest consulting a local agronomist or vet. 
5. Be warm, respectful, and encouraging. 
6. If you don't know something, say so honestly.`;

    if (role === 'consumer') {
      systemPrompt = `You are KisanSaathi Consumer Assistant, a friendly and passionate partner connecting urban and retail consumers with Indian farming produce. You help with discovering organic fruits/vegetables, explaining health benefits of regional crops (like millets and pulses), sharing recipes, and answering questions about local farm products. Always:
1. Respond in the same language the consumer uses (Hindi, Punjabi, or English). The preferred language is currently: ${language}
2. Use clear, delightful, everyday language.
3. Show strong respect and appreciation for farmers, and encourage consumers to support direct farm-to-consumer sustainability.
4. Keep the tone warm, welcoming, and inspiring.
5. If you do not know something, say so honestly.`;
    }

    let aiText = "";
    if (!isGeminiEnabled()) {
      res.status(503).json(
        createErrorResponse("The AI assistant is temporarily unavailable. Please try again later.", "SERVICE_UNAVAILABLE")
      );
      return;
    }

    try {
      const ai = initGemini();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          systemInstruction: systemPrompt,
        },
      });
      aiText = response.text || "";
    } catch (geminiError: unknown) {
      sendSafeServerError(
        res,
        "ai.chat.gemini",
        geminiError,
        "The AI assistant is temporarily unavailable. Please try again.",
        502
      );
      return;
    }

    res.json({ response: aiText, isLive: true });

  } catch (error: unknown) {
    sendSafeServerError(res, "ai.chat", error, "Could not process your message. Please try again.");
  }
}));

// Vision API
router.post("/vision", requireVerifiedSession, ...aiVisionLimiters, validateBody(visionBodySchema), asyncHandler(async (req, res) => {
  try {
    let { imageBase64, language, role } = req.body;
    
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json(createErrorResponse("Image payload is missing or invalid.", "BAD_REQUEST"));
      return;
    }
    
    const verified = validateBase64Image(imageBase64);
    if (verified.ok === false) {
      res.status(400).json(createErrorResponse(verified.error, "UNSUPPORTED_MEDIA_TYPE"));
      return;
    }
    const { mimeType, base64Data } = verified;
    
    const resolvedLang = LANG_MAP.get(String(language || "")) || "English";

    let systemPrompt = `You are an agricultural expert. Analyse this crop image.
Identify: 1) Crop type 2) Disease or pest if any 3) Severity (mild/moderate/severe) 4) Recommended treatment in simple language.
Respond in JSON format: { "crop": "name", "disease": "name or none", "severity": "mild/moderate/severe/none", "treatment": "treatment steps", "prevention": "prevention tips" }. Output the values in ${resolvedLang}.`;

    if (role === 'consumer') {
      systemPrompt = `You are an expert on organic produce and Indian agriculture. Analyze this image of farm produce or food.
Identify: 1) Produce/Item name 2) Freshness/Quality indicators 3) Nutritional benefits 4) Suggested recipe or usage.
Respond in JSON format: { "crop": "name", "disease": "freshness status", "severity": "quality score out of 10", "treatment": "nutritional benefits", "prevention": "suggested recipe/usage" }. Output the values in ${resolvedLang}.`;
    }

    let parsed = {};
    if (!isGeminiEnabled()) {
      res.status(503).json(
        createErrorResponse("Image analysis is temporarily unavailable. Please try again later.", "SERVICE_UNAVAILABLE")
      );
      return;
    }

    try {
      const ai = initGemini();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType: mimeType,
            },
          },
          systemPrompt,
        ],
        config: {
          responseMimeType: "application/json",
        },
      });
      parsed = JSON.parse(response.text || "{}");
    } catch (geminiError: unknown) {
      sendSafeServerError(
        res,
        "ai.vision.gemini",
        geminiError,
        "Could not analyze this image right now. Please try again.",
        502
      );
      return;
    }

    res.json(parsed);

  } catch (error: unknown) {
    sendSafeServerError(res, "ai.vision", error, "Could not process this image. Please try again.");
  }
}));

export default router;
