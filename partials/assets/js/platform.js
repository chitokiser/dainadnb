// /assets/js/platform.js
(function () {
  const CFG = window.DAINA_CONFIG;

  // 최소 ABI (필요한 것만)
  const ABI_PLATFORM = [
    "function owner() view returns (address)",
    "function dainaBank() view returns (address)",

    "function members(address) view returns (uint8 level, address mentor, uint256 exp, uint256 point, uint256 pointFromMentees, uint256 totalWithdrawn, uint256 receivedHexTotal, bool exists)",

    "function products(uint256) view returns (string name, uint256 price, uint16 commissionPercent, address registrar, bool active)",
    "function productCount() view returns (uint256)",

    "function register(address mentor)",
    "function createProduct(string name, uint256 price, uint16 commissionPercent)",
    "function buy(uint256 productId)",

    "function requiredExpForLevelUp(address user) view returns (uint256)",
    "function levelUp()",
    "function withdraw(uint256 amount)",

    "event ProductCreated(uint256 indexed productId, address indexed registrar, uint256 price, uint16 commissionPercent)"
  ];

  const ABI_ERC20 = [
    "function balanceOf(address) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
    "function decimals() view returns (uint8)",
  ];

  function getReadProvider() {
    // 읽기 동작은 지갑 연결 없이도 가능해야 함 (상세보기/목록 표시)
    const s = window.Wallet?.state;
    if (s?.provider) return s.provider;

    // 지갑 미연결 시 공용 RPC로 fallback
    const rpc = CFG.RPC_URL || "https://opbnb-mainnet-rpc.bnbchain.org";

    // ethers v5/v6 호환
    // v5: ethers.providers.JsonRpcProvider
    // v6: ethers.JsonRpcProvider
    try {
      if (ethers?.providers?.JsonRpcProvider) {
        return new ethers.providers.JsonRpcProvider(rpc, CFG.CHAIN_ID);
      }
      if (ethers?.JsonRpcProvider) {
        return new ethers.JsonRpcProvider(rpc, CFG.CHAIN_ID);
      }
    } catch (e) {}

    // 마지막 fallback (체인 파라미터 없이)
    if (ethers?.providers?.JsonRpcProvider) return new ethers.providers.JsonRpcProvider(rpc);
    if (ethers?.JsonRpcProvider) return new ethers.JsonRpcProvider(rpc);

    throw new Error("ethers provider를 생성할 수 없습니다.");
  }

  function requireWallet() {
    const s = window.Wallet?.state;
    if (!s?.provider) throw new Error("지갑 연결이 필요합니다.");
    return s;
  }

  function platformRead() {
    const provider = getReadProvider();
    return new ethers.Contract(CFG.PLATFORM_ADDRESS, ABI_PLATFORM, provider);
  }

  function platformWrite() {
    const s = requireWallet();
    if (!s.signer) throw new Error("지갑 서명이 필요합니다.");
    return new ethers.Contract(CFG.PLATFORM_ADDRESS, ABI_PLATFORM, s.signer);
  }

  function hexRead() {
    const provider = getReadProvider();
    return new ethers.Contract(CFG.HEX_ADDRESS, ABI_ERC20, provider);
  }

  function hexWrite() {
    const s = requireWallet();
    if (!s.signer) throw new Error("지갑 서명이 필요합니다.");
    return new ethers.Contract(CFG.HEX_ADDRESS, ABI_ERC20, s.signer);
  }

  async function getMember(addr) {
    const c = platformRead();
    const m = await c.members(addr);
    return {
      level: Number(m.level),
      mentor: m.mentor,
      exp: m.exp.toString(),
      point: m.point.toString(),
      exists: Boolean(m.exists),
      totalWithdrawn: m.totalWithdrawn.toString(),
      receivedHexTotal: m.receivedHexTotal?.toString?.() ?? "0",
    };
  }

  async function requiredExpForLevelUp(addr) {
    const c = platformRead();
    const v = await c.requiredExpForLevelUp(addr);
    return v.toString();
  }

  async function isAdmin(addr) {
    const c = platformRead();
    const owner = (await c.owner()).toLowerCase();
    const allowList = (CFG.ADMIN_ADDRESSES || []).map(x => x.toLowerCase());
    return addr.toLowerCase() === owner || allowList.includes(addr.toLowerCase());
  }

  async function register(mentorAddr) {
    const c = platformWrite();
    const tx = await c.register(mentorAddr);
    return tx;
  }

  async function createProduct(name, priceWei, commissionPercent) {
    const c = platformWrite();
    const tx = await c.createProduct(name, priceWei, commissionPercent);
    return tx;
  }

  async function buy(productId) {
    const c = platformWrite();
    const tx = await c.buy(productId);
    return tx;
  }

  async function levelUp() {
    const c = platformWrite();
    const tx = await c.levelUp();
    return tx;
  }

  async function withdraw(amountWeiOrZero) {
    const c = platformWrite();
    const tx = await c.withdraw(amountWeiOrZero);
    return tx;
  }

  async function getProduct(productId) {
    const c = platformRead();
    const p = await c.products(productId);
    return {
      productId: Number(productId),
      name: p.name,
      price: p.price.toString(),
      commissionPercent: Number(p.commissionPercent),
      registrar: p.registrar,
      active: Boolean(p.active),
    };
  }

  async function getProductCount() {
    const c = platformRead();
    const n = await c.productCount();
    return Number(n.toString());
  }

  async function allowance(ownerAddr, spenderAddr) {
    const token = hexRead();
    const v = await token.allowance(ownerAddr, spenderAddr);
    return v;
  }

  async function approve(spenderAddr, amountWei) {
    const token = hexWrite();
    const tx = await token.approve(spenderAddr, amountWei);
    return tx;
  }

  window.Platform = {
    ABI_PLATFORM,
    ABI_ERC20,
    getMember,
    requiredExpForLevelUp,
    isAdmin,
    register,
    createProduct,
    buy,
    levelUp,
    withdraw,
    getProduct,
    getProductCount,
    allowance,
    approve,
  };
})();