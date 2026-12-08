// Vercel serverless function: reads a timetable with Google Gemini (free tier).
// The API key lives in Vercel's environment variables, never in the page.
// The file is sent to Gemini and is not written to disk or logged.

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const MAX_CHARS = 4_000_000; // about 3 MB file before base64

const PROMPT = `You read school, college, or office timetables (classes, exams, meetings).
Return ONLY valid JSON, no markdown:
{"items":[{"type":"class"|"exam"|"meeting","title":string,"day":"Monday".."Sunday" or null,"date":"YYYY-MM-DD" or null,"start":"HH:MM","end":"HH:MM","room":string or null,"confidence":"high"|"medium"|"low"}]}
Read every cell that holds a course or event. In grid timetables, use the column heading for the day and the row for the time. If a cell lists several courses, return one item per course.
Use 24-hour time. Never invent subjects or rooms. Set confidence to "low" for anything unclear. For one-time exams with a visible date, set date and day to null.`;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });

  const { data, mediaType } = req.body || {};
  if (!data || !ALLOWED.includes(mediaType)) {
    return res.status(400).json({ error: "Send base64 data and a supported file type" });
  }
  if (data.length > MAX_CHARS) {
    return res.status(413).json({ error: "File too large. Use a file under 3 MB." });
  }

  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inline_data: { mime_type: mediaType, data } },
              { text: PROMPT }
            ]
          }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 }
        })
      }
    );
        if (!r.ok) {
      const detail = await r.text();
      console.error("Gemini error", r.status, detail.slice(0, 500));
      return res.status(502).json({ error: "AI service error", status: r.status });
    }

    const j = await r.json();
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    const clean = text.replace(/```json|```/g, "").trim();
    return res.status(200).json(JSON.parse(clean));
  } catch (e) {
    // Log nothing about the file or the response, only the failure
    return res.status(500).json({ error: "Could not read this timetable" });
  }
}
