<script setup>
import { computed, ref, onMounted } from "vue";

const status = ref("idle");
const loading = ref(false);
const errorMessage = ref("");
const questions = ref([]);
const userAnswers = ref({});
const result = ref(null);
const questionCount = ref(10);
const quizMode = ref("en_to_zh");
const difficulty = ref("all");
const wrongWordsOnly = ref(false);
const wrongWords = ref({ total: 0, mastered: 0, toReview: 0, words: [] });
const wrongWordsFilter = ref("all");

const answeredCount = computed(
  () => Object.keys(userAnswers.value).filter((key) => userAnswers.value[key]).length,
);

const canSubmit = computed(() => {
  if (quizMode.value === "spelling") {
    return questions.value.length > 0 && answeredCount.value === questions.value.length;
  }
  return answeredCount.value === questions.value.length && questions.value.length > 0;
});

const filteredWrongWords = computed(() => {
  if (wrongWordsFilter.value === "mastered") {
    return wrongWords.value.words.filter((w) => w.mastered);
  } else if (wrongWordsFilter.value === "toReview") {
    return wrongWords.value.words.filter((w) => !w.mastered);
  }
  return wrongWords.value.words;
});

async function fetchWrongWords() {
  try {
    const response = await fetch("/api/wrong-words");
    if (response.ok) {
      wrongWords.value = await response.json();
    }
  } catch (error) {
    console.error("Failed to fetch wrong words:", error);
  }
}

async function startQuiz() {
  loading.value = true;
  errorMessage.value = "";
  result.value = null;
  userAnswers.value = {};

  try {
    let url = `/api/quiz?count=${questionCount.value}&mode=${quizMode.value}&difficulty=${difficulty.value}`;
    if (wrongWordsOnly.value) {
      url += "&wrongWordsOnly=true";
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error("获取题目失败");
    }
    const data = await response.json();

    if (data.total === 0) {
      errorMessage.value = data.message || "没有可用的题目";
      status.value = "error";
      return;
    }

    questions.value = data.questions || [];
    questions.value.forEach((q) => {
      if (quizMode.value === "spelling") {
        userAnswers.value[q.id] = q.display;
      }
    });
    status.value = "quiz";
  } catch (error) {
    errorMessage.value = error.message || "服务不可用，请检查后端是否启动";
    status.value = "error";
  } finally {
    loading.value = false;
  }
}

async function submitQuiz() {
  if (!canSubmit.value) return;
  loading.value = true;
  errorMessage.value = "";

  try {
    const answers = questions.value.map((item) => ({
      id: item.id,
      choice: quizMode.value === "spelling" 
        ? userAnswers.value[item.id] 
        : userAnswers.value[item.id] || "",
    }));

    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers, mode: quizMode.value }),
    });

    if (!response.ok) {
      throw new Error("提交失败");
    }

    result.value = await response.json();
    await fetchWrongWords();
    status.value = "result";
  } catch (error) {
    errorMessage.value = error.message || "提交失败，请稍后再试";
  } finally {
    loading.value = false;
  }
}

async function markMastered(wordId, mastered) {
  try {
    const endpoint = mastered ? "master" : "unmaster";
    const response = await fetch(`/api/wrong-words/${wordId}/${endpoint}`, {
      method: "POST",
    });
    if (response.ok) {
      await fetchWrongWords();
    }
  } catch (error) {
    console.error("Failed to update mastery status:", error);
  }
}

