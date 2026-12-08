// Vercel serverless function: reads a timetable with Google Gemini (free tier).
// The API key lives in Vercel's environment variables, never in the page.
// The file is sent to Gemini and is not written to disk or logged.

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const MAX_CHARS = 4_000_000; // about 3 MB file before base64
const MODEL = "gemini-3.5-flash-lite";
const RETRY_CODES = [429, 500, 503];

const PROMPT = `You read school, college, or office timetables (classes, exams, meetings).
Return ONLY a JSON object, no markdown, no commentary:
{"items":[{"type":"class"|"exam"|"meeting","title":string,"day":"Monday".."Sunday" or null,"date":"YYYY-MM-DD" or null,"start":"HH:MM","end":"HH:MM","room":string or null,"confidence":"high"|"medium"|"low"}]}
Read every course or event in the document, including all text in tables and grids.
If the document has a weekly grid, the column heading is the day and the row is the time slot.
If a cell lists several courses, return one item per course.
Use 24-hour time. Never invent subjects or rooms. Set confidence to "low" for anything unclear.
For one-time exams with a visible date, set date and day to null.
If the document has a term or exam date that applies to the whole list, do not add it as an item.`;

async function callGemini(apiKey, body) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    last = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body)
    });
    if (last.ok || !RETRY_CODES.includes(last.status)) return last;
    await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
  }
  return last;
}

function extractItems(parsed) {
  // Accept {items:[...]}, a bare array, or a single object wrapped in an array
  if (Array.isArray(parsed)) {
    if (parsed.length && parsed[0] && Array.isArray(parsed[0].items)) return parsed[0].items;
    return parsed;
  }
  if (parsed && Array.isArray(parsed.items)) return parsed.items;
  return [];
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });

  const { data, mediaType } = req.body || {};
  if (!data || !ALLOWED.includes(mediaType)) {
    return res.status(400).json({ error: "Send base64 data and a supported file type" });
  }
  if (data.length > MAX_CHARS) {
    return res.status(413).json({ error: "File too large. Use a file under 3 MB." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "Server key not set" });

  try {
    const r = await callGemini(apiKey, {
      contents: [{
        parts: [
          { inline_data: { mime_type: mediaType, data } },
          { text: PROMPT }
        ]
      }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 }
    });

    if (!r.ok) {
      const detail = await r.text();
      console.error("Gemini error", r.status, detail.slice(0, 300));
      return res.status(502).json({ error: "AI service error", status: r.status });
    }

    const j = await r.json();
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    const clean = text.replace(/```json|```/g, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch (e) {
      console.error("Gemini returned non-JSON, length", clean.length);
      return res.status(502).json({ error: "Could not parse AI reply" });
    }

    const items = extractItems(parsed);
    console.log("Gemini items", items.length);
    return res.status(200).json({ items });
  } catch (e) {
    console.error("Read failed", e && e.message);
    return res.status(500).json({ error: "Could not read this timetable" });
  }
}
