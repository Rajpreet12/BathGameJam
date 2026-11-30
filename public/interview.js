// Interview prep mode: resume -> scenario-based interview questions, practice with feedback, and a coach chat.
// Loaded after app.js and uses its shared helpers (state, $, speak, escapeHtml, selectTab, ...).

// ---------- Modes: Study / Interview prep ----------
const MODE_TEXT = {
  study: {
    heading: "What are you studying?",
    hint: "Paste your notes, or upload a PDF, .txt or .md file. Study Buddy turns it into a summary, flashcards and a quiz, and you can ask it questions.",
    placeholder: "…or paste your notes here",
    go: "Make my study set",
    emptyArt: "📚",
    empty: "Your study set will appear here.",
    loading: "Reading your material and writing questions…",
    chatTab: "Ask",
    chatPlaceholder: "Ask anything about your material…",
    greeting: "Ask me anything. I'll answer from your notes first, and if your question goes beyond them I'll still help and tell you it isn't from your notes.",
  },
  interview: {
    heading: "Get ready for your interview",
    hint: "Upload your resume (PDF, .txt or .md) or paste it below. Study Buddy writes scenario-based interview questions from your real experience, with tips and sample answers, then lets you practise.",
    placeholder: "…or paste your resume here",
    go: "Make my interview questions",
    emptyArt: "💼",
    empty: "Your interview questions will appear here.",
    loading: "Reading your resume and thinking like an interviewer… This usually takes 20 to 40 seconds.",
    chatTab: "Ask the coach",
    chatPlaceholder: "e.g. How do I explain a gap in my resume? or: mock interview",
    greeting: "I'm your interview coach. Ask me how to handle a tricky question or how to talk about a project on your resume, or say \"mock interview\" and I'll ask you questions one at a time.",
  },
};

