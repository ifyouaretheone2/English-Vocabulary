<script setup>
import { computed, ref } from "vue";

const status = ref("idle");
const loading = ref(false);
const errorMessage = ref("");
const questions = ref([]);
const userAnswers = ref({});
const result = ref(null);
const questionCount = ref(10);

const answeredCount = computed(
  () => Object.keys(userAnswers.value).filter((key) => userAnswers.value[key]).length,
);

const canSubmit = computed(() => answeredCount.value === questions.value.length && questions.value.length > 0);

async function startQuiz() {
  loading.value = true;
  errorMessage.value = "";
  result.value = null;
  userAnswers.value = {};

  try {
    const response = await fetch(`/api/quiz?count=${questionCount.value}`);
    if (!response.ok) {
      throw new Error("获取题目失败");
    }
    const data = await response.json();
    questions.value = data.questions || [];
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
      choice: userAnswers.value[item.id] || "",
    }));

    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers }),
    });

    if (!response.ok) {
      throw new Error("提交失败");
    }

    result.value = await response.json();
    status.value = "result";
  } catch (error) {
    errorMessage.value = error.message || "提交失败，请稍后再试";
  } finally {
    loading.value = false;
  }
}

function resetAll() {
  status.value = "idle";
  loading.value = false;
  errorMessage.value = "";
  questions.value = [];
  userAnswers.value = {};
  result.value = null;
}
</script>

<template>
  <div class="page">
    <div class="card">
      <h1>英语词汇刷题系统</h1>
      <p class="desc">Node.js + Vue | 无数据库 | 本地词库随机出题</p>

      <p v-if="errorMessage" class="error">{{ errorMessage }}</p>

      <section v-if="status === 'idle' || status === 'error'" class="start-panel">
        <label>
          题目数量：
          <select v-model.number="questionCount">
            <option :value="5">5 题</option>
            <option :value="10">10 题</option>
            <option :value="15">15 题</option>
          </select>
        </label>
        <button :disabled="loading" @click="startQuiz">
          {{ loading ? "加载中..." : "开始刷题" }}
        </button>
      </section>

      <section v-else-if="status === 'quiz'" class="quiz-panel">
        <p class="progress">已作答 {{ answeredCount }} / {{ questions.length }}</p>

        <div v-for="(q, index) in questions" :key="q.id" class="question">
          <h3>{{ index + 1 }}. {{ q.word }} 的中文意思是？</h3>
          <div class="options">
            <label v-for="opt in q.options" :key="opt" class="option-item">
              <input v-model="userAnswers[q.id]" :value="opt" type="radio" />
              <span>{{ opt }}</span>
            </label>
          </div>
        </div>

        <button :disabled="loading || !canSubmit" @click="submitQuiz">
          {{ loading ? "提交中..." : "提交并查看结果" }}
        </button>
      </section>

      <section v-else-if="status === 'result' && result" class="result-panel">
        <h2>本次成绩</h2>
        <p>得分：{{ result.score }} / {{ result.total }}</p>
        <p>正确率：{{ result.accuracy }}%</p>

        <div v-if="result.wrongItems.length > 0" class="wrong-list">
          <h3>错题回顾</h3>
          <ul>
            <li v-for="item in result.wrongItems" :key="item.id">
              <strong>{{ item.word }}</strong>：
              你的答案是“{{ item.userChoice || "未作答" }}”，正确答案是“{{ item.correctMeaning }}”
            </li>
          </ul>
        </div>
        <p v-else class="perfect">全对，太棒了！</p>

        <div class="actions">
          <button @click="startQuiz">再来一组</button>
          <button class="secondary" @click="resetAll">返回首页</button>
        </div>
      </section>
    </div>
  </div>
</template>
