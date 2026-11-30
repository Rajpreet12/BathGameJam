const $ = (id) => document.getElementById(id);

const state = {
  material: null, // {kind:"text", text} | {kind:"pdf", data, name}
  set: null,
  cardOrder: [],
  cardIndex: 0,
  answers: [],
  mode: "study", // "study" | "interview"
  histories: { study: [], interview: [] },
  iv: null, // interview set
  ivMaterial: null,
  ivJob: "",
  pq: 0, // practice question index
  inputs: {}, // saved inputs per mode
};
const hist = () => state.histories[state.mode];

// ---------- Status ----------
fetch("/api/status")
  .then((r) => r.json())
  .then(({ demoMode, polly }) => {
    state.demoMode = demoMode;
    state.polly = polly;
    if (demoMode) {
      $("mode").textContent = "Demo mode: sample answers only";
      $("mode").hidden = false;
    }
  })
  .catch(() => {});

// ---------- File input ----------
const drop = $("drop");
const MAX_BYTES = 24 * 1024 * 1024;

$("file").addEventListener("change", (e) => loadFile(e.target.files[0]));
["dragenter", "dragover"].forEach((t) =>
  drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }),
);
["dragleave", "drop"].forEach((t) =>
  drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }),
);
drop.addEventListener("drop", (e) => loadFile(e.dataTransfer.files[0]));

