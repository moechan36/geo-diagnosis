const proxy = "https://corsproxy.io/?";

/* ================================
   ボタン
================================ */
document.getElementById("checkBtn").addEventListener("click", async () => {
  const url = document.getElementById("urlInput").value.trim();
  const result = document.getElementById("result");

  if (!url) {
    result.innerHTML = "<p>URLを入力してください。</p>";
    return;
  }

  result.innerHTML = "<p>診断中…</p>";

  try {
    const res = await fetch(proxy + encodeURIComponent(url));
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");

    runGEODiagnosis(doc, url);
  } catch {
    result.innerHTML = "<p>ページを取得できませんでした。</p>";
  }
});

/* ================================
   GEO分析（完全版）
================================ */
function analyzeGEO(doc) {
  const text = doc.body.innerText;

  /* ---------- Exist（存在証明） ---------- */
  const hasEntityInfo =
    /会社概要|運営会社|運営者|所在地|住所|法人名|屋号/.test(text) ||
    [...doc.querySelectorAll("a")].some(a =>
      /会社概要|運営会社|About|Company/.test(a.innerText)
    );

  /* ---------- QA構造（厳密） ---------- */
  const qCount = (text.match(/Q[：:]/g) || []).length;
  const aCount = (text.match(/A[：:]/g) || []).length;
  const dlCount = doc.querySelectorAll("dl dt").length;

  const faqHeading =
    [...doc.querySelectorAll("h2,h3")].some(h =>
      /FAQ|よくある質問/.test(h.innerText)
    );

  const faqValid =
    (qCount >= 2 && aCount >= 2) ||
    dlCount >= 2 ||
    (faqHeading && qCount >= 2);

  return {
    rep: {
      title: /市|区|町|専門|業/.test(doc.title),
      h1: /専門|サービス|業/.test(doc.querySelector("h1")?.innerText || ""),
      intro: /エリア|当社|専門/.test(text.slice(0, 200))
    },

    struct: {
      headings: doc.querySelectorAll("h2").length >= 3,
      list: doc.querySelectorAll("ul li").length > 0,
      faq: faqValid
    },

    entity: {
      exist: hasEntityInfo,                     // ← 最重要
      images: doc.querySelectorAll("img").length >= 3,
      numbers: /[0-9]{2,}/.test(text),
      subject: /当社|弊社|私たち/.test(text)
    },

    ai: {
      define: /とは/.test(text),
      compare: /比較|選び方|ポイント/.test(text),
      caution: /注意点|失敗/.test(text)
    }
  };
}

/* ================================
   判定
================================ */
function judgeBasic(flags) {
  const score = Object.values(flags).filter(Boolean).length;
  if (score >= 3) return "強い";
  if (score >= 1) return "普通";
  return "弱い";
}

/* Existゲート付き実体性判定 */
function judgeEntity(entity) {
  if (!entity.exist) return "弱い";

  const score = Object.values(entity).filter(Boolean).length;
  if (score >= 3) return "強い";
  if (score >= 2) return "普通";
  return "弱い";
}

/* ================================
   不足項目定義
================================ */
const LABELS = {
  rep: {
    title: "titleにエリア・業種の明示がありません",
    h1: "H1で専門性が定義されていません",
    intro: "冒頭で『何者か』の説明がありません"
  },
  struct: {
    headings: "見出し（H2）が不足しています",
    list: "箇条書き構造がありません",
    faq: "FAQ（Q&A）構造がありません（最低3問推奨）"
  },
  entity: {
    exist: "会社概要・運営主体の明示がありません",
    images: "画像・写真が不足しています",
    numbers: "実績・数値情報がありません",
    subject: "『当社』『弊社』など主体表現がありません"
  },
  ai: {
    define: "『〇〇とは？』の定義がありません",
    compare: "比較・選び方の説明がありません",
    caution: "注意点・失敗例がありません"
  }
};

function getMissing(flags, labels) {
  return Object.keys(flags)
    .filter(k => !flags[k])
    .map(k => labels[k]);
}

/* ================================
   表示
================================ */
function renderAxis(title, level, missing) {
  return `
    <div class="card">
      <h3>${title} <span class="badge ${level}">${level}</span></h3>
      ${
        missing.length
          ? `<ul>${missing.map(m => `<li>❌ ${m}</li>`).join("")}</ul>`
          : `<p>不足項目は見当たりません。</p>`
      }
    </div>
  `;
}

function runGEODiagnosis(doc, url) {
  const flags = analyzeGEO(doc);

  const repLevel = judgeBasic(flags.rep);
  const structLevel = judgeBasic(flags.struct);
  const entityLevel = judgeEntity(flags.entity);
  const aiLevel = judgeBasic(flags.ai);

  const result = document.getElementById("result");

  result.innerHTML = `
    <div class="card">
      <h2>GEO成熟度スナップショット</h2>
      <p>代表性：<span class="badge ${repLevel}">${repLevel}</span></p>
      <p>構造・QA：<span class="badge ${structLevel}">${structLevel}</span></p>
      <p>実体性：<span class="badge ${entityLevel}">${entityLevel}</span></p>
      <p>AI適性：<span class="badge ${aiLevel}">${aiLevel}</span></p>
    </div>

    ${renderAxis("代表性", repLevel, getMissing(flags.rep, LABELS.rep))}
    ${renderAxis("構造・QA", structLevel, getMissing(flags.struct, LABELS.struct))}
    ${renderAxis("実体性", entityLevel, getMissing(flags.entity, LABELS.entity))}
    ${renderAxis("AI適性", aiLevel, getMissing(flags.ai, LABELS.ai))}

    <div class="card">
      <h2>今後の改善タスク</h2>
      <ul>
        ${!flags.entity.exist ? "<li>会社概要ページを新規作成</li>" : ""}
        ${!flags.struct.faq ? "<li>FAQ（Q&A）を最低3問追加</li>" : ""}
        ${entityLevel !== "強い" ? "<li>写真・実績・数値情報を追加</li>" : ""}
        ${aiLevel !== "強い" ? "<li>『〇〇とは？』解説セクション追加</li>" : ""}
      </ul>
    </div>
  `;
}
