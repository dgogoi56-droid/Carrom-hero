if ((globalThis as unknown as { __dirname?: string }).__dirname === '.') {
  delete (globalThis as unknown as { __dirname?: string }).__dirname;
}
import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  keyTakeaways: string[];
  category: "Championships" | "Rules & Federation" | "Player Spotlight";
  sourceName: string;
  sourceUrl: string | null;
  publishedDate: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

interface NewsPayload {
  topic: string;
  provider: "gemini_search" | "google_news_rss";
  articles: NewsArticle[];
  groundingSources: GroundingSource[];
  lastUpdatedAt: string;
  nextRefreshAt: string;
  cached: boolean;
}

const CACHE_TTL_MS = 15 * 60 * 1000; // Auto-refresh cache every 15 minutes
const GEMINI_COOLDOWN_MS = 10 * 60 * 1000;
const newsCache = new Map<string, { payload: NewsPayload; expiresAt: number }>();
let geminiCooldownUntil = 0;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function extractJsonArray(rawText: string): unknown[] {
  const cleaned = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Search response did not contain a structured article list.");
  }

  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(parsed)) {
    throw new Error("Expected an array of articles.");
  }
  return parsed;
}

function isValidHttpUrl(url: unknown): url is string {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function normalizeCategory(
  raw: unknown
): "Championships" | "Rules & Federation" | "Player Spotlight" {
  const str = String(raw || "").toLowerCase();
  if (
    str.includes("rule") ||
    str.includes("federation") ||
    str.includes("icf") ||
    str.includes("aicf")
  ) {
    return "Rules & Federation";
  }
  if (
    str.includes("player") ||
    str.includes("spotlight") ||
    str.includes("athlete") ||
    str.includes("champion")
  ) {
    return "Player Spotlight";
  }
  return "Championships";
}

function inferCategoryFromTitle(
  title: string,
  topic: string
): "Championships" | "Rules & Federation" | "Player Spotlight" {
  if (topic === "rules") return "Rules & Federation";
  if (topic === "players") return "Player Spotlight";
  const lower = title.toLowerCase();
  if (
    lower.includes("federation") ||
    lower.includes("icf") ||
    lower.includes("aicf") ||
    lower.includes("rule") ||
    lower.includes("association")
  ) {
    return "Rules & Federation";
  }
  if (
    lower.includes("champion") &&
    !lower.includes("championship")
  ) {
    return "Player Spotlight";
  }
  return "Championships";
}

function getTopicPrompt(topic: string): string {
  switch (topic) {
    case "tournaments":
      return "Focus specifically on recent and upcoming Carrom championships, World Carrom Championship, Asian Carrom Championship, All India Carrom Federation (AICF) Senior National and Federation Cup results and schedules.";
    case "rules":
      return "Focus specifically on International Carrom Federation (ICF) Laws of Carrom, All India Carrom Federation (AICF) tournament circulars, regulations, rankings updates, and federation announcements.";
    case "players":
      return "Focus specifically on Carrom athlete profiles, champions, milestones, and tournament performances (such as Rashmi Kumari, Prashant More, K. Srinivas, S. Ilavazhagi, and international Carrom winners).";
    default:
      return "Cover a balanced mix of recent and upcoming Carrom championships (ICF World Cup, Asian Carrom, AICF Senior Nationals), federation/rule announcements, and notable player achievements.";
  }
}

function getRssQueryForTopic(topic: string): string {
  switch (topic) {
    case "tournaments":
      return 'carrom tournament OR "carrom championship" OR "National Carrom"';
    case "rules":
      return '"All India Carrom Federation" OR "International Carrom Federation" OR "carrom association"';
    case "players":
      return '"carrom champion" OR "carrom player" OR "Rashmi Kumari" OR "Prashant More"';
    default:
      return 'carrom tournament OR "carrom championship" OR "Carrom Federation"';
  }
}

function formatPubDate(rawDate: string): { display: string; timestamp: number } {
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return { display: rawDate.trim() || "Recent", timestamp: 0 };
  }
  return {
    display: parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    timestamp: parsed.getTime(),
  };
}

