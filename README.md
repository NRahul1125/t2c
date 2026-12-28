# T2C — Timetable to Calendar

**Live app:** https://t2c-lucky-bd1e.vercel.app

Students get timetables as images and PDFs, then miss classes because nothing is in their calendar. T2C reads a timetable photo/PDF with AI and turns it into calendar reminders in under a minute — no manual typing of every class.

## How it works

1. **Upload** a timetable image (JPEG/PNG/WebP/HEIC) or PDF (under 3 MB).
2. **AI extraction** — a Vercel serverless function sends the file to Google Gemini with a strict prompt that returns structured JSON: type (class / exam / meeting), title, day or date, start/end time, room, and a confidence flag. The model is instructed never to invent subjects or rooms, and to mark unclear items as low confidence.
3. **Smart reminder rules** — recurring classes repeat until semester end with a **15-minute** reminder, exams get a **1-day** reminder, and office meetings get a **10-minute** reminder.
4. **Add to calendar** — export the extracted schedule as calendar events with those reminders built in.

## Tech stack

- **Frontend:** HTML, CSS, JavaScript (`index.html`)
- **Backend:** Vercel serverless function (`api/read.js`, Node.js)
- **AI:** Google Gemini API (structured JSON output, temperature 0, retry on 429/500/503)
- **Hosting:** Vercel

## Design decisions

- **API key stays server-side** in Vercel environment variables — never exposed in the page.
- **Files are not stored or logged** — the upload is sent to Gemini for extraction and discarded.
- **Confidence flags** so users can review anything the AI was unsure about instead of silently trusting it.
- **Input validation** — file-type allowlist and size cap before any AI call, to control cost and abuse.

## Run locally

```bash
# set GEMINI_API_KEY in your environment, then
npx vercel dev
```

## Author

**Nakidi Rahul** — [GitHub](https://github.com/NRahul1125) · [LinkedIn](https://linkedin.com/in/nakidirahul)
