import express from "express";

const app = express();
app.use(express.json({ limit: "15mb" }));

const PORT = process.env.PORT || 8787;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

if (!OPENAI_API_KEY) {
  console.error("Missing OPENAI_API_KEY in environment.");
  process.exit(1);
}

app.get("/", (req, res) => {
  res.send("MyPet AI backend is running ✅ Use POST /analyze");
});


app.post("/analyze", async (req, res) => {
  try {
    const { imageBase64, petName, petType } = req.body || {};
    if (!imageBase64) return res.status(400).json({ error: "imageBase64 required" });

    const dataUrl = `data:image/jpeg;base64,${imageBase64}`;

    // Prompt style matches your PDF: short, empathetic, “mood summary” + meaning + insight + log prompt.
    const userText = [
      "You are MyPet AI.",
      "Analyze the pet in the image using posture, facial expression, and body language.",
      "Return JSON only with keys: moodSummary, meaning, insight.",
      "Tone: warm, friendly, emotionally intelligent, not clinical.",
      "Do NOT claim medical diagnosis. If signs could indicate sickness, say 'possible' and recommend vet.",
      petName ? `Pet name: ${petName}` : "",
      petType ? `Pet type: ${petType}` : ""
    ].filter(Boolean).join("\n");

    // OpenAI vision image input patterns are documented here. :contentReference[oaicite:3]{index=3}
    const payload = {
      model: "gpt-4.1-mini",
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: userText },
            { type: "input_image", image_url: dataUrl }
          ]
        }
      ]
    };

    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify(payload)
    });

    if (!r.ok) {
      const t = await r.text();
      return res.status(r.status).send(t);
    }

    const out = await r.json();

    // Try to extract text output; then parse JSON from it.
    const text =
      out.output_text ||
      (out.output?.[0]?.content?.find((c) => c.type === "output_text")?.text ?? "");

    let json;
    try {
      json = JSON.parse(text);
    } catch {
      // If model returned extra text, attempt to locate JSON
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      json = start >= 0 && end > start ? JSON.parse(text.slice(start, end + 1)) : null;
    }

    if (!json) {
      return res.status(500).json({ error: "Could not parse model JSON", raw: text });
    }

    return res.json({
      moodSummary: json.moodSummary ?? "",
      meaning: json.meaning ?? "",
      insight: json.insight ?? ""
    });
  } catch (e) {
    return res.status(500).json({ error: e?.message ?? String(e) });
  }
});

app.listen(PORT, () => console.log(`MyPet AI backend running on http://localhost:${PORT}`));