document.querySelectorAll(".modes button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

function setMode(mode) {
  if (mode === state.mode) return;
  stopSpeaking();
  stopListening();
  hideError();
  // Each mode keeps its own input, so notes and a resume don't get mixed up.
  state.inputs[state.mode] = {
    notes: $("notes").value,
    material: state.material,
    label: $("drop-label").innerHTML,
    hasFile: drop.classList.contains("has-file"),
  };
  state.mode = mode;
  const saved = state.inputs[mode] || { notes: "", material: null, label: "Drop a file here or <u>browse</u>", hasFile: false };
  $("notes").value = saved.notes;
  state.material = saved.material;
  $("drop-label").innerHTML = saved.label;
  drop.classList.toggle("has-file", saved.hasFile);
  $("file").value = "";

  const t = MODE_TEXT[mode];
  document.body.dataset.mode = mode;
  document.querySelectorAll(".modes button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  $("input-heading").textContent = t.heading;
  $("input-hint").textContent = t.hint;
  $("notes").placeholder = state.material?.kind === "pdf" ? `Using ${state.material.name}. Type here instead to paste text.` : t.placeholder;
  $("go").textContent = t.go;
  $("empty-art").textContent = t.emptyArt;
  $("empty-text").textContent = t.empty;
  $("loading-text").textContent = t.loading;
  $("chat-tab").textContent = t.chatTab;
  $("chat-input").placeholder = t.chatPlaceholder;

  const hasResult = mode === "study" ? !!state.set : !!state.iv;
  if (hasResult) {
    $("title").textContent = mode === "study" ? state.set.title : state.iv.title;
    renderChat();
    selectTab(mode === "study" ? "summary" : "questions");
    setView("result");
  } else {
    setView("empty");
  }
}

function renderChat() {
  $("messages").innerHTML = "";
  addMessage("assistant", MODE_TEXT[state.mode].greeting);
  for (const m of hist()) {
    const bubble = addMessage(m.role, m.content);
    if (m.role === "assistant") addSpeakButton(bubble, m.content);
  }
}

// ---------- Interview questions ----------
async function makeInterview() {
  const material = currentMaterial();
  if (!material) return showError("Upload your resume or paste it first.");
  if (material.kind === "text" && material.text.length < 80) {
    return showError("That looks too short for a resume. Paste your experience, projects and skills.");
  }
  const jobDescription = $("jobdesc").value.trim();
  setView("loading");
  $("go").disabled = true;
  try {
    const res = await fetch("/api/interview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ material, jobDescription, count: Number($("iv-count").value) || 8 }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Request failed");
    state.ivMaterial = material;
    state.ivJob = jobDescription;
    showInterview(body);
  } catch (err) {
    setView(state.iv ? "result" : "empty");
    showError(err.message);
  } finally {
    $("go").disabled = false;
  }
}

function showInterview(iv) {
  state.iv = iv;
  state.histories.interview = [];
  state.pq = 0;
  state.ivDrafts = iv.questions.map(() => "");
  state.ivFeedback = iv.questions.map(() => null);
  $("demo-notice").hidden = !state.demoMode;
  $("title").textContent = iv.title;
  $("iv-snapshot").textContent = iv.candidateSnapshot;
  $("iv-focus").innerHTML =
    `<span class="chip"><strong>Likely focus:</strong></span>` + iv.focusAreas.map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join("");

  const cats = ["All", ...new Set(iv.questions.map((q) => q.category))];
  $("iv-filters").innerHTML = "";
  cats.forEach((c, i) => {
    const b = document.createElement("button");
    b.textContent = c === "All" ? `All (${iv.questions.length})` : c;
    b.setAttribute("aria-pressed", String(i === 0));
    b.addEventListener("click", () => {
      $("iv-filters").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      renderQuestions(c);
    });
    $("iv-filters").appendChild(b);
  });
  renderQuestions("All");
  renderPractice();
  renderChat();
  selectTab("questions");
  setView("result");
}

function renderQuestions(filter) {
  stopSpeaking();
  const list = $("iv-list");
  list.innerHTML = "";
  state.iv.questions.forEach((q, i) => {
    if (filter !== "All" && q.category !== filter) return;
    const box = document.createElement("article");
    box.className = "iq";
    box.innerHTML = `
      <div class="iq-head"><span class="badge">${escapeHtml(q.category)}</span><button class="speak" aria-label="Read question ${i + 1} aloud">🔊</button></div>
      <p class="iq-q">${i + 1}. ${escapeHtml(q.question)}</p>
      <h4>Why they ask</h4><p>${escapeHtml(q.whyAsked)}</p>
      <h4>How to answer</h4><ul>${q.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
      <details><summary>Show a sample answer</summary><div class="sample">${escapeHtml(q.sampleAnswer)}</div>
        <div class="iq-actions"><button class="speak sample-speak" aria-label="Read the sample answer aloud">🔊 Listen</button></div></details>
      <div class="iq-actions"><button class="primary practice-btn">Practise this →</button></div>`;
    const speakQ = box.querySelector(".iq-head .speak");
    speakQ.addEventListener("click", () => speak(q.question, speakQ));
    const speakA = box.querySelector(".sample-speak");
    speakA.addEventListener("click", () => speak(q.sampleAnswer, speakA));
    box.querySelector(".practice-btn").addEventListener("click", () => {
      state.pq = i;
      renderPractice();
      selectTab("practice");
      $("pq-answer").focus();
    });
    list.appendChild(box);
  });
}

// ---------- Practice ----------
function renderPractice() {
  stopListening();
  const qs = state.iv.questions;
  const q = qs[state.pq];
  $("pq-count").textContent = `${state.pq + 1} / ${qs.length}`;
  $("pq-cat").textContent = q.category;
  $("pq-text").textContent = q.question;
  $("pq-answer").value = state.ivDrafts[state.pq] || "";
  const fb = state.ivFeedback[state.pq];
  if (fb) renderFeedback(fb);
  else { $("pq-feedback").hidden = true; $("pq-feedback").innerHTML = ""; }
}
function movePractice(step) {
  stopSpeaking();
  const n = state.iv.questions.length;
  state.pq = (state.pq + step + n) % n;
  renderPractice();
}
$("pq-prev").addEventListener("click", () => movePractice(-1));
$("pq-next").addEventListener("click", () => movePractice(1));
$("pq-speak").addEventListener("click", () => speak(state.iv.questions[state.pq].question, $("pq-speak")));
$("pq-answer").addEventListener("input", () => { state.ivDrafts[state.pq] = $("pq-answer").value; });

$("pq-submit").addEventListener("click", async () => {
  stopListening();
  const answer = $("pq-answer").value.trim();
  if (answer.length < 15) {
    renderFeedbackError("Write (or say) a bit more of an answer first, at least a sentence or two.");
    return;
  }
  const idx = state.pq;
  const btn = $("pq-submit");
  btn.disabled = true;
  btn.textContent = "Reviewing…";
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        material: state.ivMaterial,
        jobDescription: state.ivJob,
        question: state.iv.questions[idx].question,
        answer,
      }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Request failed");
    state.ivFeedback[idx] = body;
    if (state.pq === idx) renderFeedback(body);
  } catch (err) {
    renderFeedbackError(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Get feedback";
  }
});

function renderFeedback(fb) {
  const box = $("pq-feedback");
  const list = (items) => `<ul>${items.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`;
  box.innerHTML = `
    <div class="score"><span class="score-num">${fb.score}/10</span><div class="score-bar" aria-hidden="true"><span style="width:${fb.score * 10}%"></span></div></div>
    <p><strong>${escapeHtml(fb.verdict)}</strong></p>
    <h4>What worked</h4>${list(fb.strengths)}
    <h4>How to make it stronger</h4>${list(fb.improvements)}
    <h4>A stronger version</h4><div class="sample">${escapeHtml(fb.improvedAnswer)}</div>
    <div class="iq-actions"><button class="speak" id="fb-speak">🔊 Listen</button><button class="ghost" id="fb-retry">Try again</button></div>`;
  box.hidden = false;
  $("fb-speak").addEventListener("click", () => speak(fb.improvedAnswer, $("fb-speak")));
  $("fb-retry").addEventListener("click", () => {
    state.ivFeedback[state.pq] = null;
    box.hidden = true;
    $("pq-answer").focus();
  });
}
function renderFeedbackError(msg) {
  const box = $("pq-feedback");
  box.innerHTML = `<p class="error">${escapeHtml(msg)}</p>`;
  box.hidden = false;
}

// ---------- Voice answers (browser speech recognition, where supported) ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer = null;
if (Recognition) $("pq-mic").hidden = false;

$("pq-mic").addEventListener("click", () => {
  if (recognizer) return stopListening();
  stopSpeaking();
  recognizer = new Recognition();
  recognizer.continuous = true;
  recognizer.interimResults = true;
  recognizer.lang = navigator.language || "en-GB";
  const base = $("pq-answer").value.trim();
  let finalText = "";
  recognizer.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript + " ";
      else interim += e.results[i][0].transcript;
    }
    $("pq-answer").value = [base, (finalText + interim).trim()].filter(Boolean).join(" ");
    state.ivDrafts[state.pq] = $("pq-answer").value;
  };
  recognizer.onend = stopListening;
  recognizer.onerror = stopListening;
  recognizer.start();
  $("pq-mic").setAttribute("aria-pressed", "true");
  $("pq-mic").textContent = "⏹ Stop recording";
});
function stopListening() {
  if (!recognizer) return;
  const r = recognizer;
  recognizer = null;
  try { r.stop(); } catch {}
  $("pq-mic").setAttribute("aria-pressed", "false");
  $("pq-mic").textContent = "🎤 Speak my answer";
}
