export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const apiKey = process.env.JOTFORM_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      error: "JOTFORM_API_KEY environment variable is not configured",
    });
  }

  const formId = "263483298590066";
  const filter = encodeURIComponent(JSON.stringify({ status: "ACTIVE" }));
  const url = `https://api.jotform.com/form/${formId}/submissions?apiKey=${encodeURIComponent(
    apiKey,
  )}&limit=30&orderby=created_at&filter=${filter}`;

  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      return res.status(response.status).json({
        ok: false,
        error: "Failed to fetch submissions from Jotform",
      });
    }

    const data = await response.json();
    const content = Array.isArray(data && data.content) ? data.content : [];

    const wishes = content
      .filter((sub) => !sub.status || sub.status === "ACTIVE")
      .map((sub) => {
        const answers = sub.answers || {};
        const getAnswer = (qid, fallbackName) => {
          if (answers[qid] && answers[qid].answer != null) {
            return String(answers[qid].answer).trim();
          }
          for (const k of Object.keys(answers)) {
            if (answers[k] && answers[k].name === fallbackName && answers[k].answer != null) {
              return String(answers[k].answer).trim();
            }
          }
          return "";
        };

        const side = getAnswer("3", "whichSide");
        const name = getAnswer("4", "typeA4");
        const text = getAnswer("5", "typeA5");
        const ts = sub.created_at
          ? Date.parse(sub.created_at.replace(" ", "T") + "Z") || Date.now()
          : Date.now();

        return {
          id: sub.id,
          name,
          side,
          text,
          ts,
        };
      })
      .filter((w) => w.name && w.text)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));

    return res.status(200).json({ ok: true, wishes });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: "Unexpected error fetching wishes",
    });
  }
}
