"use strict";

/*
 * 기말 대비 셀프 테스트 — 순수 HTML/JS 문제 풀이 사이트
 *
 * problems/index.json 에 적힌 문제지 JSON 파일들을 불러온다.
 * (정적 호스팅에서는 브라우저가 폴더 목록을 읽을 수 없으므로 목록 파일이 필요하다.)
 */

const PROBLEMS_DIR = "problems/";
const RANDOM_COUNT = 20;
const VALID_TYPES = new Set(["short", "choice", "essay"]);
const TYPE_LABEL = { short: "단답형", choice: "객관식", essay: "서술형" };

const state = {
  sets: [],
  setId: "",
  phase: "setup", // setup | solving | result
  mode: "step", // step | exam
  shortOnly: false,
  random20: false,
  questions: [],
  answers: [],
  revealed: [],
  selfMarks: [],
  current: 0,
};

const view = document.getElementById("view");
const select = document.getElementById("set-select");

/* ---------------- 유틸 ---------------- */

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "value") el.value = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in el && typeof v !== "string") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function normalize(s) {
  return String(s).normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isAnswered(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim() !== "";
  return true;
}

/** 단답형/객관식은 자동 채점, 서술형은 자가채점 결과 사용 */
function grade(q, value, selfMark) {
  switch (q.type) {
    case "short": {
      if (typeof value !== "string" || value.trim() === "") return "wrong";
      const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
      const v = normalize(value);
      return answers.some((a) => normalize(a) === v) ? "correct" : "wrong";
    }
    case "choice":
      return value === q.answer ? "correct" : "wrong";
    case "essay":
      if (selfMark === undefined) return "pending";
      return selfMark ? "correct" : "wrong";
  }
}

/** 이미지 경로를 문제지 JSON 기준이 아닌 사이트 루트(index.html) 기준으로 해석한다. */
function imageList(src, alt) {
  if (!src) return [];
  const srcs = Array.isArray(src) ? src : [src];
  const alts = Array.isArray(alt) ? alt : srcs.map(() => alt);
  return srcs.map((s, i) => ({ src: String(s).replace(/^\/+/, ""), alt: alts[i] ?? "" }));
}

function figures(images) {
  return images.map(({ src, alt }) =>
    h(
      "figure",
      { class: "q-figure" },
      h(
        "a",
        { href: src, target: "_blank", rel: "noopener noreferrer", title: "원본 크기로 보기" },
        h("img", { class: "q-image", src, alt, loading: "lazy" }),
      ),
    ),
  );
}

/* ---------------- 문제지 불러오기 ---------------- */

function isValidQuestion(q) {
  if (!q || typeof q !== "object") return false;
  if (typeof q.question !== "string" || !VALID_TYPES.has(q.type)) return false;
  if (q.type === "choice") return Array.isArray(q.choices) && typeof q.answer === "number";
  return q.answer !== undefined;
}

async function loadSets() {
  const res = await fetch(PROBLEMS_DIR + "index.json", { cache: "no-cache" });
  if (!res.ok) throw new Error("problems/index.json 을 불러오지 못했습니다. (" + res.status + ")");
  const files = (await res.json()).filter((f) => typeof f === "string" && f.toLowerCase().endsWith(".json"));

  const results = await Promise.all(
    files.map(async (file) => {
      try {
        const r = await fetch(PROBLEMS_DIR + file, { cache: "no-cache" });
        if (!r.ok) throw new Error(r.status);
        const raw = await r.json();
        const list = Array.isArray(raw) ? raw : raw.questions ?? [];
        const questions = list.filter((q, i) => {
          const ok = isValidQuestion(q);
          if (!ok) console.warn(`[problems] ${file}: ${i}번째 문제 형식이 올바르지 않아 제외합니다.`);
          return ok;
        });
        return {
          id: file.replace(/\.json$/i, ""),
          title: (!Array.isArray(raw) && raw.title) || file.replace(/\.json$/i, ""),
          description: Array.isArray(raw) ? undefined : raw.description,
          questions,
        };
      } catch (e) {
        console.warn(`[problems] ${file} 을(를) 읽지 못했습니다:`, e);
        return null;
      }
    }),
  );
  return results.filter(Boolean);
}

/* ---------------- 상태 변경 ---------------- */

function currentSet() {
  return state.sets.find((s) => s.id === state.setId);
}

function resetProgress() {
  Object.assign(state, { questions: [], answers: [], revealed: [], selfMarks: [], current: 0, phase: "setup" });
  render();
}

function start() {
  const set = currentSet();
  if (!set) return;
  let pool = set.questions;
  if (state.shortOnly) pool = pool.filter((q) => q.type === "short");
  if (state.random20) pool = shuffle(pool).slice(0, RANDOM_COUNT);
  if (pool.length === 0) return;
  Object.assign(state, {
    questions: pool,
    answers: pool.map(() => undefined),
    revealed: pool.map(() => false),
    selfMarks: pool.map(() => undefined),
    current: 0,
    phase: "solving",
  });
  render();
}

function quit() {
  if (window.confirm("그만두시겠습니까? 풀던 내용은 저장되지 않습니다.")) resetProgress();
}

function checkCurrent() {
  state.revealed[state.current] = true;
  render({ keepScroll: true });
}

function nextQuestion() {
  if (state.current < state.questions.length - 1) {
    state.current++;
    render();
  } else finish();
}

function finish() {
  state.revealed = state.questions.map(() => true);
  state.phase = "result";
  render();
}

function submitExam() {
  const unanswered = state.answers.filter((a) => !isAnswered(a)).length;
  if (unanswered > 0 && !window.confirm(`아직 풀지 않은 문제가 ${unanswered}개 있습니다. 제출할까요?`)) return;
  finish();
}

/* ---------------- 렌더링 ---------------- */

function questionCard(i, { autoFocus = false, onAnswer, onEnter } = {}) {
  const q = state.questions[i];
  const number = i + 1;
  const revealed = state.revealed[i];
  const value = state.answers[i];
  const result = revealed ? grade(q, value, state.selfMarks[i]) : null;

  const head = h(
    "header",
    { class: "q-head" },
    h("span", { class: "q-num" }, "Q" + number),
    h("span", { class: "badge badge-" + q.type }, TYPE_LABEL[q.type]),
    result === "correct" && h("span", { class: "mark mark-correct" }, "정답"),
    result === "wrong" && h("span", { class: "mark mark-wrong" }, "오답"),
    result === "pending" && h("span", { class: "mark mark-pending" }, "자가채점 필요"),
  );

  let inputEl = null;
  if (q.type === "short") {
    inputEl = h("input", {
      class: "input",
      type: "text",
      autocomplete: "off",
      autocorrect: "off",
      autocapitalize: "off",
      spellcheck: "false",
      placeholder: "정답 입력",
      value: typeof value === "string" ? value : "",
      readOnly: revealed,
      onInput: (e) => {
        state.answers[i] = e.target.value;
        onAnswer?.();
      },
      onKeydown: (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          onEnter?.();
        }
      },
    });
  } else if (q.type === "choice") {
    inputEl = h(
      "ol",
      { class: "choices" },
      q.choices.map((choice, ci) => {
        const selected = value === ci;
        let st = "";
        if (revealed) {
          if (ci === q.answer) st = "is-answer";
          else if (selected) st = "is-wrong-pick";
        }
        return h(
          "li",
          null,
          h(
            "label",
            { class: `choice ${selected ? "is-selected" : ""} ${st}` },
            h("input", {
              type: "radio",
              name: `q-${q.id}-${number}`,
              checked: selected,
              disabled: revealed,
              onChange: () => {
                state.answers[i] = ci;
                onAnswer?.();
                render({ keepScroll: true });
              },
            }),
            h("span", { class: "choice-num" }, ci + 1),
            h("span", null, choice),
          ),
        );
      }),
    );
  } else if (q.type === "essay") {
    inputEl = h("textarea", {
      class: "input textarea",
      rows: 5,
      placeholder: "자유롭게 서술하세요",
      value: typeof value === "string" ? value : "",
      disabled: revealed,
      onInput: (e) => {
        state.answers[i] = e.target.value;
        onAnswer?.();
      },
    });
  }
  // 단답형은 채점 후에도(readOnly) 포커스를 유지해 Enter로 다음 문제로 넘어갈 수 있게 한다.
  if (autoFocus && inputEl && (q.type === "short" || (!revealed && q.type === "essay"))) {
    requestAnimationFrame(() => inputEl.focus({ preventScroll: true }));
  }

  let reveal = null;
  if (revealed) {
    const parts = [];
    if (q.type === "short") {
      const ans = Array.isArray(q.answer) ? q.answer : [q.answer];
      parts.push(h("p", null, h("strong", null, "정답"), " ", ans.join(" / ")));
    } else if (q.type === "choice") {
      parts.push(h("p", null, h("strong", null, "정답"), ` ${q.answer + 1}번 · ${q.choices[q.answer]}`));
    } else if (q.type === "essay") {
      parts.push(h("p", null, h("strong", null, "모범 답안")));
      parts.push(h("p", { class: "model-answer" }, q.answer));
      if (Array.isArray(q.keywords) && q.keywords.length) {
        parts.push(
          h(
            "p",
            { class: "keywords" },
            h("strong", null, "핵심 키워드"),
            q.keywords.map((k) => h("span", { class: "keyword" }, k)),
          ),
        );
      }
      const mark = state.selfMarks[i];
      const setMark = (v) => {
        state.selfMarks[i] = v;
        render({ keepScroll: true });
      };
      parts.push(
        h(
          "div",
          { class: "self-mark" },
          h("span", null, "내 답안을 스스로 채점하세요"),
          h(
            "div",
            { class: "row" },
            h(
              "button",
              { type: "button", class: `btn btn-sm ${mark === true ? "btn-correct" : "btn-ghost"}`, onClick: () => setMark(true) },
              "맞았어요",
            ),
            h(
              "button",
              { type: "button", class: `btn btn-sm ${mark === false ? "btn-wrong" : "btn-ghost"}`, onClick: () => setMark(false) },
              "틀렸어요",
            ),
          ),
        ),
      );
    }
    if (q.explanation) parts.push(h("p", { class: "explanation" }, h("strong", null, "해설"), " ", q.explanation));
    parts.push(...figures(imageList(q.explanationImage, q.explanationImageAlt)));
    reveal = h("div", { class: "reveal" }, parts);
  }

  return h(
    "article",
    { class: `card question ${result ? "is-" + result : ""}` },
    head,
    h("p", { class: "q-text" }, q.question),
    figures(imageList(q.image, q.imageAlt)),
    inputEl,
    reveal,
  );
}

