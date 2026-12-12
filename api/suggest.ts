import { GoogleGenAI } from "@google/genai";
// The .js ending is how Node finds suggestionRequest.ts once Vercel has turned it into JavaScript.
import {
  buildSuggestionPrompt,
  explainFailure,
  parseSuggestionRequest,
  parseSuggestions,
  SUGGESTION_INSTRUCTIONS,
  SUGGESTION_SCHEMA,
  type SuggestionRequest,
} from "../src/suggestionRequest.js";

// Gemini 3.8 Flash often turned free requests away as too busy; this one answers quickly.
const MODEL = "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 24000;

/**
 * The iPhone app (Capacitor, at capacitor://localhost) calls this function from outside the website,
 * so its address is allowed; other websites aren't, so they can't use up the free Gemini quota.
 */
const APP_ORIGINS = ["capacitor://localhost"];

/** Headers that let the iPhone app read the answer, for requests that come from it. */
export function corsHeaders(origin: string | null): Record<string, string> {
  if (origin === null || !APP_ORIGINS.includes(origin)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

/** The browser's "may I?" check before the iPhone app's request. */
export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin")) });
}

/**
 * Runs on Vercel at /api/suggest, so the Gemini key in GEMINI_API_KEY never reaches the app on anyone's
 * phone. Only POST is exported, so Vercel answers other requests with "method not allowed" by itself.
 */
export async function POST(request: Request): Promise<Response> {
  const response = await answer(request);
  for (const [name, value] of Object.entries(corsHeaders(request.headers.get("Origin")))) {
    response.headers.set(name, value);
  }
  return response;
}

async function answer(request: Request): Promise<Response> {
  let idea: SuggestionRequest;
  try {
    idea = parseSuggestionRequest(await request.json());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "That idea couldn't be read." }, { status: 400 });
  }
  try {
    const interaction = await new GoogleGenAI({}).interactions.create(
      {
        model: MODEL,
        system_instruction: SUGGESTION_INSTRUCTIONS,
        input: buildSuggestionPrompt(idea),
        response_format: { type: "text", mime_type: "application/json", schema: SUGGESTION_SCHEMA },
        // Google doesn't need to keep this conversation, since each request stands alone.
        store: false,
      },
      // Give up before Vercel's 30-second limit, so the app gets a clear answer instead of a timeout page.
      { timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 },
    );
    return Response.json({ suggestions: parseSuggestions(interaction.output_text ?? "") });
  } catch (error) {
    const failure = explainFailure(error);
    console.error("Gemini request failed with status", failure.status);
    return Response.json({ error: failure.error }, { status: failure.status });
  }
}
