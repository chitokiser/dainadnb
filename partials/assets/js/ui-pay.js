// /assets/js/ui-pay.js
(function () {
  const CFG = window.DAINA_CONFIG;

  function el(tag, cls, html) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  function tag(status, text) {
    return el("span", "tag " + status, text);
  }

  function txLink(txHash) {
    const a = el("a", "link mono", "tx " + txHash.slice(0, 10) + "…");
    a.href = CFG.EXPLORER_TX + txHash;
    a.target = "_blank";
    a.rel = "noreferrer";
    return a;
  }

  function setBoxVisible(box, on) {
    if (!box) return;
    box.classList.toggle("hide", !on);
  }

  function humanRevert(msg) {
    if (!msg) return "";
    if (msg.includes("buy cap")) return "buy cap: 이 상품은 구매 한도(캡)에 도달했습니다.";
    if (msg.includes("EXP_NOT_ENOUGH")) return "EXP가 부족합니다.";
    if (msg.includes("NOT_MEMBER")) return "멤버가 아닙니다.";
    if (msg.includes("execution reverted")) return "컨트랙트에서 거래가 거절되었습니다. 상품 상태/한도/승인액을 확인하세요.";
    return "";
  }

  // UX: approve → buy → confirm 을 한 화면에서 진행상태로 안내
  async function approveAndBuy({ box, buyer, productId, priceWei, onApproved, onBought, onError }) {
    try {
      if (!box) throw new Error("pay box missing");
      setBoxVisible(box, true);
      box.innerHTML = "";

      box.appendChild(el("div", "muted small", "결제 진행 단계 (approve → buy → 확인)"));

      const step1 = el("div", "paystep");
      const step2 = el("div", "paystep");
      const step3 = el("div", "paystep");

      step1.appendChild(el("div", "", "<div>1단계: 결제 승인</div><div class='muted small'>HEX allowance 설정</div>"));
      step1.appendChild(tag("warn", "대기"));

      step2.appendChild(el("div", "", "<div>2단계: 결제 실행</div><div class='muted small'>buy(productId)</div>"));
      step2.appendChild(tag("warn", "대기"));

      step3.appendChild(el("div", "", "<div>3단계: 결제 확인</div><div class='muted small'>결제내역 기록</div>"));
      step3.appendChild(tag("warn", "대기"));

      box.appendChild(step1);
      box.appendChild(step2);
      box.appendChild(step3);

      // 1) allowance 확인 → 부족하면 approve
      const allow = await window.Platform.allowance(buyer, CFG.PLATFORM_ADDRESS);
      const allowOk = allow.gte(priceWei);

      if (!allowOk) {
        step1.lastChild.replaceWith(tag("warn", "서명 필요"));
        const txA = await window.Platform.approve(CFG.PLATFORM_ADDRESS, priceWei);
        step1.appendChild(txLink(txA.hash));
        step1.querySelector(".tag")?.replaceWith(tag("warn", "승인 대기"));
        await txA.wait(1);
        step1.querySelector(".tag")?.replaceWith(tag("ok", "승인 완료"));
        if (onApproved) onApproved(txA.hash);
      } else {
        step1.lastChild.replaceWith(tag("ok", "승인 이미 충분"));
      }

      // 2) buy
      step2.lastChild.replaceWith(tag("warn", "서명 필요"));
      const txB = await window.Platform.buy(productId);
      step2.appendChild(txLink(txB.hash));
      step2.querySelector(".tag")?.replaceWith(tag("warn", "결제 대기"));
      await txB.wait(1);
      step2.querySelector(".tag")?.replaceWith(tag("ok", "결제 완료"));
      if (onBought) await onBought(txB.hash);

      // 3) confirm
      step3.lastChild.replaceWith(tag("ok", "확인 완료"));
      return true;
    } catch (e) {
      const msg = (e && e.message) ? e.message : String(e);
      const hint = humanRevert(msg);

      if (box) {
        const err = el("div", "paystep");
        err.appendChild(el("div", "", "<div>오류</div><div class='muted small'>" + (hint || msg) + "</div>"));
        err.appendChild(tag("bad", "실패"));
        box.appendChild(err);
      }

      if (onError) onError(e);
      return false;
    }
  }

  window.PayUI = { approveAndBuy };
})();