function progressBar(label, ratio, sticky) {
  const fill = h("div", { style: `width:${ratio * 100}%` });
  const text = h("span", null, label);
  const el = h("div", { class: "progress" + (sticky ? " sticky" : "") }, text, h("div", { class: "bar" }, fill));
  el.update = (l, r) => {
    text.textContent = l;
    fill.style.width = r * 100 + "%";
  };
  return el;
}

function renderSetup() {
  const set = currentSet();
  const counts = { short: 0, choice: 0, essay: 0 };
  set.questions.forEach((q) => counts[q.type]++);
  const poolSize = state.shortOnly ? counts.short : set.questions.length;
  const planned = state.random20 ? Math.min(RANDOM_COUNT, poolSize) : poolSize;

  const modeOpt = (value, title, desc) =>
    h(
      "label",
      { class: state.mode === value ? "is-active" : "" },
      h("input", {
        type: "radio",
        name: "mode",
        checked: state.mode === value,
        onChange: () => {
          state.mode = value;
          render({ keepScroll: true });
        },
      }),
      h("strong", null, title),
      h("small", null, desc),
    );

  const checkOpt = (key, label) =>
    h(
      "label",
      { class: "check" },
      h("input", {
        type: "checkbox",
        checked: state[key],
        onChange: (e) => {
          state[key] = e.target.checked;
          render({ keepScroll: true });
        },
      }),
      label,
    );

  return h(
    "section",
    { class: "card setup" },
    h("h2", null, set.title),
    set.description && h("p", { class: "muted" }, set.description),
    h(
      "p",
      { class: "stats" },
      `전체 ${set.questions.length}문제 · ` + Object.keys(counts).map((t) => `${TYPE_LABEL[t]} ${counts[t]}`).join(" · "),
    ),
    h(
      "fieldset",
      { class: "field" },
      h("legend", null, "풀이 모드"),
      h(
        "div",
        { class: "segmented" },
        modeOpt("step", "한 문제씩", "문제마다 바로 채점하고 해설 확인"),
        modeOpt("exam", "시험 모드", "모두 푼 뒤 한 번에 채점"),
      ),
    ),
    h(
      "fieldset",
      { class: "field" },
      h("legend", null, "출제 옵션"),
      checkOpt("shortOnly", "단답형 문제만 보기"),
      checkOpt("random20", `${RANDOM_COUNT}문제 랜덤으로 보기`),
    ),
    h(
      "button",
      { class: "btn btn-primary btn-block", disabled: planned === 0, onClick: start },
      planned === 0 ? "출제할 문제가 없습니다" : `${planned}문제 풀기 시작`,
    ),
  );
}

