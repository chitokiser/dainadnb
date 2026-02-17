// /assets/js/pages/mallFixedPage.js
(function () {
  const IDS = Array.from({ length: 34 }, (_, i) => i + 7);

  async function boot() {
    const grid = document.getElementById("productsGrid");
    const btnReload = document.getElementById("btnReload");
    if (btnReload) btnReload.addEventListener("click", () => location.reload());

    try {
      const items = await window.FixedCatalog.loadProductsByIds(IDS, "MALL");
      window.FixedCatalog.renderList(items, grid);
    } catch (e) {
      console.error(e);
      grid.innerHTML = `<div class="card" style="padding:14px; opacity:.85;">로딩 실패: ${String(e.message || e)}</div>`;
    }

    window.FixedCatalog.bindCreateModal("MALL");
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
