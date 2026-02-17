// /assets/js/indexPage.js
const CFG = window.DAINA_CONFIG;

function qs(sel){ return document.querySelector(sel); }

function escapeHtml(s){
  return String(s ?? "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}


function toCard(item) {
  const d = document.createElement("div");
  d.className = "cardItem";
  const thumb = document.createElement("div");
  thumb.className = "thumb";
  thumb.style.backgroundImage = `url(${(Array.isArray(item.imageUrls) && item.imageUrls[0]) ? item.imageUrls[0] : (item.thumbnailUrl || CFG.DEFAULT_THUMB)})`;
  thumb.style.backgroundSize = "cover";
  thumb.style.backgroundPosition = "center";

  const title = document.createElement("div");
  title.innerHTML = `<div class="label">${item.country || ""} ${item.region || ""}</div>
                     <div>${item.title || item.name || "디지털노머드"}</div>
                     <div class="muted small">${item.summary || item.description || ""}</div>`;

  const a = document.createElement("a");
  a.className = "btn btn-ghost";
  a.href = `./bootcamp-detail.html?id=${encodeURIComponent(item.productId)}`;
  a.textContent = "상세 보기";

  d.appendChild(thumb);
  d.appendChild(title);
  d.appendChild(a);
  return d;
}

async function loadNotices() {
  const list = qs("#noticeList");
  const btnMore = qs("#btnMoreNotice");
  if (!window.DB) { list.innerHTML = `<div class="muted">Firestore 설정 필요</div>`; return; }

  // 인덱스(복합) 없이 동작하도록: 최신 20개만 가져온 뒤 클라이언트에서 필터
  const snap = await window.DB.col(CFG.COL.NOTICES)
    .orderBy("createdAt","desc")
    .limit(20)
    .get();

  list.innerHTML = "";

  const rows = [];
  snap.forEach(doc => rows.push({ id: doc.id, ...doc.data() }));
  const filtered = rows.filter(n => (n.status || "") === "PUBLISHED");

  // 처음에는 최대 5개만 표시
  const displayed = filtered.slice(0, 5);
  const hasMore = filtered.length > 5;

  displayed.forEach(n => {
    const row = document.createElement("div");
    row.className = "cardItem";
    row.style.cursor = "pointer";
    
    const content = document.createElement("div");
    content.innerHTML = `
      <div>${escapeHtml(n.title || "공지")}</div>
      <div class="muted" style="font-size:13px;">${escapeHtml(n.summary || "")}</div>`;
    
    const badge = document.createElement("span");
    badge.className = `tag ${n.pinned ? "pinned" : ""}`;
    badge.textContent = n.pinned ? "📌 공지" : "ℹ 소식";
    
    row.appendChild(content);
    row.appendChild(badge);
    
    // 클릭 이벤트
    row.addEventListener("click", () => openNoticeModal(n));
    
    list.appendChild(row);
  });

  // 공지사항이 없는 경우
  if (!filtered.length) {
    list.innerHTML = `<div class="muted">공지사항이 없습니다.</div>`;
    btnMore.style.display = "none";
    return;
  }

  // 더보기 버튼 설정
  if (hasMore) {
    btnMore.style.display = "block";
    btnMore.onclick = () => showAllNotices(filtered);
  } else {
    btnMore.style.display = "none";
  }
}

function showAllNotices(allNotices) {
  const list = qs("#noticeList");
  const btnMore = qs("#btnMoreNotice");
  
  list.innerHTML = "";
  
  allNotices.forEach(n => {
    const row = document.createElement("div");
    row.className = "cardItem";
    row.style.cursor = "pointer";
    
    const content = document.createElement("div");
    content.innerHTML = `
      <div>${escapeHtml(n.title || "공지")}</div>
      <div class="muted">${escapeHtml(n.summary || "")}</div>`;
    
    const badge = document.createElement("span");
    badge.className = `tag ${n.pinned ? "pinned" : ""}`;
    badge.textContent = n.pinned ? "📌 공지" : "ℹ 소식";
    
    row.appendChild(content);
    row.appendChild(badge);
    
    // 클릭 이벤트
    row.addEventListener("click", () => openNoticeModal(n));
    
    list.appendChild(row);
  });
  
  // 버튼 숨김
  btnMore.style.display = "none";
}

function openNoticeModal(notice) {
  const modal = qs("#noticeModal");
  const title = qs("#noticeModalTitle");
  const content = qs("#noticeModalContent");
  
  title.textContent = escapeHtml(notice.title || "공지");
  content.innerHTML = escapeHtml(notice.description || notice.content || notice.summary || "내용이 없습니다.");
  
  modal.classList.remove("hide");
}

function closeNoticeModal() {
  const modal = qs("#noticeModal");
  modal.classList.add("hide");
}

// 모달 닫기 버튼
document.addEventListener("DOMContentLoaded", () => {
  const closeBtn = qs("#noticeModalClose");
  const backdrop = qs(".modal-backdrop");
  const modal = qs("#noticeModal");
  
  if (closeBtn) closeBtn.addEventListener("click", closeNoticeModal);
  if (backdrop) backdrop.addEventListener("click", closeNoticeModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeNoticeModal();
    });
  }
});