async function removeWrongWord(wordId) {
  try {
    const response = await fetch(`/api/wrong-words/${wordId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      await fetchWrongWords();
    }
  } catch (error) {
    console.error("Failed to remove wrong word:", error);
  }
}

async function clearWrongWords() {
  try {
    const response = await fetch("/api/wrong-words", {
      method: "DELETE",
    });
    if (response.ok) {
      await fetchWrongWords();
    }
  } catch (error) {
    console.error("Failed to clear wrong words:", error);
  }
}

function startReviewWrongWords() {
  wrongWordsOnly.value = true;
  status.value = "idle";
}

function resetAll() {
  status.value = "idle";
  loading.value = false;
  errorMessage.value = "";
  questions.value = [];
  userAnswers.value = {};
  result.value = null;
  wrongWordsOnly.value = false;
}

function goToWrongWords() {
  status.value = "wrongWords";
}

function updateSpellingAnswer(questionId, value) {
  userAnswers.value[questionId] = value;
}

onMounted(() => {
  fetchWrongWords();
});
</script>

<template>
  <div class="page">
    <div class="card">
      <h1>英语词汇刷题系统</h1>
      <p class="desc">Node.js + Vue | 无数据库 | 本地词库随机出题</p>

      <div class="nav-bar">
        <button 
          :class="{ active: status === 'idle' || status === 'quiz' || status === 'result' || status === 'error' }"
          @click="resetAll"
        >
          刷题
        </button>
        <button 
          :class="{ active: status === 'wrongWords' }"
          @click="goToWrongWords"
        >
          错题本 <span class="badge">{{ wrongWords.toReview }}</span>
        </button>
      </div>

      <p v-if="errorMessage && status !== 'wrongWords'" class="error">{{ errorMessage }}</p>

      <section v-if="status === 'idle' || status === 'error'" class="start-panel">
        <div class="settings-group">
          <h3>练习模式</h3>
          <div class="mode-options">
            <label class="mode-option">
              <input v-model="quizMode" type="radio" value="en_to_zh" />
              <span>英 -> 中</span>
            </label>
            <label class="mode-option">
              <input v-model="quizMode" type="radio" value="zh_to_en" />
              <span>中 -> 英</span>
            </label>
            <label class="mode-option">
              <input v-model="quizMode" type="radio" value="spelling" />
              <span>拼写填空</span>
            </label>
          </div>
        </div>

        <div class="settings-group">
          <h3>难度级别</h3>
          <div class="difficulty-options">
            <label class="difficulty-option">
              <input v-model="difficulty" type="radio" value="all" />
              <span>全部</span>
            </label>
            <label class="difficulty-option">
              <input v-model="difficulty" type="radio" value="basic" />
              <span>基础</span>
            </label>
            <label class="difficulty-option">
              <input v-model="difficulty" type="radio" value="advanced" />
              <span>进阶</span>
            </label>
          </div>
        </div>

        <div class="settings-group">
          <h3>题目数量</h3>
          <div class="count-options">
            <label class="count-option">
              <input v-model.number="questionCount" type="radio" :value="5" />
              <span>5 题</span>
            </label>
            <label class="count-option">
              <input v-model.number="questionCount" type="radio" :value="10" />
              <span>10 题</span>
            </label>
            <label class="count-option">
              <input v-model.number="questionCount" type="radio" :value="15" />
              <span>15 题</span>
            </label>
          </div>
        </div>

        <div class="settings-group" v-if="wrongWords.toReview > 0">
          <label class="checkbox-option">
            <input v-model="wrongWordsOnly" type="checkbox" />
            <span>只刷错题 ({{ wrongWords.toReview }} 题待复习)</span>
          </label>
        </div>

        <button :disabled="loading" @click="startQuiz" class="start-btn">
          {{ loading ? "加载中..." : (wrongWordsOnly ? "开始复习错题" : "开始刷题") }}
        </button>
      </section>

      <section v-else-if="status === 'quiz'" class="quiz-panel">
        <div class="quiz-header">
          <p class="progress">已作答 {{ answeredCount }} / {{ questions.length }}</p>
          <p class="mode-badge">
            <span v-if="quizMode === 'en_to_zh'">模式：英 -> 中</span>
            <span v-else-if="quizMode === 'zh_to_en'">模式：中 -> 英</span>
            <span v-else>模式：拼写填空</span>
          </p>
        </div>

        <div v-for="(q, index) in questions" :key="q.id" class="question">
          <div v-if="q.mode === 'en_to_zh'">
            <h3>{{ index + 1 }}. {{ q.word }} 的中文意思是？</h3>
            <div class="options">
              <label v-for="opt in q.options" :key="opt" class="option-item">
                <input v-model="userAnswers[q.id]" :value="opt" type="radio" />
                <span>{{ opt }}</span>
              </label>
            </div>
          </div>

          <div v-else-if="q.mode === 'zh_to_en'">
            <h3>{{ index + 1 }}. "{{ q.meaning }}" 的英文是？</h3>
            <div class="options">
              <label v-for="opt in q.options" :key="opt" class="option-item">
                <input v-model="userAnswers[q.id]" :value="opt" type="radio" />
                <span>{{ opt }}</span>
              </label>
            </div>
          </div>

          <div v-else-if="q.mode === 'spelling'">
            <h3>{{ index + 1 }}. "{{ q.meaning }}" 拼写填空</h3>
            <div class="spelling-input">
              <input 
                type="text" 
                :value="userAnswers[q.id]"
                @input="updateSpellingAnswer(q.id, ($event.target).value)"
                placeholder="输入完整单词..."
                class="spelling-field"
              />
              <p class="hint">提示：{{ q.display }}</p>
            </div>
          </div>
        </div>

        <button :disabled="loading || !canSubmit" @click="submitQuiz" class="submit-btn">
          {{ loading ? "提交中..." : "提交并查看结果" }}
        </button>
      </section>

      <section v-else-if="status === 'result' && result" class="result-panel">
        <h2>本次成绩</h2>
        <div class="score-display">
          <div class="score-item">
            <span class="score-number">{{ result.score }}</span>
            <span class="score-label">得分</span>
          </div>
          <div class="score-item">
            <span class="score-number">{{ result.accuracy }}%</span>
            <span class="score-label">正确率</span>
          </div>
          <div class="score-item">
            <span class="score-number">{{ result.total }}</span>
            <span class="score-label">总题数</span>
          </div>
        </div>

        <div v-if="result.wrongItems.length > 0" class="wrong-list">
          <h3>错题回顾</h3>
          <ul>
            <li v-for="item in result.wrongItems" :key="item.id">
              <strong>{{ item.word }}</strong>：
              你的答案是「{{ item.userChoice || "未作答" }}」，正确答案是「{{ item.correctMeaning }}」
            </li>
          </ul>
        </div>
        <p v-else class="perfect">全对，太棒了！</p>

        <div class="actions">
          <button @click="startQuiz">再来一组</button>
          <button v-if="result.wrongItems.length > 0" @click="startReviewWrongWords" class="secondary">
            只刷错题
          </button>
          <button @click="resetAll" class="secondary">返回首页</button>
        </div>
      </section>

      <section v-else-if="status === 'wrongWords'" class="wrong-words-panel">
        <div class="wrong-words-header">
          <h2>错题本</h2>
          <div class="stats-row">
            <span class="stat-item">总计：<strong>{{ wrongWords.total }}</strong></span>
            <span class="stat-item to-review">待复习：<strong>{{ wrongWords.toReview }}</strong></span>
            <span class="stat-item mastered">已掌握：<strong>{{ wrongWords.mastered }}</strong></span>
          </div>
        </div>

        <div class="wrong-words-controls">
          <div class="filter-options">
            <button 
              :class="{ active: wrongWordsFilter === 'all' }"
              @click="wrongWordsFilter = 'all'"
            >
              全部
            </button>
            <button 
              :class="{ active: wrongWordsFilter === 'toReview' }"
              @click="wrongWordsFilter = 'toReview'"
            >
              待复习 ({{ wrongWords.toReview }})
            </button>
            <button 
              :class="{ active: wrongWordsFilter === 'mastered' }"
              @click="wrongWordsFilter = 'mastered'"
            >
              已掌握 ({{ wrongWords.mastered }})
            </button>
          </div>
          <div class="action-buttons">
            <button 
              v-if="wrongWords.toReview > 0"
              @click="startReviewWrongWords"
              class="primary"
            >
              开始复习错题
            </button>
            <button 
              v-if="wrongWords.total > 0"
              @click="clearWrongWords"
              class="danger"
            >
              清空错题本
            </button>
          </div>
        </div>

        <div v-if="filteredWrongWords.length === 0" class="empty-state">
          <p>暂无错题记录</p>
          <button @click="resetAll" class="secondary">去刷题</button>
        </div>

        <div v-else class="wrong-words-list">
          <div v-for="word in filteredWrongWords" :key="word.id" class="wrong-word-item" :class="{ mastered: word.mastered }">
            <div class="word-info">
              <h4 class="word-text">{{ word.word }}</h4>
              <p class="word-meaning">{{ word.meaning }}</p>
              <div class="word-meta">
                <span class="meta-tag">{{ word.pos }}</span>
                <span class="meta-tag" :class="word.difficulty">
                  {{ word.difficulty === 'basic' ? '基础' : '进阶' }}
                </span>
                <span class="meta-tag">错误 {{ word.wrongCount }} 次</span>
              </div>
            </div>
            <div class="word-actions">
              <button 
                v-if="!word.mastered"
                @click="markMastered(word.id, true)"
                class="master-btn"
              >
                标记掌握
              </button>
              <button 
                v-else
                @click="markMastered(word.id, false)"
                class="unmaster-btn"
              >
                取消掌握
              </button>
              <button 
                @click="removeWrongWord(word.id)"
                class="remove-btn"
              >
                删除
              </button>
            </div>
          </div>
        </div>

        <div class="back-btn-container">
          <button @click="resetAll" class="secondary">返回刷题</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  min-height: 100vh;
  padding: 20px;
}

.page {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  min-height: 100vh;
}

.card {
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  padding: 40px;
  width: 100%;
  max-width: 700px;
}

h1 {
  color: #1a202c;
  font-size: 28px;
  font-weight: 700;
  text-align: center;
  margin-bottom: 8px;
}

.desc {
  color: #718096;
  text-align: center;
  font-size: 14px;
  margin-bottom: 24px;
}

.nav-bar {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 24px;
  border-bottom: 2px solid #e2e8f0;
  padding-bottom: 16px;
}

.nav-bar button {
  padding: 10px 20px;
  border: none;
  background: #edf2f7;
  color: #4a5568;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}

.nav-bar button:hover {
  background: #e2e8f0;
}

.nav-bar button.active {
  background: #667eea;
  color: white;
}

.badge {
  background: #f56565;
  color: white;
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 10px;
  margin-left: 4px;
}

.error {
  background: #fed7d7;
  color: #c53030;
  padding: 12px 16px;
  border-radius: 8px;
  margin-bottom: 16px;
  font-size: 14px;
}

.start-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.settings-group {
  background: #f7fafc;
  border-radius: 12px;
  padding: 20px;
}

.settings-group h3 {
  color: #2d3748;
  font-size: 16px;
  margin-bottom: 12px;
}

.mode-options,
.difficulty-options,
.count-options {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.mode-option,
.difficulty-option,
.count-option {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 10px 16px;
  background: white;
  border-radius: 8px;
  border: 2px solid #e2e8f0;
  transition: all 0.2s;
}

.mode-option:hover,
.difficulty-option:hover,
.count-option:hover {
  border-color: #cbd5e0;
}

.mode-option:has(input:checked),
.difficulty-option:has(input:checked),
.count-option:has(input:checked) {
  border-color: #667eea;
  background: #eef2ff;
}

.mode-option input,
.difficulty-option input,
.count-option input {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.mode-option span,
.difficulty-option span,
.count-option span {
  color: #2d3748;
  font-size: 14px;
  font-weight: 500;
}

.checkbox-option {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  padding: 12px 16px;
  background: white;
  border-radius: 8px;
  border: 2px solid #e2e8f0;
  transition: all 0.2s;
}

.checkbox-option:hover {
  border-color: #cbd5e0;
}

.checkbox-option input {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.checkbox-option span {
  color: #2d3748;
  font-size: 14px;
  font-weight: 500;
}

.start-btn {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  padding: 16px 32px;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  margin-top: 8px;
}

.start-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 10px 20px rgba(102, 126, 234, 0.3);
}

.start-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.quiz-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.quiz-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.progress {
  color: #4a5568;
  font-size: 14px;
  font-weight: 500;
}

.mode-badge {
  background: #eef2ff;
  color: #667eea;
  padding: 6px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
}

.question {
  background: #f7fafc;
  border-radius: 12px;
  padding: 20px;
}

.question h3 {
  color: #1a202c;
  font-size: 18px;
  margin-bottom: 16px;
}

.options {
  display: grid;
  gap: 10px;
}

.option-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: white;
  border-radius: 8px;
  border: 2px solid #e2e8f0;
  cursor: pointer;
  transition: all 0.2s;
}

.option-item:hover {
  border-color: #cbd5e0;
  background: #f7fafc;
}

.option-item:has(input:checked) {
  border-color: #667eea;
  background: #eef2ff;
}

.option-item input {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.option-item span {
  color: #2d3748;
  font-size: 15px;
}

.spelling-input {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.spelling-field {
  padding: 14px 16px;
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  font-size: 18px;
  font-family: monospace;
  transition: all 0.2s;
}

.spelling-field:focus {
  outline: none;
  border-color: #667eea;
  box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.2);
}

.hint {
  color: #718096;
  font-size: 14px;
  font-family: monospace;
  letter-spacing: 4px;
}

.submit-btn {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  padding: 14px 28px;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  margin-top: 8px;
}

.submit-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 10px 20px rgba(102, 126, 234, 0.3);
}

.submit-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.result-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.result-panel h2 {
  color: #1a202c;
  font-size: 24px;
  text-align: center;
}

.score-display {
  display: flex;
  justify-content: space-around;
  background: #f7fafc;
  border-radius: 12px;
  padding: 24px;
}

.score-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.score-number {
  font-size: 36px;
  font-weight: 700;
  color: #667eea;
}

.score-label {
  font-size: 14px;
  color: #718096;
}

.wrong-list {
  background: #fff5f5;
  border-radius: 12px;
  padding: 20px;
}

.wrong-list h3 {
  color: #c53030;
  font-size: 16px;
  margin-bottom: 12px;
}

.wrong-list ul {
  list-style: none;
}

.wrong-list li {
  color: #742a2a;
  padding: 10px 0;
  border-bottom: 1px solid #fed7d7;
  font-size: 14px;
}

.wrong-list li:last-child {
  border-bottom: none;
}

.wrong-list li strong {
  color: #c53030;
}

.perfect {
  background: #f0fff4;
  color: #276749;
  text-align: center;
  padding: 20px;
  border-radius: 12px;
  font-weight: 600;
  font-size: 16px;
}

.actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.actions button {
  flex: 1;
  min-width: 120px;
  padding: 14px 20px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.actions button:not(.secondary) {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.actions button.secondary {
  background: #edf2f7;
  color: #4a5568;
}

.actions button:hover {
  transform: translateY(-1px);
}

.wrong-words-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.wrong-words-header {
  text-align: center;
}

.wrong-words-header h2 {
  color: #1a202c;
  font-size: 24px;
  margin-bottom: 12px;
}

.stats-row {
  display: flex;
  justify-content: center;
  gap: 24px;
}

.stat-item {
  font-size: 14px;
  color: #4a5568;
}

.stat-item strong {
  color: #1a202c;
  font-size: 18px;
}

.stat-item.to-review strong {
  color: #f56565;
}

.stat-item.mastered strong {
  color: #38a169;
}

.wrong-words-controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  background: #f7fafc;
  padding: 16px;
  border-radius: 12px;
}

.filter-options {
  display: flex;
  gap: 8px;
}

.filter-options button {
  padding: 8px 16px;
  border: none;
  background: white;
  color: #4a5568;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  border: 2px solid #e2e8f0;
}

.filter-options button:hover {
  border-color: #cbd5e0;
}

.filter-options button.active {
  background: #667eea;
  color: white;
  border-color: #667eea;
}

.action-buttons {
  display: flex;
  gap: 8px;
}

.action-buttons button {
  padding: 8px 16px;
  border: none;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.action-buttons button.primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.action-buttons button.danger {
  background: #feb2b2;
  color: #c53030;
}

.empty-state {
  text-align: center;
  padding: 40px;
  color: #718096;
}

.empty-state p {
  margin-bottom: 16px;
  font-size: 16px;
}

.wrong-words-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 4px;
}

.wrong-word-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 16px;
  background: #f7fafc;
  border-radius: 12px;
  border-left: 4px solid #f56565;
  transition: all 0.2s;
}

.wrong-word-item.mastered {
  border-left-color: #38a169;
  opacity: 0.7;
}

.word-info {
  flex: 1;
}

.word-text {
  color: #1a202c;
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 4px;
}

.word-meaning {
  color: #4a5568;
  font-size: 14px;
  margin-bottom: 8px;
}

.word-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.meta-tag {
  font-size: 11px;
  padding: 3px 8px;
  background: white;
  border-radius: 12px;
  color: #718096;
  border: 1px solid #e2e8f0;
}

.meta-tag.basic {
  background: #f0fff4;
  color: #38a169;
  border-color: #9ae6b4;
}

.meta-tag.advanced {
  background: #fed7d7;
  color: #c53030;
  border-color: #feb2b2;
}

.word-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.word-actions button {
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.master-btn {
  background: #c6f6d5;
  color: #276749;
}

.unmaster-btn {
  background: #feebc8;
  color: #9c4221;
}

.remove-btn {
  background: #fed7d7;
  color: #c53030;
}

.back-btn-container {
  text-align: center;
  margin-top: 8px;
}

.back-btn-container button.secondary {
  background: #edf2f7;
  color: #4a5568;
  border: none;
  padding: 12px 24px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.back-btn-container button:hover {
  background: #e2e8f0;
}
</style>
