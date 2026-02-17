// /assets/js/adminPage.js
const CFG = window.DAINA_CONFIG;
function qs(sel){ return document.querySelector(sel); }

qs("#btnConnect")?.addEventListener("click", () => window.Wallet.connect().catch(alert));
qs("#btnReload")?.addEventListener("click", () => reloadAll().catch(alert));

qs("#btnImportOnchain")?.addEventListener("click", () => importOnchainToFirestore().catch(alert));

function setActiveTab(tabName) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tabName));
  qs("#pane-bootcamps").classList.toggle("hide", tabName !== "bootcamps");
  qs("#pane-notices").classList.toggle("hide", tabName !== "notices");
  qs("#pane-mentors").classList.toggle("hide", tabName !== "mentors");
}

document.querySelectorAll(".tab").forEach(b => {
  b.addEventListener("click", () => setActiveTab(b.dataset.tab));
});

qs("#selStatus")?.addEventListener("change", () => loadMentorApps().catch(console.warn));
qs("#selBootcampStatus")?.addEventListener("change", () => loadBootcampApps().catch(console.warn));
qs("#selNoticeFilter")?.addEventListener("change", () => loadNoticesAdmin().catch(console.warn));

qs("#btnNoticeNew")?.addEventListener("click", () => resetNoticeEditor());
qs("#btnNoticeSave")?.addEventListener("click", () => saveNotice().catch(alert));

function esc(s){ return (s||"").replace(/[<>&]/g, c=>({ "<":"&lt;",">":"&gt;","&":"&amp;" }[c])); }

function setImportMsg(msg) {
  const el = qs("#importMsg");
  if (el) el.textContent = msg || "";
}

// ===== Notices (Firestore) =====
let editingNoticeId = null;

function setNoticeMsg(msg) {
  const el = qs("#noticeMsg");
  if (el) el.textContent = msg || "";
}

function resetNoticeEditor() {
  editingNoticeId = null;
  const hint = qs("#noticeEditHint");
  if (hint) hint.textContent = "새 공지 작성";

  const t = qs("#inpNoticeTitle");
  const s = qs("#inpNoticeSummary");
  const c = qs("#inpNoticeContent");
  const st = qs("#selNoticeStatus");
  const pin = qs("#chkNoticePinned");

  if (t) t.value = "";
  if (s) s.value = "";
  if (c) c.value = "";
  if (st) st.value = "DRAFT";
  if (pin) pin.checked = false;
}