async function loadBootcamps() {
  const list = qs("#bootcampList");
  if (!window.DB) { list.innerHTML = `<div class="muted">Firestore 설정 필요</div>`; return; }

  // 인덱스(복합) 없이 동작하도록: 최신 50개만 가져온 뒤 클라이언트에서 필터
  const snap = await window.DB.col(CFG.COL.BOOTCAMPS)
    .orderBy("createdAt","desc")
    .limit(50)
    .get();

  list.innerHTML = "";

  const rows = [];
  snap.forEach(doc => rows.push({ id: doc.id, ...doc.data() }));

  // 노출 조건: status=APPROVED, active=true (없으면 true로 간주)
  const filtered = rows.filter(b => b.hidden !== true && (b.active !== false)).slice(0, 9);

  filtered.forEach(item => list.appendChild(toCard(item)));

  if (!filtered.length) list.innerHTML = `<div class="muted">등록된 디지털노머드가 없습니다.</div>`;
}

async function refreshMemberBox() {
  const st = qs("#meState");
  const registerBox = qs("#registerBox");
  const memberBox = qs("#memberBox");

  const btnConnect = qs("#btnConnect");
  btnConnect?.addEventListener("click", () => window.Wallet.connect().catch(alert));

  if (!window.Wallet?.state?.address) {
    st.textContent = "지갑 미연결";
    registerBox.classList.add("hide");
    memberBox.classList.add("hide");
    return;
  }

  const addr = window.Wallet.state.address;
  st.textContent = "지갑 연결됨: " + window.Wallet.short(addr);

  try {
    const m = await window.Platform.getMember(addr);
    if (!m.exists) {
      registerBox.classList.remove("hide");
      memberBox.classList.add("hide");

      // refreshMemberBox()가 여러 번 호출될 수 있으므로 addEventListener 대신 onclick 사용
      const btnDefault = qs("#btnMentorDefault");
      if (btnDefault) btnDefault.onclick = () => {
        const inp = qs("#mentorInput");
        if (inp) inp.value = CFG.DAINA_BANK;
      };

      const btnRegister = qs("#btnRegister");
      if (btnRegister) btnRegister.onclick = async () => {
        let mentor = (qs("#mentorInput")?.value || "").trim();
        // 편의: 비어있으면 dainaBank를 기본 멘토로 사용
        if (!mentor) mentor = CFG.DAINA_BANK;
        if (!mentor || !mentor.startsWith("0x")) return alert("멘토 주소(0x...)를 입력하세요.");

        const tx = await window.Platform.register(mentor);
        alert("회원가입 tx: " + tx.hash);
        await tx.wait(1);
        await refreshMemberBox();
      };
      return;
    }

    registerBox.classList.add("hide");
    memberBox.classList.remove("hide");
    qs("#meLevel").textContent = m.level;
    qs("#meMentor").textContent = m.mentor;
    qs("#meExp").textContent = m.exp;
    qs("#mePoint").textContent = m.point;
  } catch (e) {
    alert(e.message || String(e));
  }
}

window.addEventListener("daina:walletChanged", refreshMemberBox);

(async function init(){
  await loadNotices();
  await loadBootcamps();
  await refreshMemberBox();
})();