async function fetchGoogleNewsCarromRss(topic: string): Promise<NewsPayload> {
  const query = getRssQueryForTopic(topic);
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    query
  )}&hl=en-IN&gl=IN&ceid=IN:en`;

  const response = await fetch(rssUrl, {
    headers: {
      "User-Agent": "CARROMHERO-NewsSync/1.0",
      Accept: "application/rss+xml, application/xml, text/xml",
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`News feed returned status ${response.status}`);
  }

  const xml = await response.text();
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

  const parsedItems: Array<{ article: NewsArticle; sortTs: number; sourceHome?: string }> = [];
  const seenTitles = new Set<string>();

  for (let i = 0; i < itemMatches.length && parsedItems.length < 10; i++) {
    const block = itemMatches[i];
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "";
    const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "";
    const rawPubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || "";
    const sourceMatch = block.match(/<source(?:\s+url="([^"]*)")?[^>]*>([\s\S]*?)<\/source>/);

    const sourceHome = sourceMatch?.[1] ? decodeHtmlEntities(sourceMatch[1].trim()) : undefined;
    let sourceName = decodeHtmlEntities(sourceMatch?.[2]?.trim() || "Carrom News");
    if (isValidHttpUrl(sourceName)) {
      sourceName = new URL(sourceName).hostname.replace(/^www\./, "");
    }

    let cleanTitle = decodeHtmlEntities(rawTitle.trim());
    // Google News appends " - Publisher" to <title>
    const suffix = ` - ${sourceName}`;
    if (cleanTitle.endsWith(suffix)) {
      cleanTitle = cleanTitle.slice(0, -suffix.length).trim();
    } else {
      const lastDash = cleanTitle.lastIndexOf(" - ");
      if (lastDash > 20) {
        cleanTitle = cleanTitle.slice(0, lastDash).trim();
      }
    }

    const dedupeKey = cleanTitle.toLowerCase();
    if (!cleanTitle || seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);

    const { display: publishedDate, timestamp } = formatPubDate(rawPubDate);
    const resolvedUrl = isValidHttpUrl(rawLink.trim()) ? rawLink.trim() : null;
    const category = inferCategoryFromTitle(cleanTitle, topic);

    parsedItems.push({
      sortTs: timestamp,
      sourceHome,
      article: {
        id: `rss-${topic}-${i}-${timestamp || Date.now()}`,
        title: cleanTitle,
        summary: `Reported by ${sourceName} on ${publishedDate}. Coverage of ${cleanTitle}.`,
        keyTakeaways: [
          `Published by ${sourceName} (${publishedDate})`,
          `Category: ${category}`,
        ],
        category,
        sourceName,
        sourceUrl: resolvedUrl,
        publishedDate,
      },
    });
  }

  if (parsedItems.length === 0) {
    throw new Error("No Carrom news articles found in live feed.");
  }

  parsedItems.sort((a, b) => b.sortTs - a.sortTs);
  const topItems = parsedItems.slice(0, 6);

  const groundingSources: GroundingSource[] = [];
  const seenSources = new Set<string>();
  for (const item of topItems) {
    const uri = item.sourceHome || item.article.sourceUrl;
    if (uri && !seenSources.has(item.article.sourceName)) {
      seenSources.add(item.article.sourceName);
      groundingSources.push({
        title: item.article.sourceName,
        uri,
      });
    }
  }

  const now = Date.now();
  return {
    topic,
    provider: "google_news_rss",
    articles: topItems.map((x) => x.article),
    groundingSources,
    lastUpdatedAt: new Date(now).toISOString(),
    nextRefreshAt: new Date(now + CACHE_TTL_MS).toISOString(),
    cached: false,
  };
}

async function fetchGroundedCarromNews(topic: string): Promise<NewsPayload> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const topicGuidance = getTopicPrompt(topic);

  const prompt = `Today's date is ${todayStr}. Using Google Search, find 5 accurate, factual, real-world Carrom (the cue/table strike-and-pocket board sport) news stories, tournament reports, federation announcements, or feature articles.

${topicGuidance}

