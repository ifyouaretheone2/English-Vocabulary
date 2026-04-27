const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const vocab = require("./vocab.json");

const app = express();
const PORT = 3001;
const WRONG_WORDS_FILE = path.join(__dirname, "wrong-words.json");

app.use(cors());
app.use(express.json());

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function readWrongWords() {
  try {
    if (fs.existsSync(WRONG_WORDS_FILE)) {
      const data = fs.readFileSync(WRONG_WORDS_FILE, "utf8");
      return JSON.parse(data || "{}");
    }
  } catch (error) {
    console.error("Error reading wrong words:", error);
  }
  return {};
}

function writeWrongWords(wrongWords) {
  try {
    fs.writeFileSync(WRONG_WORDS_FILE, JSON.stringify(wrongWords, null, 2), "utf8");
  } catch (error) {
    console.error("Error writing wrong words:", error);
  }
}

function addToWrongWords(wordId, wrongWords) {
  if (!wrongWords[wordId]) {
    const wordItem = vocab.find((v) => v.id === wordId);
    if (wordItem) {
      wrongWords[wordId] = {
        id: wordItem.id,
        word: wordItem.word,
        meaning: wordItem.meaning,
        pos: wordItem.pos,
        synonyms: wordItem.synonyms,
        difficulty: wordItem.difficulty,
        wrongCount: 1,
        mastered: false,
        createdAt: Date.now(),
        lastWrongAt: Date.now(),
      };
    }
  } else {
    wrongWords[wordId].wrongCount++;
    wrongWords[wordId].lastWrongAt = Date.now();
  }
}

function buildDistractors(wordItem, bank, count = 3) {
  const samePosWords = bank.filter(
    (item) => item.id !== wordItem.id && item.pos === wordItem.pos
  );
  
  if (samePosWords.length >= count) {
    return shuffle(samePosWords).slice(0, count);
  }
  
  const remainingCount = count - samePosWords.length;
  const otherWords = bank.filter(
    (item) => item.id !== wordItem.id && item.pos !== wordItem.pos
  );
  
  return [...samePosWords, ...shuffle(otherWords).slice(0, remainingCount)];
}

function buildQuestion(wordItem, bank, mode = "en_to_zh") {
  if (mode === "en_to_zh") {
    const wrongChoices = buildDistractors(wordItem, bank).map((item) => item.meaning);
    const options = shuffle([wordItem.meaning, ...wrongChoices]);
    return {
      id: wordItem.id,
      word: wordItem.word,
      mode: "en_to_zh",
      options,
      correctAnswer: wordItem.meaning,
    };
  } else if (mode === "zh_to_en") {
    const wrongChoices = buildDistractors(wordItem, bank).map((item) => item.word);
    const options = shuffle([wordItem.word, ...wrongChoices]);
    return {
      id: wordItem.id,
      meaning: wordItem.meaning,
      mode: "zh_to_en",
      options,
      correctAnswer: wordItem.word,
    };
  } else if (mode === "spelling") {
    const word = wordItem.word;
    const blanks = [];
    const letters = word.split("");
    
    let blankCount = Math.ceil(letters.length * 0.4);
    if (blankCount < 1) blankCount = 1;
    
    const blankIndices = new Set();
    while (blankIndices.size < blankCount) {
      blankIndices.add(Math.floor(Math.random() * letters.length));
    }
    
    const displayLetters = letters.map((letter, index) => {
      if (blankIndices.has(index)) {
        blanks.push(index);
        return "_";
      }
      return letter;
    });
    
    return {
      id: wordItem.id,
      meaning: wordItem.meaning,
      mode: "spelling",
      display: displayLetters.join(""),
      blanks: Array.from(blankIndices),
      correctAnswer: wordItem.word,
    };
  }
  
  return null;
}

