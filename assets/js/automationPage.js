// /public/assets/js/pages/automationPage.js
const CFG = window.DAINA_CONFIG;
function qs(sel){ return document.querySelector(sel); }

let selectedAutoProduct = null;
let priceWei = null;

function autoCard({ key, title, desc, productId }) {
  const d = document.createElement("div");
  d.className = "cardItem";
  d.innerHTML = `
    <div class="thumb" style="background-image:url(${CFG.DEFAULT_THUMB});background-size:cover;background-position:center;"></div>
    <div>
      <div class="label">${key}</div>
      <div>${title}</div>
      <div class="muted small">${desc}</div>
      <div class="muted small">상품ID: ${productId} (온체인 Product)</div>
    </div>
    <button class="btn btn-ghost">선택</button>
  `;
  d.querySelector("button").addEventListener("click", async () => {
    selectedAutoProduct = { key, title, productId };
    const p = await window.Platform.getProduct(productId);
    priceWei = ethers.BigNumber.from(p.price);
    qs("#autoMsg").textContent = `선택됨: ${title} / 가격 ${ethers.utils.formatUnits(priceWei,18)} HEX`;
  });
  return d;
}

async function loadAutomationProducts() {
  const list = qs("#autoList");

  // 여기서는 예시로 "온체인 productId"만 매핑해서 보여줌
  // 실제는 Firestore에 automation 상품 문서로 분리하는 것을 추천
  const presets = [
    { key:"BLOGGER", title:"구글 블로그 자동 포스팅 (1년)", desc:"시트 주제로 매일 1회 자동 포스팅", productId: 1001 },
    { key:"FACEBOOK", title:"페이스북 자동 포스팅 (1년)", desc:"콘텐츠 자동 게시", productId: 1002 },
    { key:"INSTAGRAM", title:"인스타그램 자동 포스팅 (1년)", desc:"콘텐츠 자동 게시", productId: 1003 },
  ];

  list.innerHTML = "";
  presets.forEach(p => list.appendChild(autoCard(p)));
}

async function saveAutomationOrder({ txHash }) {
  if (!window.DB) return;

  const buyer = window.Wallet.state.address;
  const blogId = (qs("#blogId").value || "").trim();
  const sheetId = (qs("#sheetId").value || "").trim();
  const credentialId = (qs("#credentialId").value || "").trim();

  await window.DB.col(CFG.COL.AUTO_ORDERS).add({
    buyer,
    productId: selectedAutoProduct.productId,
    providerType: selectedAutoProduct.key,
    blogId,
    sheetId,
    credentialId,
    startAt: window.DB.now(),
    expireAt: null, // 서버에서 1년 계산 후 채우는 것을 권장
    status: "PENDING", // 서버 활성화 후 ACTIVE로 변경 권장
    txHash,
    chainId: CFG.CHAIN_ID,
    createdAt: window.DB.now(),
    updatedAt: window.DB.now(),
  });

  await window.DB.col(CFG.COL.PURCHASES).add({
    buyer,
    productId: selectedAutoProduct.productId,
    category: "AUTOMATION",
    amountWei: priceWei.toString(),
    amountHex: ethers.utils.formatUnits(priceWei, 18),
    txHash,
    chainId: CFG.CHAIN_ID,
    status: "CONFIRMED",
    createdAt: window.DB.now(),
    confirmedAt: window.DB.now(),
  });
}

function bindPay() {
  qs("#btnConnect")?.addEventListener("click", () => window.Wallet.connect().catch(alert));

  qs("#btnOAuth")?.addEventListener("click", () => {
    alert("여기서는 뼈대만 포함. 권장: backend OAuth URL로 이동 후 credentialId 발급.");
  });

  qs("#btnAutoPay")?.addEventListener("click", async () => {
    const msg = qs("#autoMsg");
    const box = qs("#payStepBox");
    msg.textContent = "";

    try {
      await window.Wallet.connect();

      const buyer = window.Wallet.state.address;
      const m = await window.Platform.getMember(buyer);
      if (!m.exists) return alert("멤버가 아닙니다. 홈에서 회원가입 후 진행하세요.");

      if (!selectedAutoProduct || !priceWei) return alert("자동화 상품을 먼저 선택하세요.");

      const blogId = (qs("#blogId").value || "").trim();
      const sheetId = (qs("#sheetId").value || "").trim();
      const credentialId = (qs("#credentialId").value || "").trim();
      if (!blogId || !sheetId) return alert("블로그ID/시트ID를 입력하세요.");
      if (!credentialId) {
        // 임시 허용 (테스트). 운영은 backend로만 받는 것이 안전.
        if (!confirm("credentialId가 비어있습니다. 테스트로 계속 진행할까요?")) return;
      }

      const ok = await window.PayUI.approveAndBuy({
        box,
        buyer,
        productId: selectedAutoProduct.productId,
        priceWei,
        onBought: async (txHash) => {
          await saveAutomationOrder({ txHash });
        }
      });

      if (ok) msg.textContent = "결제 완료. 자동화 활성화는 서버 연동 후 ACTIVE로 전환하세요.";
    } catch (e) {
      alert(e.message || String(e));
    }
  });
}

(async function init(){
  await loadAutomationProducts();
  bindPay();
})();