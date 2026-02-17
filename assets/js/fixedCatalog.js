// /assets/js/fixedCatalog.js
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

  function DBX() {
    // firebase.js: window.DB는 함수이면서 .col/.collection 프로퍼티도 가진 객체
    // window.DB.col() → db.collection() 래퍼 (올바른 방식)
    // window.DB()    → raw db 인스턴스 (.col 없음, .collection만 있음)
    if (window.DB && typeof window.DB.col === "function") {
      return window.DB;  // .col() 프로퍼티가 있는 객체 그대로 사용
    }
    if (window.DB && typeof window.DB.collection === "function") {
      return { col: (name) => window.DB.collection(name) };
    }
    if (typeof window.DB === "function") {
      const db = window.DB();
      return { col: (name) => db.collection(name) };
    }
    throw new Error("Firestore(DB)가 준비되지 않았습니다.");
  }

  async function getMetaByProductId(productId, category) {
    // 1) 문서ID = productId 로 직접 조회 (가장 빠르고 확실)
    try {
      const directDoc = await DBX().col("bootcamps").doc(String(productId)).get();
      if (directDoc.exists) {
        return { _docId: directDoc.id, ...directDoc.data() };
      }
    } catch (e) {}

    // 2) category 포함 쿼리
    try {
      const q = DBX().col("bootcamps")
        .where("productId", "==", Number(productId))
        .where("category", "==", String(category))
        .limit(1);
      const snap = await q.get();
      if (!snap.empty) {
        const doc = snap.docs[0];
        return { _docId: doc.id, ...doc.data() };
      }
    } catch (e) {}

    // 3) category 없이 productId만으로 fallback
    try {
      const q2 = DBX().col("bootcamps")
        .where("productId", "==", Number(productId))
        .limit(1);
      const snap2 = await q2.get();
      if (!snap2.empty) {
        const doc2 = snap2.docs[0];
        return { _docId: doc2.id, ...doc2.data() };
      }
    } catch (e2) {}

    return null;
  }

  async function upsertMeta(productId, category, data) {
    const now = Date.now();
    const col = DBX().col("bootcamps");
    const fixedId = String(productId);

    // 앞으로는 문서ID를 productId로 고정 (상세페이지에서 바로 조회 가능)
    // 기존에 랜덤 docId로 저장된 데이터가 있으면 둘 다 업데이트해서 호환 유지
    const existing = await getMetaByProductId(productId, category);

    const payload = {
      ...data,
      productId: Number(productId),
      category,
      hidden: data?.hidden ?? false,
      active: data?.active ?? true,
      updatedAt: now,
    };

    // 고정 docId 저장(생성/업데이트)
    await col.doc(fixedId).set(
      { ...payload, createdAt: existing?.createdAt ?? now },
      { merge: true }
    );

    // 과거 랜덤 docId가 있으면 같이 업데이트(구버전 목록/쿼리 호환)
    if (existing && existing._docId && existing._docId !== fixedId) {
      await col.doc(existing._docId).set(payload, { merge: true });
      return existing._docId;
    }
    return fixedId;
  }

  function pickThumb(meta) {
    if (!meta) return "";
    const urls = Array.isArray(meta.imageUrls) ? meta.imageUrls : [];
    return meta.thumbnailUrl || urls[0] || meta.imageUrl || "";
  }


  function formatPriceHex(price) {
    try {
      const ethers = window.ethers;
      if (!ethers) return String(price || "");
      // BigNumber, string, number 모두 처리
      const bn = ethers.BigNumber.isBigNumber(price) ? price : ethers.BigNumber.from(String(price || "0"));
      return ethers.utils.formatUnits(bn, 18);
    } catch (e) {
      return String(price || "");
    }
  }

  function ensureCardCss() {
    // 목록 카드 섬네일 보장
    const id = "fixedCatalogStyle";
    if (document.getElementById(id)) return;
    const st = document.createElement("style");
    st.id = id;
    st.textContent = `
      .fx-grid{display:grid;gap:12px}
      .fx-card{padding:14px}
      .fx-thumb{width:120px;aspect-ratio:4/3;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);flex:0 0 auto;}
      .fx-thumb img{width:100%;height:100%;object-fit:cover;display:block;}
      .fx-pill{font-size:12px;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);opacity:.95}
      .fx-muted{opacity:.75}
      .fx-row{display:flex;gap:12px;align-items:flex-start}
      .fx-title{font-weight:700;letter-spacing:-0.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      .fx-desc{opacity:.85;font-size:13px;margin-top:6px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
    `;
    document.head.appendChild(st);
  }

  async function loadProductsByIds(ids, category) {
    if (!window.Platform || typeof window.Platform.getProduct !== "function") {
      throw new Error("platform.js가 준비되지 않았습니다.");
    }

    const items = [];
    for (const id of ids) {
      try {
        const p = await window.Platform.getProduct(Number(id));
        if (!p || !p.registrar) continue;
        if (p.active === false) continue;

        const meta = await getMetaByProductId(id, category);
        items.push({ id: Number(id), onchain: p, meta });
      } catch (e) {}
    }
    return items;
  }

  function renderList(items, container) {
    ensureCardCss();
    container.innerHTML = "";

    if (!items.length) {
      container.innerHTML = `<div class="card" style="padding:14px; opacity:.8;">표시할 상품이 없습니다.</div>`;
      return;
    }

    for (const it of items) {
      const meta = it.meta || {};
      const title = (meta.title || meta.offchainTitle || it.onchain.name || `상품 #${it.id}`);
      const desc = (meta.desc || "");
      const thumb = pickThumb(meta);

      const card = document.createElement("div");
      card.className = "card fx-card";
      card.innerHTML = `
        <div class="fx-row">
          <div class="fx-thumb">
            <img class="fx-img" alt="" loading="lazy" referrerpolicy="no-referrer" src="${escapeHtml(thumb)}" onerror="this.style.display='none';" />
          </div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;">
              <div class="fx-title">${escapeHtml(title)}</div>
              <div class="fx-muted" style="font-size:12px;">ID ${it.id}</div>
            </div>
            <div class="fx-desc">${escapeHtml(desc)}</div>
            <div style="display:flex;gap:10px;margin-top:10px;align-items:center;flex-wrap:wrap;">
              <div class="fx-pill">가격: ${escapeHtml(formatPriceHex(it.onchain.price))} HEX</div>
              <div class="fx-pill">수당: ${escapeHtml(String(it.onchain.commissionPercent ?? ""))}%</div>
              <a class="btn btn-ghost" href="./bootcamp-detail.html?id=${it.id}">상세</a>
            </div>
          </div>
        </div>
      `;

      // 썸네일 src를 DOM에서 안전하게 재설정 (특수문자/따옴표 깨짐 방지)
      try {
        const img = card.querySelector("img.fx-img");
        if (img) {
          const defaultThumb = (window.DAINA_CONFIG && window.DAINA_CONFIG.DEFAULT_THUMB) ? window.DAINA_CONFIG.DEFAULT_THUMB : "./assets/images/daina.png";
          // thumb 변수에 실제 URL이 있으면 그대로 사용, 없으면 기본 이미지
          if (thumb) {
            img.src = thumb;
          } else {
            img.src = defaultThumb;
          }
        }
      } catch (e) {}

      container.appendChild(card);
    }
  }

  // --------------------
  // 공통 등록 폼 (온체인명 + 웹표시명 + 10개 URL)
  // --------------------
  function bindCreateModal(categoryLabel) {
    const btnOpen = qs("#btnOpenCreate");
    const modal = qs("#createModal");
    const btnClose = qs("#btnCloseCreate");
    const form = qs("#createForm");
    const msg = qs("#createMsg");
    const urlsBox = qs("#imageUrlsBox");
    const btnAddUrl = qs("#btnAddUrl");

    if (!btnOpen || !modal || !btnClose || !form) return;

    const open = () => { modal.style.display = "block"; if (msg) msg.textContent = ""; };
    const close = () => { modal.style.display = "none"; };

    btnOpen.addEventListener("click", open);
    btnClose.addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

    function renumber() {
      qsa("#imageUrlsBox .url-row").forEach((row, idx) => {
        const badge = row.querySelector(".url-badge");
        if (badge) badge.textContent = String(idx + 1);
      });
    }

    function addUrlRow(value) {
      const count = qsa("#imageUrlsBox input").length;
      if (count >= 10) return;

      const row = document.createElement("div");
      row.className = "url-row";
      row.style.display = "flex";
      row.style.gap = "8px";
      row.style.alignItems = "center";
      row.style.marginTop = "8px";

      row.innerHTML = `
        <div class="url-badge" style="width:26px;height:26px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.10);font-size:12px;opacity:.9;">
          ${count + 1}
        </div>
        <input class="input" type="url" placeholder="https://..." value="${escapeHtml(value || "")}" style="flex:1;min-width:0;" />
        <button class="btn btn-ghost" type="button" style="padding:8px 10px;">삭제</button>
      `;

      row.querySelector("button").addEventListener("click", () => {
        row.remove();
        renumber();
      });

      urlsBox.appendChild(row);
    }

    // 기본 1개
    if (urlsBox && qsa("#imageUrlsBox input").length === 0) addUrlRow("");

    if (btnAddUrl) btnAddUrl.addEventListener("click", () => addUrlRow(""));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (msg) msg.textContent = "";

      try {
        if (!window.Platform || typeof window.Platform.createProduct !== "function") {
          throw new Error("createProduct가 준비되지 않았습니다.");
        }

        const onchainName = (qs("#fOnchainName")?.value || "").trim();
        const title = (qs("#fTitle")?.value || "").trim();
        const price = (qs("#fPrice")?.value || "").trim();
        const commission = (qs("#fCommission")?.value || "").trim();
        const country = (qs("#fCountry")?.value || "").trim();
        const city = (qs("#fCity")?.value || "").trim();
        const desc = (qs("#fDesc")?.value || "").trim();

        const imageUrls = qsa("#imageUrlsBox input")
          .map((x) => (x.value || "").trim())
          .filter(Boolean)
          .slice(0, 10);

        if (!onchainName) throw new Error("상품명(온체인)을 입력해 주세요.");
        if (!title) throw new Error("상품명(웹 표시)을 입력해 주세요.");
        if (!price || Number(price) <= 0) throw new Error("가격을 입력해 주세요.");
        if (commission === "" || Number(commission) < 0 || Number(commission) > 100) {
          throw new Error("수당비율은 0~100 입니다.");
        }

        if (msg) msg.textContent = "지갑 서명 후 등록 트랜잭션을 진행합니다...";

        // onchain 등록
        const ethers = window.ethers;
        const CFG = window.DAINA_CONFIG || {};
        const platformAddr = CFG.PLATFORM_ADDRESS || CFG.DIANA_PLATFORM || (CFG.CONTRACTS && (CFG.CONTRACTS.DIANA_PLATFORM || CFG.CONTRACTS.DianaPlatform));
        if (!platformAddr) throw new Error("config.js에 PLATFORM_ADDRESS(=DianaPlatform) 주소가 필요합니다.");
const priceWei = ethers.utils.parseUnits(String(price), 18);

        const tx = await window.Platform.createProduct(onchainName, priceWei, Number(commission));
        if (msg) msg.textContent = "등록 처리 중... (블록 확인)";
        const receipt = await tx.wait();

        const iface = new ethers.utils.Interface([
          "event ProductCreated(uint256 indexed productId, address indexed registrar, uint256 price, uint16 commissionPercent)"
        ]);

        let productId = null;
        for (const log of receipt.logs || []) {
          try {
            if (String(log.address).toLowerCase() !== String(platformAddr).toLowerCase()) continue;
            const parsed = iface.parseLog(log);
            if (parsed && parsed.name === "ProductCreated") {
              productId = parsed.args.productId.toString();
              break;
            }
          } catch (e) {}
        }
        if (!productId) throw new Error("ProductCreated 이벤트에서 productId를 찾지 못했습니다.");

// offchain 저장
        await upsertMeta(productId, categoryLabel, {
          title,
          offchainTitle: title,
          onchainName,
          country,
          city,
          desc,
          imageUrls
        });

        if (msg) msg.textContent = `등록 완료. 온체인 ID: ${productId}`;
        setTimeout(() => location.reload(), 500);
      } catch (err) {
        console.error(err);
        if (msg) msg.textContent = String(err?.message || err);
      }
    });
  }

  window.FixedCatalog = {
    loadProductsByIds,
    renderList,
    bindCreateModal,
  };
})();
