// /assets/js/bootcampPage.js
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

  function show(el, on) {
    if (!el) return;
    el.classList.toggle("hide", !on);
  }

  function sanitizeInput(str) {
    return (str || "").trim();
  }

  function parseImageUrls(raw) {
    const arr = String(raw || "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return arr.slice(0, 10);
  }

    // 이미지 URL 입력(최대 10개) - 개별 입력칸 기반
  function refreshImageIdx(wrapEl) {
    if (!wrapEl) return;
    const items = Array.from(wrapEl.querySelectorAll(".imgurl-item"));
    items.forEach((it, i) => {
      const idxEl = it.querySelector("[data-imgidx]");
      if (idxEl) idxEl.textContent = String(i + 1);
    });
  }

  // 이미지 URL 입력(최대 10개) - 개별 입력칸 기반 (가독성 개선: 번호 표시)
  function ensureImageRow(wrapEl, value = "") {
    const row = document.createElement("div");
    row.className = "imgurl-item";
    row.innerHTML = `
      <span class="badge" data-imgidx="1">1</span>
      <input class="input" data-imgurl="1" placeholder="https://... (이미지 URL)" value="${String(value || "").replace(/"/g, "&quot;")}" />
      <button class="btn btn-sm btn-ghost" type="button" data-imgdel="1">삭제</button>
    `;
    row.querySelector('[data-imgdel="1"]').addEventListener("click", () => {
      row.remove();
      refreshImageIdx(wrapEl);
    });
    wrapEl.appendChild(row);
    refreshImageIdx(wrapEl);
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

function parseHexToWei(hexStr) {
    const n = sanitizeInput(hexStr);
    if (!n) throw new Error("가격(HEX)을 입력하세요.");
    if (n.includes(".")) throw new Error("가격은 정수로 입력하세요.");
    return window.ethers.utils.parseUnits(n, 18);
  }

  function parsePercent(pctStr) {
    const v = Number(sanitizeInput(pctStr));
    if (!Number.isFinite(v)) throw new Error("수당%를 숫자로 입력하세요.");
    if (v < 0 || v > 100) throw new Error("수당%는 0~100 범위입니다.");
    return v;
  }

  function toHexDisplay(weiStr) {
    try {
      return window.ethers.utils.formatUnits(weiStr, 18);
    } catch {
      return String(weiStr);
    }
  }

  const DB = () => window.DB;

  let currentAccount = null;
  let currentMember = null;
  let editState = { productId: null, onchain: null };

  async function connectIfNeeded() {
    await window.Wallet.connect();
    currentAccount = window.Wallet.state.address;
    currentMember = await window.Platform.getMember(currentAccount);
    return { currentAccount, currentMember };
  }

  function isLevel4() {
    return currentMember?.exists && Number(currentMember.level) >= 4;
  }

  async function initFiltersOptions() {
    const selCountry = qs("#selCountry");
    const selRegion = qs("#selRegion");
    if (!selCountry || !selRegion) return;

    const snap = await DB().col("bootcamps")
      .orderBy("createdAt","desc")
      .limit(200)
      .get();
const countries = new Set();
    const regions = new Set();
    snap.forEach((doc) => {
      const d = doc.data();
      if (d.country) countries.add(d.country);
      if (d.region) regions.add(d.region);
    });

    selCountry.innerHTML =
      `<option value="">국가 전체</option>` +
      Array.from(countries)
        .sort()
        .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
        .join("");

    selRegion.innerHTML =
      `<option value="">지역 전체</option>` +
      Array.from(regions)
        .sort()
        .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`)
        .join("");
  }

  function renderBootcampCard(item) {
    const thumbUrl = item.thumbnailUrl || (Array.isArray(item.imageUrls) && item.imageUrls[0]) || item.imageUrl || (Array.isArray(item.images) && item.images[0]) || "";
    const thumb = thumbUrl
      ? `style="background-image:url('${escapeHtml(thumbUrl)}')"`
      : "";
    const rating = Number(item.ratingAvg || 0).toFixed(1);
    const pid = String(item.productId || item.id);

    return `
      <div class="card bootcamp-card">
        <div class="thumb" ${thumb}></div>
        <div class="pad">
          <div class="row between">
            <div>
              <div class="h3">${escapeHtml(item.title || item.onchainName || "디지털노머드")}</div>
              <div class="muted small">${escapeHtml(item.country || "-")} / ${escapeHtml(item.region || "-")}</div>
            </div>
            <div class="badge">ID ${escapeHtml(pid)}</div>
          </div>
          <div class="muted">${escapeHtml(item.summary || "")}</div>
          <div class="row between top">
            <div class="muted small">별점 ${rating}</div>
            <div class="row gap">
              <button class="btn btn-sm" data-open-detail="1" data-product-id="${escapeHtml(pid)}">상세</button>
              ${currentAccount && item.registrar && String(item.registrar).toLowerCase() === String(currentAccount).toLowerCase() ? `<button class="btn btn-sm btn-ghost" data-open-edit="1" data-product-id="${escapeHtml(pid)}">수정</button>` : ``}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function loadBootcamps() {
    const list = qs("#bootcampList");
    if (!list) return;
    list.innerHTML = "";

    const country = qs("#selCountry")?.value || "";
    const region = qs("#selRegion")?.value || "";
    const keyword = (qs("#q")?.value || "").trim().toLowerCase();

    const snap = await DB().col("bootcamps")
      .orderBy("createdAt","desc")
      .limit(200)
      .get();
const items = [];
    snap.forEach((doc) => items.push({ id: doc.id, ...doc.data() }));

    // Sort client-side by createdAt desc to avoid requiring a composite index
    items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const filtered = items.filter((x) => {
      if (x.hidden === true) return false;
      if (x.active === false) return false;
      if (country && x.country !== country) return false;
      if (region && x.region !== region) return false;
      if (keyword) {
        const hay = `${x.title || ""} ${x.summary || ""} ${x.country || ""} ${x.region || ""}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      list.innerHTML = `<div class="muted">등록된 디지털노머드가 없습니다.</div>`;
      return;
    }

    list.innerHTML = filtered.map(renderBootcampCard).join("");
    qsa("[data-open-detail]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.getAttribute("data-product-id");
        location.href = `./bootcamp-detail.html?id=${encodeURIComponent(pid)}`;
      });
    });

    qsa("[data-open-edit]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = btn.getAttribute("data-product-id");
        await openEditModal(pid);
      });
    });
  }



  function renderMyOnchainRow(row) {
    // row: {productId, name, price, commissionPercent, registrar, off}
    const off = row.off || null;
    const title = off?.title || row.name || `상품 ${row.productId}`;
    const country = off?.country || '-';
    const region = off?.region || '-';
    const hasOff = !!off;

    return `
      <div class="cardItem">
        <div class="row between">
          <div>
            <div>${escapeHtml(title)}</div>
            <div class="muted small">ID ${escapeHtml(String(row.productId))} · ${escapeHtml(country)} / ${escapeHtml(region)} · ${toHexDisplay(row.price)} HEX · 수당 ${escapeHtml(String(row.commissionPercent))}%</div>
            <div class="muted small mono">registrar: ${escapeHtml(String(row.registrar || '-'))}</div>
          </div>
          <div class="row gap">
            <span class="tag">${hasOff ? '오프체인 있음' : '오프체인 없음'}</span>
            <button class="btn btn-sm" data-edit-off="1" data-product-id="${escapeHtml(String(row.productId))}">수정</button>
          </div>
        </div>
      </div>
    `;
  }

  async function loadMyOnchainProducts() {
    const box = qs('#myOnchainList');
    const hint = qs('#mineHint');
    if (!box) return;
    box.innerHTML = '';

    try {
      await connectIfNeeded();
      if (!currentMember?.exists) {
        box.innerHTML = `<div class="muted">멤버가 아닙니다. me.html에서 회원가입 후 이용하세요.</div>`;
        return;
      }

      // 온체인 상품 전체를 읽고, 내 주소가 registrar인 것만 필터
      const total = Number(await window.Platform.getProductCount());
      const mine = [];

      for (let i = 1; i <= total; i++) {
        const p = await window.Platform.getProduct(i);
        if (!p || !p.registrar) continue;
        if (String(p.registrar).toLowerCase() !== String(currentAccount).toLowerCase()) continue;

        // 오프체인(bootcamps) 문서가 있으면 같이 붙임
        const doc = await DB().col('bootcamps').doc(String(i)).get();
        const off = doc.exists ? doc.data() : null;

        mine.push({
          productId: i,
          name: p.name,
          price: p.price,
          commissionPercent: p.commissionPercent,
          registrar: p.registrar,
          off,
        });
      }

      if (!mine.length) {
        box.innerHTML = `<div class="muted">내가 등록한 온체인 상품이 없습니다.</div>`;
        return;
      }

      box.innerHTML = mine.map(renderMyOnchainRow).join('');
      qsa('[data-edit-off]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pid = btn.getAttribute('data-product-id');
          await openEditModal(pid);
        });
      });
    } catch (e) {
      box.innerHTML = `<div class="muted">불러오기 실패: ${escapeHtml(e?.message || String(e))}</div>`;
    }
  }

  async function initCreateGate() {
    const msg = qs("#createGateMsg");
    const wrap = qs("#createFormWrap");
    const btn = qs("#btnCreateSubmit");
    if (!msg || !wrap || !btn) return;

    msg.textContent = "지갑 연결/레벨 확인 중...";
    show(wrap, false);
    btn.disabled = true;

    try {
      await connectIfNeeded();
      if (!currentMember?.exists) {
        msg.textContent = "멤버가 아닙니다. me.html에서 멘토 주소로 회원가입 후 이용하세요.";
        return;
      }
      if (!isLevel4()) {
        msg.textContent = `레벨4 이상만 상품 등록 가능합니다. 현재 레벨: ${currentMember.level}`;
        return;
      }
      msg.textContent = `등록 가능. 현재 레벨: ${currentMember.level}`;
      show(wrap, true);
      btn.disabled = false;
    } catch (e) {
      msg.textContent = `지갑 연결 필요: ${e.message || e}`;
    }
  }

  async function handleCreate() {
    const msgEl = qs("#createMsg");
    const btn = qs("#btnCreateSubmit");
    if (!msgEl || !btn) return;

    msgEl.textContent = "";
    btn.disabled = true;

    try {
      await connectIfNeeded();
      if (!currentMember?.exists) throw new Error("멤버가 아닙니다.");

      const name = sanitizeInput(qs("#pName")?.value);
      const titleOff = sanitizeInput(qs("#pTitle")?.value);
      const priceWei = parseHexToWei(qs("#pPrice")?.value);
      const commission = parsePercent(qs("#pComm")?.value);

      const country = sanitizeInput(qs("#pCountry")?.value);
      const region = sanitizeInput(qs("#pRegion")?.value);
      const thumb = sanitizeInput(qs("#pThumb")?.value);
      const imageUrls = getImageUrlsFromWrap("#pImagesWrap");
      if (!thumb && imageUrls.length) {
        // 썸네일이 비어있으면 첫 이미지로 대체
      }

      const summary = sanitizeInput(qs("#pSummary")?.value);
      const desc = sanitizeInput(qs("#pDesc")?.value);

      if (!name) throw new Error("상품명(온체인)을 입력하세요.");
      if (!titleOff) throw new Error("상품명(웹 표시)을 입력하세요.");
      if (!country) throw new Error("국가를 입력하세요.");
      if (!region) throw new Error("지역을 입력하세요.");
      if (!summary) throw new Error("요약을 입력하세요.");
      if (!desc) throw new Error("상세설명을 입력하세요.");

      msgEl.textContent = "온체인 등록 서명 대기...";
      const tx = await window.Platform.createProduct(name, priceWei, commission);
      msgEl.textContent = "온체인 트랜잭션 처리 중...";
      const rc = await tx.wait();

      const iface = new window.ethers.utils.Interface(window.Platform.ABI_PLATFORM);
      let productId = null;
      for (const log of rc.logs) {
        try {
          const parsed = iface.parseLog(log);
          if (parsed && parsed.name === "ProductCreated") {
            productId = parsed.args.productId.toString();
            break;
          }
        } catch {}
      }
      if (!productId) {
        const n = await window.Platform.getProductCount();
        productId = String(n);
      }

      msgEl.textContent = `온체인 등록 완료 (ID: ${productId}). 파이어베이스 저장 중...`;

      await DB().col("bootcamps").doc(String(productId)).set(
        {
          productId: Number(productId),
          registrar: currentAccount,
          onchainName: name,
          onchainPriceWei: priceWei.toString(),
          onchainCommissionPercent: Number(commission),

          title: titleOff,
          country,
          region,
          thumbnailUrl: thumb || (imageUrls[0] || ""),
          imageUrls,

          summary,
          description: desc,

          active: true,
          status: "APPROVED",
          hidden: false,
          ratingAvg: 0,
          ratingCount: 0,

          createdAt: nowTs(),
          updatedAt: nowTs(),
        },
        { merge: true }
      );

      msgEl.textContent = "저장 완료. 목록에 바로 노출됩니다(관리자는 숨김 처리 가능).";
      await loadBootcamps();
    } catch (e) {
      msgEl.textContent = `실패: ${e.message || e}`;
    } finally {
      btn.disabled = false;
    }
  }

  async function openEditModal(productId) {
    await connectIfNeeded();

    const p = await window.Platform.getProduct(productId);
    const doc = await DB().col("bootcamps").doc(String(productId)).get();
    const off = doc.exists ? doc.data() : null;

    editState = { productId, onchain: p };

    qs("#editOnchainInfo").textContent =
      `ID ${productId} / ${p.name} / ${toHexDisplay(p.price)} HEX / 수당 ${p.commissionPercent}%`;

    qs("#eThumb").value = off?.thumbnailUrl || "";
    setImageUrlsToWrap("#eImagesWrap", off?.imageUrls || []);
    qs("#eCountry").value = off?.country || "";
    qs("#eRegion").value = off?.region || "";
    qs("#eTitle").value = off?.title || p.name || "";
    qs("#eSummary").value = off?.summary || "";
    qs("#eDesc").value = off?.description || "";

    qs("#editMsg").textContent = "";
    openModal("#editModalBackdrop", true);
  }

  async function saveOffchain() {
    const msgEl = qs("#editMsg");
    const btn = qs("#btnEditSave");
    if (!msgEl || !btn) return;

    msgEl.textContent = "";
    btn.disabled = true;

    try {
      await connectIfNeeded();
      if (!currentMember?.exists) throw new Error("멤버가 아닙니다.");

      const pid = editState.productId;
      const p = editState.onchain;
      if (!pid || !p) throw new Error("상품 상태가 없습니다. 다시 시도하세요.");

      if (p.registrar.toLowerCase() !== currentAccount.toLowerCase()) {
        throw new Error("내가 등록한 상품만 수정 가능합니다.");
      }

      const thumb = sanitizeInput(qs("#eThumb")?.value);
      const imageUrls = getImageUrlsFromWrap("#eImagesWrap");

      const country = sanitizeInput(qs("#eCountry")?.value);
      const region = sanitizeInput(qs("#eRegion")?.value);
      const title = sanitizeInput(qs("#eTitle")?.value);
      const summary = sanitizeInput(qs("#eSummary")?.value);
      const desc = sanitizeInput(qs("#eDesc")?.value);

      if (!country) throw new Error("국가를 입력하세요.");
      if (!region) throw new Error("지역을 입력하세요.");
      if (!title) throw new Error("제목을 입력하세요.");
      if (!summary) throw new Error("요약을 입력하세요.");
      if (!desc) throw new Error("상세설명을 입력하세요.");

      await DB().col("bootcamps").doc(String(pid)).set(
        {
          productId: Number(pid),
          registrar: p.registrar,
          onchainName: p.name,
          onchainPriceWei: p.price.toString(),
          onchainCommissionPercent: Number(p.commissionPercent),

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

      msgEl.textContent = "저장 완료. 목록에 바로 노출됩니다(관리자는 숨김 처리 가능).";
      openModal("#editModalBackdrop", false);
      await loadBootcamps();
    } catch (e) {
      msgEl.textContent = `실패: ${e.message || e}`;
    } finally {
      btn.disabled = false;
    }
  }

  function bindUI() {
    qs("#btnConnectTop")?.addEventListener("click", async () => {
      await connectIfNeeded();
      await loadBootcamps();
    });

    qs("#btnFilter")?.addEventListener("click", async () => {
      await loadBootcamps();
    });

    qs("#btnLoadMine")?.addEventListener("click", async () => {
      await loadMyOnchainProducts();
    });

    qs("#btnOpenCreate")?.addEventListener("click", async () => {
      openModal("#createModalBackdrop", true);
      await initCreateGate();
    });

    qs("#btnCloseCreate")?.addEventListener("click", () => {
      openModal("#createModalBackdrop", false);
    });

    qs("#btnCreateSubmit")?.addEventListener("click", async () => {
      await handleCreate();
    });

    qs("#btnCloseEdit")?.addEventListener("click", () => {
      openModal("#editModalBackdrop", false);
    });

    qs("#btnEditSave")?.addEventListener("click", async () => {
      await saveOffchain();
    });

    // 이미지 URL 추가 버튼
    bindImageAddButton("#btnAddPImage", "#pImagesWrap");
    bindImageAddButton("#btnAddEImage", "#eImagesWrap");

  }

  async function boot() {
    bindUI();
    // 기본 1개 입력칸
    setImageUrlsToWrap("#pImagesWrap", []);
    setImageUrlsToWrap("#eImagesWrap", []);
    await initFiltersOptions();
    await loadBootcamps();
  }

  boot();
})();