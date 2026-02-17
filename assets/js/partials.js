// /public/assets/js/partials.js
(async function () {
  async function load(id, url) {
    const el = document.getElementById(id);
    if (!el) return;
    const res = await fetch(url);
    el.innerHTML = await res.text();
  }

  await load("site-header", "./partials/header.html");
  await load("site-footer", "./partials/footer.html");

  // header 지갑 버튼 연결
  const btn = document.getElementById("hdrConnect");
  if (btn) btn.addEventListener("click", async () => window.Wallet?.connect?.());

  // header 주소 표시 업데이트
  window.addEventListener("daina:walletChanged", () => {
    const addr = window.Wallet?.state?.address;
    const el = document.getElementById("hdrAddr");
    if (!el) return;
    el.textContent = addr ? window.Wallet.short(addr) : "Not connected";
  });
})();