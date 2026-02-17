// /public/assets/js/wallet.js
(function () {
  const CFG = window.DAINA_CONFIG;

  function getEthereum() {
    return window.ethereum || window.rabby?.ethereum || null;
  }

  async function ensureChain(provider) {
    const want = CFG.CHAIN_ID;
    const cur = await provider.send("eth_chainId", []);
    const curNum = parseInt(cur, 16);
    if (curNum === want) return;

    // wallet_switchEthereumChain requires hex chainId
    const hex = "0x" + want.toString(16);

    try {
      await provider.send("wallet_switchEthereumChain", [{ chainId: hex }]);
    } catch (e) {
      // add chain not implemented here (환경에 따라 다름)
      throw new Error("체인 변경 필요: 지갑에서 네트워크를 " + CFG.CHAIN_NAME + " (chainId " + want + ")로 변경하세요.");
    }
  }

  const state = {
    provider: null,
    signer: null,
    address: null,
    chainId: null,
  };

  function short(addr) {
    if (!addr) return "";
    return addr.slice(0, 6) + "…" + addr.slice(-4);
  }

  async function connect() {
    const eth = getEthereum();
    if (!eth) throw new Error("지갑이 없습니다. Rabby 또는 MetaMask를 설치하세요.");

    const provider = new ethers.providers.Web3Provider(eth, "any");
    await provider.send("eth_requestAccounts", []);
    await ensureChain(provider);

    const signer = provider.getSigner();
    const address = await signer.getAddress();
    const network = await provider.getNetwork();

    state.provider = provider;
    state.signer = signer;
    state.address = address;
    state.chainId = network.chainId;

    window.dispatchEvent(new Event("daina:walletChanged"));
    return state;
  }

  async function disconnect() {
    state.provider = null;
    state.signer = null;
    state.address = null;
    state.chainId = null;
    window.dispatchEvent(new Event("daina:walletChanged"));
  }

  // account/chain change listeners
  const eth = getEthereum();
  if (eth && eth.on) {
    eth.on("accountsChanged", () => connect().catch(console.warn));
    eth.on("chainChanged", () => connect().catch(console.warn));
  }

  window.Wallet = { state, connect, disconnect, short };
})();