async function loadFile(file) {
  hideError();
  if (!file) return;
  if (file.size > MAX_BYTES) return showError("That file is over 24 MB. Try a smaller one.");
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (isPdf) {
    const data = await toBase64(file);
    state.material = { kind: "pdf", data, name: file.name };
    $("notes").value = "";
    $("notes").placeholder = `Using ${file.name}. Type here instead to use pasted notes.`;
  } else {
    $("notes").value = await file.text();
    state.material = null;
  }
  $("drop-label").textContent = `📄 ${file.name}`;
  drop.classList.add("has-file");
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

$("notes").addEventListener("input", () => {
  // Typing switches back from an uploaded PDF to pasted notes.
  if (state.material?.kind === "pdf" && $("notes").value.trim()) {
    state.material = null;
    $("drop-label").innerHTML = "Drop a file here or <u>browse</u>";
    drop.classList.remove("has-file");
  }
});

function currentMaterial() {
  if (state.material?.kind === "pdf") return state.material;
  const text = $("notes").value.trim();
  return text ? { kind: "text", text } : null;
}

// ---------- Generate ----------
$("go").addEventListener("click", async () => {
  hideError();
  if (state.mode === "interview") return makeInterview();
  const material = currentMaterial();
  if (!material) return showError("Paste some notes or upload a file first.");
  if (material.kind === "text" && material.text.length < 40) {
    return showError("That's a bit short. Paste a paragraph or more so there's something to study.");
  }

  setView("loading");
  $("go").disabled = true;
  try {
    const res = await fetch("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        material,
        cards: Number($("cards").value) || 10,
        questions: Number($("questions").value) || 6,
      }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Request failed");
    state.studied = material;
    showSet(body);
  } catch (err) {
    setView(state.set ? "result" : "empty");
    showError(err.message);
  } finally {
    $("go").disabled = false;
  }
});

function showSet(set) {
  state.set = set;
  state.histories.study = [];
  $("demo-notice").hidden = !state.demoMode;
  $("title").textContent = set.title;
  $("summary").innerHTML = set.summary
    .split(/\n\s*\n/)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join("");
  $("keypoints").innerHTML = set.keyPoints.map((k) => `<li>${escapeHtml(k)}</li>`).join("");

  state.cardOrder = set.flashcards.map((_, i) => i);
  state.cardIndex = 0;
  renderCard();
  renderQuiz();
  renderChat();
  selectTab("summary");
  setView("result");
}

// ---------- Tabs ----------
document.querySelectorAll(".tabs button").forEach((b) =>
  b.addEventListener("click", () => selectTab(b.dataset.tab)),
);
function selectTab(name) {
  stopSpeaking();
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
  document.querySelectorAll(".tab").forEach((p) => (p.hidden = p.dataset.panel !== name));
  if (name === "chat") $("chat-input").focus();
}
function activeTab() {
  return document.querySelector('.tabs button[aria-selected="true"]')?.dataset.tab;
}

// ---------- Flashcards ----------
function renderCard() {
  const cards = state.set.flashcards;
  if (!cards.length) return;
  stopSpeaking();
  const card = cards[state.cardOrder[state.cardIndex]];
  $("card").classList.remove("flipped");
  $("card-front").textContent = card.front;
  $("card-back").textContent = card.back;
  $("card-count").textContent = `${state.cardIndex + 1} / ${cards.length}`;
}
function moveCard(step) {
  const n = state.set.flashcards.length;
  state.cardIndex = (state.cardIndex + step + n) % n;
  renderCard();
}
$("card").addEventListener("click", () => $("card").classList.toggle("flipped"));
$("prev").addEventListener("click", () => moveCard(-1));
$("next").addEventListener("click", () => moveCard(1));
$("shuffle").addEventListener("click", () => {
  const o = state.cardOrder;
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  state.cardIndex = 0;
  renderCard();
});
document.addEventListener("keydown", (e) => {
  if (activeTab() !== "cards" || e.target.matches("input, textarea")) return;
  if (e.key === "ArrowRight") moveCard(1);
  else if (e.key === "ArrowLeft") moveCard(-1);
  else if (e.key === " ") { e.preventDefault(); $("card").classList.toggle("flipped"); }
  else if (e.key === "r" || e.key === "R") speakCard();
});
function speakCard() {
  const flipped = $("card").classList.contains("flipped");
  speak($(flipped ? "card-back" : "card-front").textContent, $("speak-card"));
}
$("speak-card").addEventListener("click", speakCard);
$("speak-summary").addEventListener("click", () =>
  speak(`${state.set.title}. ${state.set.summary} Key points. ${state.set.keyPoints.join(" ")}`, $("speak-summary")),
);

// ---------- Quiz ----------
function renderQuiz() {
  const quiz = state.set.quiz;
  state.answers = quiz.map(() => null);
  $("quiz").innerHTML = "";
  quiz.forEach((q, qi) => {
    const box = document.createElement("div");
    box.className = "q";
    box.innerHTML = `<div class="q-head"><p>${qi + 1}. ${escapeHtml(q.question)}</p><button class="speak" aria-label="Read question ${qi + 1} aloud">🔊</button></div><div class="opts"></div><p class="explain" hidden></p>`;
    const speakBtn = box.querySelector(".speak");
    speakBtn.addEventListener("click", () =>
      speak(`${q.question} ${q.options.map((o, i) => `Option ${"ABCD"[i] || i + 1}: ${o}.`).join(" ")}`, speakBtn),
    );
    const opts = box.querySelector(".opts");
    q.options.forEach((opt, oi) => {
      const btn = document.createElement("button");
      btn.textContent = `${"ABCD"[oi] || oi + 1}. ${opt}`;
      btn.addEventListener("click", () => answer(qi, oi, box));
      opts.appendChild(btn);
    });
    $("quiz").appendChild(box);
  });
  updateScore();
}
function answer(qi, oi, box) {
  if (state.answers[qi] !== null) return;
  const q = state.set.quiz[qi];
  state.answers[qi] = oi;
  const buttons = box.querySelectorAll(".opts button");
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === q.answerIndex) b.classList.add("right");
    else if (i === oi) b.classList.add("wrong");
  });
  const exp = box.querySelector(".explain");
  exp.textContent = (oi === q.answerIndex ? "✓ Correct. " : "✗ Not quite. ") + q.explanation;
  exp.hidden = false;
  updateScore();
}
function updateScore() {
  const done = state.answers.filter((a) => a !== null).length;
  const right = state.answers.filter((a, i) => a === state.set.quiz[i].answerIndex).length;
  const total = state.set.quiz.length;
  $("score").textContent = done === total ? `You scored ${right} / ${total}` : `${done} of ${total} answered · ${right} correct`;
  $("retry").hidden = done !== total;
}
$("retry").addEventListener("click", renderQuiz);

// ---------- Chat ----------
$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("chat-input").value.trim();
  if (!text) return;
  $("chat-input").value = "";
  addMessage("user", text);
  const history = hist();
  history.push({ role: "user", content: text });

  const bubble = addMessage("assistant", "…");
  $("send").disabled = true;
  let reply = "";
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        state.mode === "interview"
          ? { mode: "interview", material: state.ivMaterial, jobDescription: state.ivJob, history }
          : { material: state.studied, history },
      ),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      reply += decoder.decode(value, { stream: true });
      bubble.innerHTML = renderMarkdown(reply);
      $("messages").scrollTop = $("messages").scrollHeight;
    }
    history.push({ role: "assistant", content: reply });
    addSpeakButton(bubble, reply);
  } catch (err) {
    bubble.innerHTML = renderMarkdown(`Sorry, that didn't work: ${err.message}`);
    history.pop(); // drop the unanswered question so history stays user/assistant pairs
  } finally {
    $("send").disabled = false;
    $("chat-input").focus();
  }
});

