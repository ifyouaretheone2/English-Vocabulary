const express = require("express");
const cors = require("cors");
const vocab = require("./vocab.json");

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function buildQuestion(wordItem, bank) {
  const wrongChoices = shuffle(
    bank.filter((item) => item.id !== wordItem.id).map((item) => item.meaning),
  ).slice(0, 3);

  const options = shuffle([wordItem.meaning, ...wrongChoices]);
  return {
    id: wordItem.id,
    word: wordItem.word,
    options,
  };
}

app.get("/api/quiz", (req, res) => {
  const count = Math.min(Math.max(Number(req.query.count) || 10, 1), vocab.length);
  const selected = shuffle(vocab).slice(0, count);
  const questions = selected.map((item) => buildQuestion(item, vocab));

  res.json({
    total: questions.length,
    questions,
  });
});

app.post("/api/submit", (req, res) => {
  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];

  const result = answers.map((entry) => {
    const target = vocab.find((v) => v.id === entry.id);
    if (!target) {
      return null;
    }

    const isCorrect = target.meaning === entry.choice;
    return {
      id: target.id,
      word: target.word,
      correctMeaning: target.meaning,
      userChoice: entry.choice || "",
      isCorrect,
    };
  }).filter(Boolean);

  const score = result.filter((item) => item.isCorrect).length;
  const wrongItems = result.filter((item) => !item.isCorrect);

  res.json({
    total: result.length,
    score,
    accuracy: result.length ? Number(((score / result.length) * 100).toFixed(1)) : 0,
    wrongItems,
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Vocabulary server running at http://localhost:${PORT}`);
});