app.get("/api/quiz", (req, res) => {
  const count = Math.min(Math.max(Number(req.query.count) || 10, 1), vocab.length);
  const mode = req.query.mode || "en_to_zh";
  const difficulty = req.query.difficulty || "all";
  const wrongWordsOnly = req.query.wrongWordsOnly === "true";
  
  let selectedBank = vocab;
  
  if (difficulty !== "all") {
    selectedBank = selectedBank.filter((item) => item.difficulty === difficulty);
  }
  
  if (wrongWordsOnly) {
    const wrongWords = readWrongWords();
    const wrongWordIds = Object.keys(wrongWords)
      .filter((id) => !wrongWords[id].mastered)
      .map(Number);
    
    if (wrongWordIds.length === 0) {
      return res.json({
        total: 0,
        questions: [],
        message: "没有需要复习的错题",
      });
    }
    
    selectedBank = selectedBank.filter((item) => wrongWordIds.includes(item.id));
    
    if (selectedBank.length === 0) {
      return res.json({
        total: 0,
        questions: [],
        message: "当前筛选条件下没有错题",
      });
    }
  }
  
  if (selectedBank.length === 0) {
    return res.json({
      total: 0,
      questions: [],
      message: "当前筛选条件下没有单词",
    });
  }
  
  const actualCount = Math.min(count, selectedBank.length);
  const selected = shuffle(selectedBank).slice(0, actualCount);
  const questions = selected
    .map((item) => buildQuestion(item, vocab, mode))
    .filter(Boolean);

  res.json({
    total: questions.length,
    questions,
  });
});

app.post("/api/submit", (req, res) => {
  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
  const mode = req.body.mode || "en_to_zh";
  
  const wrongWords = readWrongWords();
  
  const result = answers.map((entry) => {
    const target = vocab.find((v) => v.id === entry.id);
    if (!target) {
      return null;
    }

    let isCorrect = false;
    if (mode === "spelling") {
      isCorrect = entry.choice?.toLowerCase() === target.word.toLowerCase();
    } else {
      isCorrect = target.meaning === entry.choice || target.word === entry.choice;
    }

    if (!isCorrect) {
      addToWrongWords(target.id, wrongWords);
    }

    return {
      id: target.id,
      word: target.word,
      correctMeaning: target.meaning,
      userChoice: entry.choice || "",
      isCorrect,
    };
  }).filter(Boolean);

  writeWrongWords(wrongWords);

  const score = result.filter((item) => item.isCorrect).length;
  const wrongItems = result.filter((item) => !item.isCorrect);

  res.json({
    total: result.length,
    score,
    accuracy: result.length ? Number(((score / result.length) * 100).toFixed(1)) : 0,
    wrongItems,
  });
});

app.get("/api/wrong-words", (_req, res) => {
  const wrongWords = readWrongWords();
  const wordList = Object.values(wrongWords).sort((a, b) => b.lastWrongAt - a.lastWrongAt);
  
  res.json({
    total: wordList.length,
    mastered: wordList.filter((w) => w.mastered).length,
    toReview: wordList.filter((w) => !w.mastered).length,
    words: wordList,
  });
});

app.post("/api/wrong-words/:id/master", (req, res) => {
  const wordId = Number(req.params.id);
  const wrongWords = readWrongWords();
  
  if (wrongWords[wordId]) {
    wrongWords[wordId].mastered = true;
    writeWrongWords(wrongWords);
    res.json({ success: true, word: wrongWords[wordId] });
  } else {
    res.status(404).json({ success: false, message: "单词不在错题本中" });
  }
});

app.post("/api/wrong-words/:id/unmaster", (req, res) => {
  const wordId = Number(req.params.id);
  const wrongWords = readWrongWords();
  
  if (wrongWords[wordId]) {
    wrongWords[wordId].mastered = false;
    writeWrongWords(wrongWords);
    res.json({ success: true, word: wrongWords[wordId] });
  } else {
    res.status(404).json({ success: false, message: "单词不在错题本中" });
  }
});

app.delete("/api/wrong-words/:id", (req, res) => {
  const wordId = Number(req.params.id);
  const wrongWords = readWrongWords();
  
  if (wrongWords[wordId]) {
    delete wrongWords[wordId];
    writeWrongWords(wrongWords);
    res.json({ success: true });
  } else {
    res.status(404).json({ success: false, message: "单词不在错题本中" });
  }
});

app.delete("/api/wrong-words", (_req, res) => {
  writeWrongWords({});
  res.json({ success: true, message: "错题本已清空" });
});

app.get("/api/vocab/stats", (_req, res) => {
  const basic = vocab.filter((v) => v.difficulty === "basic").length;
  const advanced = vocab.filter((v) => v.difficulty === "advanced").length;
  const verbs = vocab.filter((v) => v.pos === "verb").length;
  const adjectives = vocab.filter((v) => v.pos === "adjective").length;
  const nouns = vocab.filter((v) => v.pos === "noun").length;
  
  res.json({
    total: vocab.length,
    difficulty: { basic, advanced },
    pos: { verbs, adjectives, nouns },
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Vocabulary server running at http://localhost:${PORT}`);
});