function addMessage(role, text) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.innerHTML = role === "user" ? `<p>${escapeHtml(text)}</p>` : renderMarkdown(text);
  $("messages").appendChild(div);
  $("messages").scrollTop = $("messages").scrollHeight;
  return div;
}

function addSpeakButton(bubble, text) {
  const btn = document.createElement("button");
  btn.className = "speak";
  btn.textContent = "🔊 Listen";
  btn.setAttribute("aria-label", "Read this answer aloud");
  btn.addEventListener("click", () => speak(text, btn));
  bubble.appendChild(btn);
}

// ---------- Read aloud (Amazon Polly, with the browser's own voice as a fallback) ----------
const speech = { audio: null, button: null, label: "", token: 0 };

function stopSpeaking() {
  speech.token++;
  if (speech.audio) { speech.audio.pause(); URL.revokeObjectURL(speech.audio.src); speech.audio = null; }
  if (window.speechSynthesis) speechSynthesis.cancel();
  if (speech.button) { speech.button.classList.remove("playing"); speech.button.textContent = speech.label; }
  speech.button = null;
}

async function speak(text, button) {
  const wasPlaying = speech.button === button;
  stopSpeaking();
  if (wasPlaying || !text?.trim()) return; // second click stops

  const token = speech.token;
  speech.button = button;
  speech.label = button.textContent;
  button.classList.add("playing");
  button.textContent = "⏳";

  const done = () => { if (speech.token === token) stopSpeaking(); };
  const playing = () => { if (speech.token === token) button.textContent = "⏹ Stop"; };

  if (state.polly) {
    // Speak sentence-sized pieces: the first starts quickly while the next one loads in the background.
    const pieces = speechPieces(text);
    const fetchPiece = (t) =>
      fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t }) })
        .then(async (res) => {
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Speech failed");
          return res.blob();
        });
    let started = false;
    try {
      let next = fetchPiece(pieces[0]);
      for (let i = 0; i < pieces.length; i++) {
        const blob = await next;
        if (speech.token !== token) return; // stopped while loading
        if (i + 1 < pieces.length) next = fetchPiece(pieces[i + 1]);
        const audio = new Audio(URL.createObjectURL(blob));
        speech.audio = audio;
        const ended = new Promise((resolve) => { audio.onended = resolve; audio.onerror = resolve; });
        await audio.play();
        started = true;
        playing();
        await ended;
        URL.revokeObjectURL(audio.src);
        if (speech.token !== token) return;
      }
      done();
      return;
    } catch (err) {
      console.warn("Polly unavailable, using the browser voice:", err.message);
      if (speech.token !== token || started) { done(); return; }
    }
  }
  if (!window.speechSynthesis) { done(); return; }
  const utter = new SpeechSynthesisUtterance(text.replace(/[*_`#>]/g, ""));
  utter.onend = done;
  utter.onerror = done;
  speechSynthesis.speak(utter);
  playing();
}

/** Group sentences into pieces of about 300 characters, keeping the first piece short so playback starts fast. */
function speechPieces(text, size = 300) {
  const plain = text.replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  const sentences = plain.match(/[^.!?]+[.!?]*\s*/g) || [plain];
  const pieces = [];
  let cur = "";
  for (const s of sentences) {
    const limit = pieces.length ? size : size / 2;
    if (cur && (cur + s).length > limit) { pieces.push(cur.trim()); cur = ""; }
    cur += s;
  }
  if (cur.trim()) pieces.push(cur.trim());
  return pieces;
}

// ---------- Helpers ----------
function setView(view) {
  $("empty").hidden = view !== "empty";
  $("loading").hidden = view !== "loading";
  $("result").hidden = view !== "result";
}
function showError(msg) { $("input-error").textContent = msg; $("input-error").hidden = false; }
function hideError() { $("input-error").hidden = true; }

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Tiny, safe Markdown: escapes HTML first, then handles bold, italics, code and bullet lists. */
function renderMarkdown(src) {
  const inline = (t) =>
    escapeHtml(t)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  const out = [];
  let list = null;
  for (const line of src.split("\n")) {
    const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (item) {
      list ??= [];
      list.push(`<li>${inline(item[1])}</li>`);
      continue;
    }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) out.push("<hr>");
    else if (line.trim()) out.push(`<p>${inline(line.replace(/^\s*#{1,6}\s+/, ""))}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}