function noticeRow(docId, n) {
  const row = document.createElement("div");
  row.className = "cardItem";

  row.innerHTML = `
    <div class="row between">
      <div>
        <div>${esc(n.title || "공지")}</div>
        <div class="muted small">${esc(n.summary || "")}</div>
        <div class="muted small">상태: ${esc(n.status || "DRAFT")} · ${n.pinned ? "PIN" : ""}</div>
      </div>
      <div class="row gap">
        <button class="btn btn-ghost" data-edit>수정</button>
        <button class="btn btn-ghost" data-toggle>${(n.status || "DRAFT") === "PUBLISHED" ? "비공개" : "게시"}</button>
      </div>
    </div>
  `;

  row.querySelector("[data-edit]").addEventListener("click", () => {
    editingNoticeId = docId;
    const hint = qs("#noticeEditHint");
    if (hint) hint.textContent = `수정 중: ${docId}`;

    qs("#inpNoticeTitle").value = n.title || "";
    qs("#inpNoticeSummary").value = n.summary || "";
    qs("#inpNoticeContent").value = n.content || "";
    qs("#selNoticeStatus").value = n.status || "DRAFT";
    qs("#chkNoticePinned").checked = !!n.pinned;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  row.querySelector("[data-toggle]").addEventListener("click", async () => {
    const ok = await gate();
    if (!ok) return;
    const next = (n.status || "DRAFT") === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    await window.DB.doc(CFG.COL.NOTICES, docId).update({
      status: next,
      updatedAt: window.DB.now(),
    });
    await loadNoticesAdmin();
  });

  return row;
}

async function saveNotice() {
  setNoticeMsg("");
  const ok = await gate();
  if (!ok) return;

  const title = (qs("#inpNoticeTitle")?.value || "").trim();
  const summary = (qs("#inpNoticeSummary")?.value || "").trim();
  const content = (qs("#inpNoticeContent")?.value || "").trim();
  const status = qs("#selNoticeStatus")?.value || "DRAFT";
  const pinned = !!qs("#chkNoticePinned")?.checked;

  if (!title) return alert("제목을 입력하세요.");

  const addr = window.Wallet?.state?.address || "";
  const base = {
    title,
    summary,
    content,
    status,
    pinned,
    author: addr,
    updatedAt: window.DB.now(),
  };

  if (editingNoticeId) {
    await window.DB.doc(CFG.COL.NOTICES, editingNoticeId).set(base, { merge: true });
    setNoticeMsg(`저장 완료: ${editingNoticeId}`);
  } else {
    base.createdAt = window.DB.now();
    const ref = await window.DB.col(CFG.COL.NOTICES).add(base);
    setNoticeMsg(`생성 완료: ${ref.id}`);
  }

  resetNoticeEditor();
  await loadNoticesAdmin();
}

async function loadNoticesAdmin() {
  const list = qs("#noticeListAdmin");
  if (!list) return;
  list.innerHTML = "";
  const ok = await gate();
  if (!ok) return;

  const filter = qs("#selNoticeFilter")?.value || "";
  let ref = window.DB.col(CFG.COL.NOTICES).orderBy("createdAt", "desc");
  if (filter) ref = ref.where("status", "==", filter);

  setNoticeMsg("로딩...");
  const snap = await ref.limit(50).get();
  setNoticeMsg(`총 ${snap.size}개`);

  snap.forEach(doc => list.appendChild(noticeRow(doc.id, doc.data())));
  if (!snap.size) list.innerHTML = `<div class="muted">공지 없음</div>`;
}

async function importOnchainToFirestore() {
  setImportMsg("");
  const ok = await gate();
  if (!ok) return;

  const raw = (qs("#inpImportProductId")?.value || "").trim();
  const id = Number(raw);
  if (!raw || !Number.isFinite(id) || id < 0) {
    alert("productId 숫자를 입력하세요. 예: 4");
    return;
  }

  setImportMsg("온체인 조회 중...");
  const p = await window.Platform.getProduct(id);
  if (!p || !p.name) throw new Error("온체인 상품을 찾지 못했습니다.");

  const priceHex = (() => {
    try { return ethers.utils.formatUnits(p.price, 18); } catch (e) { return String(p.price); }
  })();

  const docId = String(id);
  const ref = window.DB.doc(CFG.COL.BOOTCAMPS, docId);
  const snap = await ref.get();
  const isNew = !snap.exists;

  const base = {
    productId: id,
    // 화면 호환 필드
    title: p.name,
    name: p.name,
    registrar: p.registrar,
    commissionPercent: p.commissionPercent,
    active: !!p.active,

    // 가격은 onchain raw + 표시용 둘 다 저장
    priceWei: String(p.price),
    priceHex: String(priceHex),

    // 오프체인 기본값
    thumbnailUrl: CFG.DEFAULT_THUMB,
    summary: "",
    description: "",
    country: "",
    region: "",
    hidden: false,

    // 상태
    status: snap.exists ? (snap.data()?.status || "PENDING") : "PENDING",
    updatedAt: window.DB.now(),
  };
  if (isNew) base.createdAt = window.DB.now();

  await ref.set(base, { merge: true });
  setImportMsg(`완료: productId ${id} 를 Firestore ${isNew ? "생성" : "동기화"} 했습니다.`);
  await loadBootcampApps();
}

function mentorRow(docId, a) {
  const row = document.createElement("div");
  row.className = "cardItem";

  row.innerHTML = `
    <div class="row between">
      <div>
        <div>신청자: <span class="mono">${esc(a.applicant)}</span></div>
        <div class="muted small">지역: ${esc(a.region)} · SNS: ${esc(a.snsId)}</div>
        <div class="muted small">가격(HEX): ${esc(a.priceHex)}</div>
      </div>
      <span class="tag">${esc(a.status)}</span>
    </div>
    <div class="divider"></div>
    <div class="muted small">${esc(a.serviceDesc || "").replace(/\n/g,"<br/>")}</div>
    <div class="divider"></div>
    <div class="grid2">
      <div>
        <div class="label">관리자 메모</div>
        <input class="input" data-memo value="${esc(a.adminMemo||"")}" />
      </div>
      <div>
        <div class="label">썸네일</div>
        <input class="input" data-thumb value="${esc(a.thumbnailUrl||"")}" />
      </div>
    </div>
    <div class="row gap">
      <button class="btn btn-ghost" data-approve>승인</button>
      <button class="btn btn-ghost" data-reject>거절</button>
      <button class="btn btn-ghost" data-save>메모 저장</button>
    </div>
  `;

  row.querySelector("[data-save]").addEventListener("click", async () => {
    const memo = row.querySelector("[data-memo]").value;
    const thumb = row.querySelector("[data-thumb]").value || CFG.DEFAULT_THUMB;
    await window.DB.doc(CFG.COL.MENTOR_APPS, docId).update({
      adminMemo: memo,
      thumbnailUrl: thumb,
      updatedAt: window.DB.now(),
    });
    alert("저장 완료");
  });

  row.querySelector("[data-approve]").addEventListener("click", async () => {
    const memo = row.querySelector("[data-memo]").value;
    const thumb = row.querySelector("[data-thumb]").value || CFG.DEFAULT_THUMB;

    await window.DB.doc(CFG.COL.MENTOR_APPS, docId).update({
      status: "APPROVED",
      adminMemo: memo,
      thumbnailUrl: thumb,
      updatedAt: window.DB.now(),
    });

    alert("승인 완료");
    await loadMentorApps();
  });

  row.querySelector("[data-reject]").addEventListener("click", async () => {
    const memo = row.querySelector("[data-memo]").value;

    await window.DB.doc(CFG.COL.MENTOR_APPS, docId).update({
      status: "REJECTED",
      adminMemo: memo,
      updatedAt: window.DB.now(),
    });

    alert("거절 완료");
    await loadMentorApps();
  });

  return row;
}

function bootcampRow(docId, b) {
  const row = document.createElement("div");
  row.className = "cardItem";

  row.innerHTML = `
    <div class="row between">
      <div>
        <div>productId: <span class="mono">${esc(String(b.productId || docId))}</span></div>
        <div>${esc(b.title || b.name || "-")}</div>
        <div class="muted small">등록자: <span class="mono">${esc(b.registrar || "-")}</span></div>
        <div class="muted small">지역: ${esc(b.country || "-")} · ${esc(b.region || "-")} / 가격(HEX): ${esc(b.priceHex || "-")} / 수당%: ${esc(String(b.commissionPercent ?? "-"))}</div>
      </div>
      <span class="tag">${esc(b.status || "-")}</span>
    </div>

    <div class="divider"></div>

    <div class="grid2">
      <div>
        <div class="label">카드 타이틀</div>
        <input class="input" data-title value="${esc(b.title || b.name || "")}" />
      </div>
      <div>
        <div class="label">요약</div>
        <input class="input" data-summary value="${esc(b.summary || "")}" />
      </div>
    </div>

    <div class="grid2 top">
      <div>
        <div class="label">국가</div>
        <input class="input" data-country value="${esc(b.country || "")}" />
      </div>
      <div>
        <div class="label">지역</div>
        <input class="input" data-region value="${esc(b.region || "")}" />
      </div>
    </div>

    <div class="label top">썸네일 URL</div>
    <input class="input" data-thumb value="${esc(b.thumbnailUrl || "")}" />

    <div class="label top">상세설명</div>
    <textarea class="input" data-desc rows="4">${esc(b.description || "")}</textarea>

    <div class="row gap top">
      <button class="btn btn-ghost" data-approve>승인</button>
      <button class="btn btn-ghost" data-reject>거절</button>
      <button class="btn btn-ghost" data-save>저장</button>
      <label class="row gap muted small">
        <input type="checkbox" data-active ${b.active ? "checked" : ""} />
        active
      </label>
      <label class="row gap muted small">
        <input type="checkbox" data-hidden ${b.hidden ? "checked" : ""} />
        숨김
      </label>
    </div>
  `;

  async function saveOnly() {
    const patch = {
      title: row.querySelector("[data-title]").value,
      summary: row.querySelector("[data-summary]").value,
      country: row.querySelector("[data-country]").value,
      region: row.querySelector("[data-region]").value,
      thumbnailUrl: row.querySelector("[data-thumb]").value || CFG.DEFAULT_THUMB,
      description: row.querySelector("[data-desc]").value,
      active: !!row.querySelector("[data-active]").checked,
      hidden: !!row.querySelector("[data-hidden]")?.checked,
      updatedAt: window.DB.now(),
    };
    await window.DB.doc(CFG.COL.BOOTCAMPS, docId).update(patch);
  }

  row.querySelector("[data-save]").addEventListener("click", async () => {
    await saveOnly();
    alert("저장 완료");
  });

  row.querySelector("[data-approve]").addEventListener("click", async () => {
    await saveOnly();
    await window.DB.doc(CFG.COL.BOOTCAMPS, docId).update({
      status: "APPROVED",
      updatedAt: window.DB.now(),
    });
    alert("승인 완료");
    await loadBootcampApps();
  });

  row.querySelector("[data-reject]").addEventListener("click", async () => {
    await saveOnly();
    await window.DB.doc(CFG.COL.BOOTCAMPS, docId).update({
      status: "REJECTED",
      updatedAt: window.DB.now(),
    });
    alert("거절 완료");
    await loadBootcampApps();
  });

  return row;
}

async function gate() {
  const gateMsg = qs("#gateMsg");
  const adminArea = qs("#adminArea");

  if (!window.Wallet?.state?.address) {
    gateMsg.textContent = "지갑 미연결";
    adminArea.classList.add("hide");
    return false;
  }

  if (!window.DB) {
    gateMsg.textContent = "Firestore 설정 필요";
    adminArea.classList.add("hide");
    return false;
  }

  const addr = window.Wallet.state.address;
  const ok = await window.Platform.isAdmin(addr);

  gateMsg.textContent = ok ? "접근 허용: " + window.Wallet.short(addr) : "접근 거부: 관리자 지갑이 아닙니다.";
  adminArea.classList.toggle("hide", !ok);
  return ok;
}

async function loadMentorApps() {
  const list = qs("#appList");
  list.innerHTML = "";
  const ok = await gate();
  if (!ok) return;

  const st = qs("#selStatus").value;
  let ref = window.DB.col(CFG.COL.MENTOR_APPS).orderBy("createdAt","desc");
  if (st) ref = ref.where("status","==",st);

  const snap = await ref.limit(50).get();
  snap.forEach(doc => list.appendChild(mentorRow(doc.id, doc.data())));
  if (!snap.size) list.innerHTML = `<div class="muted">신청 없음</div>`;
}

async function loadBootcampApps() {
  const list = qs("#bootcampAppList");
  list.innerHTML = "";
  const ok = await gate();
  if (!ok) return;

  const st = qs("#selBootcampStatus").value;
  let ref = window.DB.col(CFG.COL.BOOTCAMPS).orderBy("createdAt","desc");
  if (st) ref = ref.where("status","==",st);

  const snap = await ref.limit(50).get();
  snap.forEach(doc => list.appendChild(bootcampRow(doc.id, doc.data())));
  if (!snap.size) list.innerHTML = `<div class="muted">신청 없음</div>`;
}

async function reloadAll() {
  await gate();
  await loadBootcampApps();
  await loadMentorApps();
  await loadNoticesAdmin();
}

window.addEventListener("daina:walletChanged", () => reloadAll().catch(console.warn));

(async function init(){
  setActiveTab("bootcamps");
  resetNoticeEditor();
  await initRegisterSection().catch(console.warn);
  await reloadAll().catch(console.warn);
})();

// ===== Register (온체인 register(address mentor)) =====

function setRegisterMsg(msg, isError) {
  const el = qs("#registerMsg");
  if (!el) return;
  el.textContent = msg || "";
  el.style.color = isError ? "#e55" : "";
}

async function initRegisterSection() {
  try {
    const rpcUrl = (window.DAINA_CONFIG?.RPC_URL) || "https://opbnb-mainnet-rpc.bnbchain.org";
    const provider = ethers?.providers?.JsonRpcProvider
      ? new ethers.providers.JsonRpcProvider(rpcUrl)
      : new ethers.JsonRpcProvider(rpcUrl);

    const c = new ethers.Contract(
      CFG.PLATFORM_ADDRESS,
      ["function dainaBank() view returns (address)"],
      provider
    );
    const bankAddr = await c.dainaBank();
    const el = qs("#showDainaBank");
    if (el) {
      el.textContent = bankAddr;
      el.addEventListener("click", () => {
        const inp = qs("#inpRegisterMentor");
        if (inp) inp.value = bankAddr;
        setRegisterMsg("DainaBank 주소가 자동 입력되었습니다.");
      });
    }
  } catch (e) {
    const el = qs("#showDainaBank");
    if (el) el.textContent = "(조회 실패)";
  }
}

qs("#btnRegister")?.addEventListener("click", async () => {
  setRegisterMsg("");

  if (!window.Wallet?.state?.address) {
    setRegisterMsg("⚠ 먼저 지갑을 연결하세요.", true);
    return;
  }

  const mentorAddr = (qs("#inpRegisterMentor")?.value || "").trim();
  if (!mentorAddr || !mentorAddr.startsWith("0x") || mentorAddr.length !== 42) {
    setRegisterMsg("⚠ 유효한 멘토 주소를 입력하세요. (0x... 42자리)", true);
    return;
  }

  try {
    setRegisterMsg("⏳ 회원 여부 확인 중...");
    const me = await window.Platform.getMember(window.Wallet.state.address);
    if (me && me.exists) {
      setRegisterMsg("ℹ 이미 등록된 회원입니다. register가 필요하지 않습니다.", true);
      return;
    }
  } catch (_) { /* 미회원이면 에러 무시하고 진행 */ }

  try {
    setRegisterMsg("⏳ 지갑에서 트랜잭션 서명을 확인해주세요...");
    const tx = await window.Platform.register(mentorAddr);
    setRegisterMsg("⏳ 트랜잭션 전송됨. 블록 컨펌 대기 중... (" + tx.hash.slice(0, 12) + "…)");
    await tx.wait();
    setRegisterMsg("✅ 온체인 회원가입 완료! TX: " + tx.hash);
    await loadMentorApps().catch(console.warn);
  } catch (err) {
    const msg = err?.reason || err?.data?.message || err?.message || String(err);
    setRegisterMsg("❌ 실패: " + msg, true);
  }
});