function renderStep() {
  const i = state.current;
  const n = state.questions.length;
  const revealed = state.revealed[i];
  return h(
    "section",
    null,
    progressBar(`${i + 1} / ${n}`, (i + 1) / n),
    questionCard(i, { autoFocus: true, onEnter: () => (state.revealed[i] ? nextQuestion() : checkCurrent()) }),
    h(
      "div",
      { class: "actions" },
      h("button", { class: "btn btn-ghost", onClick: quit }, "그만두기"),
      !revealed
        ? h("button", { class: "btn btn-primary", onClick: checkCurrent }, "채점하기")
        : h("button", { class: "btn btn-primary", onClick: nextQuestion }, i < n - 1 ? "다음 문제" : "결과 보기"),
    ),
  );
}

function renderExam() {
  const n = state.questions.length;
  const answered = () => state.answers.filter(isAnswered).length;
  const bar = progressBar(`${answered()} / ${n} 답변`, answered() / n, true);
  const updateBar = () => bar.update(`${answered()} / ${n} 답변`, answered() / n);
  return h(
    "section",
    null,
    bar,
    state.questions.map((_, i) => questionCard(i, { onAnswer: updateBar })),
    h(
      "div",
      { class: "actions" },
      h("button", { class: "btn btn-ghost", onClick: quit }, "그만두기"),
      h("button", { class: "btn btn-primary", onClick: submitExam }, "제출하고 채점하기"),
    ),
  );
}

