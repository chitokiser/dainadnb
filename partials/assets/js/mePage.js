// /assets/js/mePage.js
const CFG = window.DAINA_CONFIG;
function qs(sel){ return document.querySelector(sel); }

qs("#btnConnect")?.addEventListener("click", () => window.Wallet.connect().catch(alert));

function fmtHex(weiStr) {
  try { return ethers.utils.formatUnits(weiStr || "0", 18); } catch { return String(weiStr || "0"); }
}

async function renderMember(addr) {
  qs("#addr").textContent = addr;

  const m = await window.Platform.getMember(addr);

  const memberArea = qs("#memberArea");
  const joinArea = qs("#joinArea");

  if (!m.exists) {
    memberArea.classList.add("hide");
    joinArea.classList.remove("hide");
    qs("#mentor").textContent = "-";
    return;
  }

  joinArea.classList.add("hide");
  memberArea.classList.remove("hide");

  qs("#mentor").textContent = m.mentor;
  qs("#level").textContent = String(m.level);
  qs("#point").textContent = fmtHex(m.point) + " HEX";
  qs("#withdrawn").textContent = fmtHex(m.totalWithdrawn) + " HEX";
  qs("#receivedHexTotal").textContent = fmtHex(m.receivedHexTotal) + " HEX";

  // EXP progress (다음 레벨업 필요치)
  const required = await window.Platform.requiredExpForLevelUp(addr);
  const exp = Number(m.exp || "0");
  const req = Number(required || "0");
  const pct = req > 0 ? Math.max(0, Math.min(100, (exp / req) * 100)) : 0;

  qs("#expBar").style.width = pct.toFixed(2) + "%";
  qs("#expText").textContent = "EXP " + exp + " / " + req + " (다음 레벨업 필요 EXP)";

  // level up
  qs("#btnLevelUp").onclick = async () => {
    try {
      await window.Wallet.connect();
      const tx = await window.Platform.levelUp();
      qs("#expText").textContent = "레벨업 트랜잭션 대기… " + tx.hash.slice(0, 10) + "…";
      await tx.wait(1);
      await renderMember(addr);
      alert("레벨업 완료");
    } catch (e) {
      alert(e.message || String(e));
    }
  };

  // withdraw
  qs("#btnWithdraw").onclick = async () => {
    try {
      await window.Wallet.connect();
      const v = (qs("#wdAmount").value || "").trim();
      let amt = ethers.constants.Zero;
      if (v) amt = ethers.utils.parseUnits(v, 18);

      qs("#wdMsg").textContent = "인출 트랜잭션 서명/대기…";
      const tx = await window.Platform.withdraw(amt);
      qs("#wdMsg").textContent = "인출 대기… " + tx.hash.slice(0, 10) + "…";
      await tx.wait(1);
      qs("#wdAmount").value = "";
      qs("#wdMsg").textContent = "인출 완료";
      await renderMember(addr);
    } catch (e) {
      qs("#wdMsg").textContent = "";
      alert(e.message || String(e));
    }
  };
}

function bindRegister() {
  qs("#btnRegister")?.addEventListener("click", async () => {
    const msg = qs("#regMsg");
    msg.textContent = "";
    try {
      await window.Wallet.connect();
      const addr = window.Wallet.state.address;

      const mentor = (qs("#mentorAddr").value || "").trim();
      if (!mentor) return alert("멘토 주소를 입력하세요.");

      msg.textContent = "회원가입 서명…";
      const tx = await window.Platform.register(mentor);
      msg.textContent = "대기… " + tx.hash.slice(0, 10) + "…";
      await tx.wait(1);

      msg.textContent = "가입 완료";
      await renderMember(addr);
    } catch (e) {
      msg.textContent = "";
      alert(e.message || String(e));
    }
  });
}

async function loadPurchases() {
  const box = qs("#purchaseList");
  box.innerHTML = "";
  if (!window.DB) { box.innerHTML = `<div class="muted">Firestore 설정 필요</div>`; return; }
  const addr = window.Wallet?.state?.address;
  if (!addr) { box.innerHTML = `<div class="muted">지갑 연결 필요</div>`; return; }

  const snap = await window.DB.col(CFG.COL.PURCHASES)
    .where("buyer","==",addr)
    .orderBy("createdAt","desc")
    .limit(50)
    .get();

  snap.forEach(doc => {
    const p = doc.data();
    const row = document.createElement("div");
    row.className = "cardItem";
    row.innerHTML = `
      <div class="row between">
        <div>
          <div>${p.category} · 상품 ${p.productId}</div>
          <div class="muted small mono">${p.txHash || "-"}</div>
        </div>
        <span class="tag">${p.status || "-"}</span>
      </div>
      <div class="muted small">금액: ${p.amountHex || "-"} HEX</div>
    `;
    box.appendChild(row);
  });

  if (!snap.size) box.innerHTML = `<div class="muted">결제내역 없음</div>`;
}

async function loadAutoOrders() {
  const box = qs("#autoOrders");
  box.innerHTML = "";
  if (!window.DB) { box.innerHTML = `<div class="muted">Firestore 설정 필요</div>`; return; }
  const addr = window.Wallet?.state?.address;
  if (!addr) { box.innerHTML = `<div class="muted">지갑 연결 필요</div>`; return; }

  const snap = await window.DB.col(CFG.COL.AUTO_ORDERS)
    .where("buyer","==",addr)
    .orderBy("createdAt","desc")
    .limit(50)
    .get();

  snap.forEach(doc => {
    const o = doc.data();
    const row = document.createElement("div");
    row.className = "cardItem";
    row.innerHTML = `
      <div class="row between">
        <div>
          <div>${o.providerType} · 상품 ${o.productId}</div>
          <div class="muted small">blogId: ${o.blogId || "-"}</div>
          <div class="muted small">sheetId: ${o.sheetId || "-"}</div>
        </div>
        <span class="tag">${o.status || "-"}</span>
      </div>
      <div class="muted small mono">tx: ${o.txHash || "-"}</div>
    `;
    box.appendChild(row);
  });

  if (!snap.size) box.innerHTML = `<div class="muted">마켓팅 자동화 주문 없음</div>`;
}

window.addEventListener("daina:walletChanged", async () => {
  const addr = window.Wallet?.state?.address;
  if (!addr) return;

  await renderMember(addr).catch(console.warn);
  await loadPurchases().catch(console.warn);
  await loadAutoOrders().catch(console.warn);
});

(async function init(){
  bindRegister();
  const addr = window.Wallet?.state?.address;
  if (!addr) return;
  await renderMember(addr).catch(console.warn);
  await loadPurchases().catch(console.warn);
  await loadAutoOrders().catch(console.warn);
})();
