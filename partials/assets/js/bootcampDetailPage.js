// /assets/js/bootcampDetailPage.js
(function () {
  const qs = (sel) => document.querySelector(sel);
  const qsa = (sel) => Array.from(document.querySelectorAll(sel));

  const escapeHtml = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  const nowTs = () => Date.now();

  function openModal(backdropId, on) {
    const bd = qs(backdropId);
    if (!bd) return;
    bd.classList.toggle("hide", !on);
  }

  function sanitizeInput(str) {
    return (str || "").trim();
  }

  // 이미지 URL 입력(최대 10개) - 개별 입력칸 + 미리보기
  function ensureImageRow(wrapEl, value = "") {
    const idx = wrapEl.querySelectorAll('.imgurl-item').length + 1;
    const row = document.createElement("div");
    row.className = "imgurl-item";
    row.innerHTML = `
      <div class="imgurl-num">${idx}</div>
      <input class="input" data-imgurl="1" placeholder="https://이미지주소를 입력하세요" value="${String(value || "").replace(/"/g, "&quot;")}" />
      <div class="imgurl-preview"></div>
      <button class="imgurl-del" type="button" data-imgdel="1" title="삭제">&times;</button>
    `;
    const inp = row.querySelector('[data-imgurl="1"]');
    const preview = row.querySelector('.imgurl-preview');

    // 미리보기 업데이트
    function updatePreview() {
      const url = (inp.value || "").trim();
      if (url && /^https?:\/\/.+/i.test(url)) {
        preview.style.backgroundImage = `url('${url.replace(/'/g, "\\'")}')`;
      } else {
        preview.style.backgroundImage = "";
      }
    }
    inp.addEventListener("input", updatePreview);
    inp.addEventListener("change", updatePreview);
    updatePreview();

    row.querySelector('[data-imgdel="1"]').addEventListener("click", () => {
      row.remove();
      renumberImageRows(wrapEl);
    });
    wrapEl.appendChild(row);
  }

  function renumberImageRows(wrapEl) {
    wrapEl.querySelectorAll('.imgurl-num').forEach((el, i) => {
      el.textContent = i + 1;
    });
  }

  function getImageUrlsFromWrap(wrapSelector) {
    const wrap = qs(wrapSelector);
    if (!wrap) return [];
    const urls = Array.from(wrap.querySelectorAll('input[data-imgurl="1"]'))
      .map((i) => sanitizeInput(i.value))
      .filter(Boolean);
    return urls.slice(0, 10);
  }

  function setImageUrlsToWrap(wrapSelector, urls) {
    const wrap = qs(wrapSelector);
    if (!wrap) return;
    wrap.innerHTML = "";
    const arr = Array.isArray(urls) ? urls.slice(0, 10) : [];
    if (!arr.length) {
      ensureImageRow(wrap, "");
      return;
    }
    for (const u of arr) ensureImageRow(wrap, u);
  }

  function bindImageAddButton(btnSelector, wrapSelector) {
    const btn = qs(btnSelector);
    const wrap = qs(wrapSelector);
    if (!btn || !wrap) return;
    btn.addEventListener("click", () => {
      const count = wrap.querySelectorAll('input[data-imgurl="1"]').length;
      if (count >= 10) {
        alert("이미지 URL은 최대 10개까지 추가할 수 있습니다.");
        return;
      }
      ensureImageRow(wrap, "");
    });
  }

  function toHexDisplay(weiStr) {
    try {
      return window.ethers.utils.formatUnits(weiStr, 18);
    } catch {
      return String(weiStr);
    }
  }

  function parseId() {
    const u = new URL(location.href);
    const id = u.searchParams.get("id");
    if (!id) return null;
    if (!/^\d+$/.test(id)) return null;
    return id;
  }

  const DB = () => window.DB;

  let currentAccount = null;
  let currentMember = null;
  let state = {
    productId: null,
    onchain: null,
    offchain: null,
  };

  async function connectIfNeeded() {
    await window.Wallet.connect();
    currentAccount = window.Wallet.state.address;
    currentMember = await window.Platform.getMember(currentAccount);
    return { currentAccount, currentMember };
  }

  function isLevel4() {
    return currentMember?.exists && Number(currentMember.level) >= 4;
  }

  function canEdit() {
    const p = state.onchain;
    if (!p || !currentAccount) return false;
    if (!isLevel4()) return false;
    return String(p.registrar || "").toLowerCase() === String(currentAccount).toLowerCase();
  }

  function setThumb(url) {
    const el = qs("#thumb");
    if (!el) return;
    if (!url) {
      el.style.backgroundImage = "";
      el.innerHTML = `<div class="muted">이미지 없음</div>`;
      return;
    }
    el.innerHTML = "";
    el.style.backgroundImage = `url('${url.replace(/'/g, "\\'")}')`;
  }

  function renderGallery(urls = []) {
    const box = qs("#gallery");
    if (!box) return;
    const arr = (Array.isArray(urls) ? urls : []).filter(Boolean).slice(0, 10);
    if (!arr.length) {
      box.innerHTML = "";
      return;
    }

    box.innerHTML = arr
      .map(
        (u, idx) =>
          `<button class="gimg" type="button" data-g="${idx}" style="background-image:url('${escapeHtml(u)}')" aria-label="image"></button>`
      )
      .join("");

    qsa("#gallery [data-g]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-g"));
        const u = arr[i];
        setThumb(u);
      });
    });
  }

  async function loadDetail() {
    const pid = parseId();
    if (!pid) {
      alert("잘못된 접근입니다. id 파라미터가 필요합니다.");
      location.href = "./bootcamp.html";
      return;
    }

    state.productId = pid;

    const on = await window.Platform.getProduct(pid);
    state.onchain = on;

    // offchain meta: (1) 문서ID=productId 우선, (2) productId 쿼리 fallback
    let off = null;
    try {
      const d1 = await DB().col("bootcamps").doc(String(pid)).get();
      if (d1.exists) {
        off = d1.data();
      } else {
        const q = await DB().col("bootcamps").where("productId","==",Number(pid)).limit(1).get();
        if (!q.empty) off = q.docs[0].data();
      }
    } catch (e) {
      console.warn("offchain meta load failed:", e);
    }
    state.offchain = off;

    const title = off?.title || on?.name || `디지털노머드 `;
    qs("#title").textContent = title;
    qs("#loc").textContent = `${off?.country || "-"} / ${off?.region || "-"}`;
    qs("#priceHex").textContent = toHexDisplay(on?.price);
    qs("#desc").textContent = off?.description || off?.summary || "-";

    const thumbUrl = off?.thumbnailUrl || (Array.isArray(off?.imageUrls) ? off.imageUrls[0] : "") || "";
    setThumb(thumbUrl);
    renderGallery(off?.imageUrls || (thumbUrl ? [thumbUrl] : []));

    const hint = qs("#pendingHint");
    if (hint) {
      const hidden = off?.hidden === true;
      const inactive = off?.active === false;
      if (hidden) {
        hint.textContent = "현재 숨김 상태입니다. 관리자에게 문의하세요.";
        hint.classList.remove("hide");
      } else if (inactive) {
        hint.textContent = "현재 비활성 상태입니다. 관리자에게 문의하세요.";
        hint.classList.remove("hide");
      } else {
        hint.classList.add("hide");
      }
    }

    const btnEdit = qs("#btnEdit");
    if (btnEdit) btnEdit.classList.toggle("hide", !canEdit());
  }

  async function handlePay() {
    const msgEl = qs("#payMsg");
    const box = qs("#payStepBox");
    const date = new Date().toISOString().slice(0,10);
    msgEl.textContent = "";

    try {
      await connectIfNeeded();
      if (!currentMember?.exists) throw new Error("멤버가 아닙니다. me.html에서 회원가입 후 이용하세요.");

      const p = state.onchain;
      if (!p) throw new Error("상품 정보를 불러오지 못했습니다.");

      msgEl.textContent = "결제 진행 중...";
      const ok = await window.PayUI.approveAndBuy({
        box,
        buyer: currentAccount,
        productId: state.productId,
        priceWei: p.price,
        onBought: async (txHash) => {
          await DB().col("purchases").add({
            productId: Number(state.productId),
            buyer: currentAccount,
            registrar: p.registrar,
            priceWei: String(p.price),
            date,
            txHash,
            createdAt: nowTs(),
          });
        },
      });

      msgEl.textContent = ok ? "결제 완료. 내 결제내역에 저장되었습니다." : "결제 실패";
    } catch (e) {
      msgEl.textContent = e?.message || String(e);
    }
  }

  async function handleReview() {
    const msgEl = qs("#reviewMsg");
    msgEl.textContent = "";

    try {
      await connectIfNeeded();
      const rating = Number(qs("#rating")?.value || 0);
      const text = sanitizeInput(qs("#reviewText")?.value);
      if (!rating || rating < 1 || rating > 5) throw new Error("별점을 선택하세요.");
      if (!text) throw new Error("후기를 입력하세요.");

      await DB().col("reviews").add({
        productId: Number(state.productId),
        buyer: currentAccount,
        rating,
        text,
        createdAt: nowTs(),
      });

      qs("#reviewText").value = "";
      msgEl.textContent = "리뷰가 등록되었습니다.";
      await loadReviews();
    } catch (e) {
      msgEl.textContent = e?.message || String(e);
    }
  }

  function renderReviewCard(r) {
    const stars = "★★★★★".slice(0, Number(r.rating || 0)).padEnd(5, "☆");
    const who = String(r.buyer || "");
    const whoShort = who ? who.slice(0, 6) + "…" + who.slice(-4) : "-";
    return `
      <div class="card mini">
        <div class="row between">
          <div class="badge">${escapeHtml(stars)}</div>
          <div class="muted small mono">${escapeHtml(whoShort)}</div>
        </div>
        <div>${escapeHtml(r.text || "")}</div>
      </div>
    `;
  }

  async function loadReviews() {
    const list = qs("#reviewList");
    if (!list) return;
    list.innerHTML = "";

    const snap = await DB().col("reviews").where("productId", "==", Number(state.productId)).get();

    const items = [];
    snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (!items.length) {
      list.innerHTML = `<div class="muted">리뷰가 없습니다.</div>`;
      return;
    }
    list.innerHTML = items.map(renderReviewCard).join("");
  }

  function updateThumbPreview() {
    const url = (qs("#eThumb")?.value || "").trim();
    const preview = qs("#eThumbPreview");
    if (!preview) return;
    if (url && /^https?:\/\/.+/i.test(url)) {
      preview.innerHTML = "";
      preview.style.backgroundImage = `url('${url.replace(/'/g, "\\'")}')`;
    } else {
      preview.style.backgroundImage = "";
      preview.innerHTML = `<span class="muted small">미리보기</span>`;
    }
  }

  function updateDescCount() {
    const desc = qs("#eDesc")?.value || "";
    const el = qs("#eDescCount");
    if (el) el.textContent = `${desc.length}자`;
  }

  function setEditMsg(text, type) {
    const el = qs("#editMsg");
    if (!el) return;
    el.textContent = text;
    el.className = "edit-msg" + (type ? " " + type : "");
  }

  async function openEditModal() {
    await connectIfNeeded();
    if (!canEdit()) {
      alert("내가 등록한 상품(레벨4+)만 수정 가능합니다.");
      return;
    }

    const pid = state.productId;
    const on = state.onchain;
    const off = state.offchain;

    qs("#editOnchainInfo").textContent =
      `ID ${pid}  ·  ${on.name}  ·  ${toHexDisplay(on.price)} HEX  ·  수당 ${on.commissionPercent}%  (온체인 — 변경불가)`;

    qs("#eThumb").value = off?.thumbnailUrl || "";
    updateThumbPreview();
    setImageUrlsToWrap("#eImagesWrap", off?.imageUrls || []);
    qs("#eCountry").value = off?.country || "";
    qs("#eRegion").value = off?.region || "";
    qs("#eTitle").value = off?.title || on?.name || "";
    qs("#eSummary").value = off?.summary || "";
    qs("#eDesc").value = off?.description || "";
    updateDescCount();
    setEditMsg("");
    openModal("#editModalBackdrop", true);
  }

  async function saveOffchain() {
    const btn = qs("#btnEditSave");
    const btnText = qs("#btnEditSaveText");
    const btnLoading = qs("#btnEditSaveLoading");
    setEditMsg("");
    btn.disabled = true;
    if (btnText) btnText.classList.add("hide");
    if (btnLoading) btnLoading.classList.remove("hide");

    try {
      await connectIfNeeded();
      if (!canEdit()) throw new Error("내가 등록한 상품(레벨4+)만 수정 가능합니다.");

      const pid = state.productId;
      const on = state.onchain;

      const thumb = sanitizeInput(qs("#eThumb")?.value);
      const imageUrls = getImageUrlsFromWrap("#eImagesWrap");
      const country = sanitizeInput(qs("#eCountry")?.value);
      const region = sanitizeInput(qs("#eRegion")?.value);
      const title = sanitizeInput(qs("#eTitle")?.value);
      const summary = sanitizeInput(qs("#eSummary")?.value);
      const desc = sanitizeInput(qs("#eDesc")?.value);

      // 필드별 검증 + 포커스 이동
      const checks = [
        { val: title, id: "#eTitle", msg: "제목을 입력하세요." },
        { val: country, id: "#eCountry", msg: "국가를 입력하세요." },
        { val: region, id: "#eRegion", msg: "지역을 입력하세요." },
        { val: summary, id: "#eSummary", msg: "요약을 입력하세요." },
        { val: desc, id: "#eDesc", msg: "상세설명을 입력하세요." },
      ];
      for (const c of checks) {
        if (!c.val) {
          qs(c.id)?.focus();
          throw new Error(c.msg);
        }
      }

      setEditMsg("Firestore에 저장 중...");

      await DB().col("bootcamps").doc(String(pid)).set(
        {
          productId: Number(pid),
          registrar: on.registrar,
          onchainName: on.name,
          onchainPriceWei: on.price.toString(),
          onchainCommissionPercent: Number(on.commissionPercent),

          title,
          country,
          region,
          thumbnailUrl: thumb || (imageUrls[0] || ""),
          imageUrls,
          summary,
          description: desc,

          active: true,
          status: "APPROVED",
          hidden: false,
          updatedAt: nowTs(),
        },
        { merge: true }
      );

      setEditMsg("저장 완료!", "success");
      setTimeout(() => {
        openModal("#editModalBackdrop", false);
        loadDetail();
      }, 600);
    } catch (e) {
      setEditMsg(e?.message || String(e), "error");
    } finally {
      btn.disabled = false;
      if (btnText) btnText.classList.remove("hide");
      if (btnLoading) btnLoading.classList.add("hide");
    }
  }

  function bindUI() {
    qs("#btnConnect")?.addEventListener("click", async () => {
      await connectIfNeeded();
      const btnEdit = qs("#btnEdit");
      if (btnEdit) btnEdit.classList.toggle("hide", !canEdit());
    });

    qs("#btnPay")?.addEventListener("click", handlePay);
    qs("#btnReview")?.addEventListener("click", handleReview);

    qs("#btnEdit")?.addEventListener("click", openEditModal);
    qs("#btnCloseEdit")?.addEventListener("click", () => openModal("#editModalBackdrop", false));
    qs("#btnCloseEdit2")?.addEventListener("click", () => openModal("#editModalBackdrop", false));
    qs("#btnEditSave")?.addEventListener("click", saveOffchain);

    qs("#editModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target === qs("#editModalBackdrop")) openModal("#editModalBackdrop", false);
    });

    // ESC 키로 모달 닫기
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !qs("#editModalBackdrop")?.classList.contains("hide")) {
        openModal("#editModalBackdrop", false);
      }
    });

    // 대표 이미지 미리보기
    qs("#eThumb")?.addEventListener("input", updateThumbPreview);
    qs("#eThumb")?.addEventListener("change", updateThumbPreview);

    // 설명 글자 수
    qs("#eDesc")?.addEventListener("input", updateDescCount);

    bindImageAddButton("#btnAddEImage", "#eImagesWrap");
    setImageUrlsToWrap("#eImagesWrap", []);
  }

  async function boot() {
    bindUI();
    await loadDetail();
    await loadReviews();
  }

  boot();
})();