function renderResult() {
  const results = state.questions.map((q, i) => grade(q, state.answers[i], state.selfMarks[i]));
  const correct = results.filter((r) => r === "correct").length;
  const pending = results.filter((r) => r === "pending").length;
  const n = state.questions.length;
  return h(
    "section",
    null,
    h(
      "div",
      { class: "card score" },
      h("p", { class: "score-num" }, correct, h("span", null, ` / ${n}`)),
      h("p", { class: "score-pct" }, `${Math.round((correct / n) * 100)}점`),
      pending > 0 && h("p", { class: "notice" }, `서술형 ${pending}문제는 아래에서 자가채점하면 점수에 반영됩니다.`),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "btn btn-ghost", onClick: resetProgress }, "설정으로"),
        h("button", { class: "btn btn-primary", onClick: start }, "다시 풀기"),
      ),
    ),
    state.questions.map((_, i) => questionCard(i)),
  );
}

function render({ keepScroll = false } = {}) {
  const y = window.scrollY;
  let content;
  if (state.sets.length === 0) {
    content = h("div", { class: "card" }, h("p", null, "problems/index.json 에 등록된 문제지가 없습니다."));
  } else if (state.phase === "setup") content = renderSetup();
  else if (state.phase === "solving") content = state.mode === "step" ? renderStep() : renderExam();
  else content = renderResult();
  view.replaceChildren(content);
  window.scrollTo({ top: keepScroll ? y : 0 });
}

/* ---------------- 시작 ---------------- */

select.addEventListener("change", () => {
  state.setId = select.value;
  try {
    history.replaceState(null, "", "#" + encodeURIComponent(state.setId));
  } catch {}
  resetProgress();
});

(async () => {
  try {
    state.sets = await loadSets();
  } catch (e) {
    view.replaceChildren(
      h(
        "div",
        { class: "card" },
        h("p", { class: "error" }, String(e.message || e)),
        location.protocol === "file:" &&
          h("p", { class: "muted" }, "index.html 을 파일로 직접 열면 JSON을 불러올 수 없습니다. README의 로컬 실행 방법을 참고하세요."),
      ),
    );
    return;
  }
  select.replaceChildren(...state.sets.map((s) => h("option", { value: s.id }, s.title)));
  const fromHash = decodeURIComponent(location.hash.slice(1));
  state.setId = state.sets.some((s) => s.id === fromHash) ? fromHash : state.sets[0]?.id ?? "";
  select.value = state.setId;
  render();
})();