Strict accuracy rules:
1. Only include facts, dates, winners, venues, and federation details verified from your search results. Never fabricate match scores, dates, or URLs.
2. Return ONLY a valid JSON array of 5 objects with these exact fields:
   - "title": concise, accurate headline (string)
   - "summary": 2-3 sentence factual summary of the article/news (string)
   - "keyTakeaways": array of 2-3 short factual bullet strings
   - "category": one of "Championships", "Rules & Federation", or "Player Spotlight"
   - "sourceName": publisher or federation name
   - "sourceUrl": the direct source URL from search results if known, otherwise empty string ""
   - "publishedDate": actual publication or event date string`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      systemInstruction:
        "You are a factual sports news editor specializing in the sport of Carrom (ICF/AICF). Always verify facts through Google Search grounding and return strictly valid JSON without extra commentary.",
    },
  });

  const text = response.text || "";
  const rawItems = extractJsonArray(text);

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundingSources: GroundingSource[] = [];
  const seenUris = new Set<string>();

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (isValidHttpUrl(uri) && !seenUris.has(uri)) {
      seenUris.add(uri);
      groundingSources.push({
        title: title?.trim() || new URL(uri).hostname,
        uri,
      });
    }
  }

  const articles: NewsArticle[] = rawItems.slice(0, 6).map((item, idx) => {
    const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const rawUrl = rec.sourceUrl;
    const fallbackSource = groundingSources[idx] || groundingSources[0];
    const resolvedUrl = isValidHttpUrl(rawUrl)
      ? rawUrl.trim()
      : fallbackSource?.uri || null;

    const takeaways = Array.isArray(rec.keyTakeaways)
      ? rec.keyTakeaways.map((t) => String(t).trim()).filter(Boolean).slice(0, 3)
      : [];

    return {
      id: `news-${topic}-${Date.now()}-${idx}`,
      title: String(rec.title || "Carrom Championship Update").trim(),
      summary: String(rec.summary || "").trim(),
      keyTakeaways: takeaways,
      category: normalizeCategory(rec.category),
      sourceName: String(rec.sourceName || fallbackSource?.title || "Carrom Press").trim(),
      sourceUrl: resolvedUrl,
      publishedDate: String(rec.publishedDate || todayStr).trim(),
    };
  });

  const now = Date.now();
  return {
    topic,
    provider: "gemini_search",
    articles,
    groundingSources: groundingSources.slice(0, 8),
    lastUpdatedAt: new Date(now).toISOString(),
    nextRefreshAt: new Date(now + CACHE_TTL_MS).toISOString(),
    cached: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Grounded Carrom News & Articles endpoint (Gemini Search Grounding + Live Google News RSS fallback)
  app.get("/api/carrom-news", async (req, res) => {
    const rawTopic = String(req.query.topic || "all").toLowerCase();
    const topic = ["all", "tournaments", "rules", "players"].includes(rawTopic)
      ? rawTopic
      : "all";
    const forceRefresh = req.query.force === "true";

    const cachedEntry = newsCache.get(topic);
    if (!forceRefresh && cachedEntry && cachedEntry.expiresAt > Date.now()) {
      res.json({
        ...cachedEntry.payload,
        cached: true,
      });
      return;
    }

    // Try Gemini Google Search Grounding first when available and not on cooldown
    if (process.env.GEMINI_API_KEY && Date.now() >= geminiCooldownUntil) {
      try {
        const payload = await fetchGroundedCarromNews(topic);
        newsCache.set(topic, {
          payload,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        res.json(payload);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isQuota = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
        geminiCooldownUntil = Date.now() + (isQuota ? 30 * 60 * 1000 : GEMINI_COOLDOWN_MS);
        console.info("Carrom news notice: Gemini search fallback active; serving live Google News RSS.");
      }
    }

    // Fallback to live Google News RSS feed for real-time verified Carrom headlines
    try {
      const rssPayload = await fetchGoogleNewsCarromRss(topic);
      newsCache.set(topic, {
        payload: rssPayload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      res.json(rssPayload);
    } catch (rssErr) {
      console.error("Live Carrom RSS fetch error:", rssErr);

      if (cachedEntry) {
        res.json({
          ...cachedEntry.payload,
          cached: true,
        });
        return;
      }

      const message =
        rssErr instanceof Error
          ? rssErr.message
          : "Unable to fetch live carrom news right now.";
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`CARROMHERO server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
