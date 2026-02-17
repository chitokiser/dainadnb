// /contracts/DianaPlatform.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/*
요구사항 요약
1) 회원가입: 멘토(레벨4 이상) 주소 필수, 최초 멘토는 dainaBank
2) 회원 struct: level, mentor, exp, point, pointFromMentees, totalWithdrawn, receivedHexTotal
3) 상품등록: 레벨4 이상만 가능. 입력: 상품명, 가격, 수당비율, 등록자(=msg.sender로 저장)
4) 상품구매:
   - 구매자 HEX 차감(transferFrom)
   - 멘토 포인트 += price * (commissionPercent/100) / 2
   - 구매자 exp += price/100
   - 등록자에게 HEX 지급: price - (commissionPart + tax10%)
   - tax += price*10%
5) 인출:
   - 인출자가 가진 포인트 만큼 HEX 인출 (all 또는 amount)
   - 동시에 인출자 멘토에게 인출금액의 50% 포인트 가산
6) 레벨 수동 업 함수(관리자)
7) 각종 수정 함수
8) tax가 100 HEX 이상 누적되면 dainaBank로 이체
*/

interface IERC20 {
  function transfer(address to, uint256 amount) external returns (bool);
  function transferFrom(address from, address to, uint256 amount) external returns (bool);
  function balanceOf(address account) external view returns (uint256);
  function allowance(address owner, address spender) external view returns (uint256);
}

contract DianaPlatform {
  IERC20 public immutable HEX;
  address public immutable dainaBank;

  // 관리자
  address public owner;

  // tax 누적 및 임계값
  uint256 public taxAccumulated;
  uint256 public taxThreshold; // 기본 100 * 1e18 (관리자 조정 가능)

  // 회원
  struct Member {
    uint8 level;                 // 레벨
    address mentor;              // 멘토 주소
    uint256 exp;                 // 경험치
    uint256 point;               // 포인트(인출 가능)
    uint256 pointFromMentees;    // 멘티로부터 받은 포인트 누적
    uint256 totalWithdrawn;      // 누적인출금액(HEX 단위)
    uint256 receivedHexTotal;    // 상품등록자/기타로 이체받은 HEX 누적
    bool exists;
  }

  mapping(address => Member) public members;

  // 상품
  struct Product {
    string name;              // 상품명
    uint256 price;            // 가격(HEX)
    uint16 commissionPercent; // 수당비율(%), 0~100
    address registrar;        // 등록자
    bool active;
  }

  uint256 public productCount;
  mapping(uint256 => Product) public products;

  // 이벤트
  event OwnershipTransferred(address indexed prevOwner, address indexed newOwner);

  event MemberRegistered(address indexed user, address indexed mentor, uint8 level);
  event MemberUpdated(address indexed user);
  event LevelUp(address indexed user, uint8 newLevel, uint256 expSpent);
  event LevelSetByAdmin(address indexed user, uint8 newLevel);

  event ProductCreated(uint256 indexed productId, address indexed registrar, uint256 price, uint16 commissionPercent);
  event ProductUpdated(uint256 indexed productId);
  event ProductStatus(uint256 indexed productId, bool active);

  event Purchased(
    uint256 indexed productId,
    address indexed buyer,
    address indexed mentor,
    address registrar,
    uint256 price,
    uint256 mentorPointAdded,
    uint256 expAdded,
    uint256 registrarPaid,
    uint256 taxAdded
  );

  event Withdraw(address indexed user, uint256 amount, address indexed mentor, uint256 mentorBonusPoint);
  event TaxFlushed(uint256 amount, uint256 newTaxAccumulated);

  modifier onlyOwner() {
    require(msg.sender == owner, "ONLY_OWNER");
    _;
  }

  modifier onlyMember() {
    require(members[msg.sender].exists, "NOT_MEMBER");
    _;
  }

  constructor(address hexToken, address _dainaBank) {
    require(hexToken != address(0), "HEX_ZERO");
    require(_dainaBank != address(0), "DAINABANK_ZERO");

    HEX = IERC20(hexToken);
    dainaBank = _dainaBank;

    owner = msg.sender;
    emit OwnershipTransferred(address(0), msg.sender);

    // 기본 tax 임계값: 100 * 1e18 (필요 시 관리자가 변경)
    taxThreshold = 100 ether;

    // dainaBank는 기본 레벨4로 등록(멘토 요구조건 충족)
    members[dainaBank] = Member({
      level: 4,
      mentor: address(0),
      exp: 0,
      point: 0,
      pointFromMentees: 0,
      totalWithdrawn: 0,
      receivedHexTotal: 0,
      exists: true
    });
    emit MemberRegistered(dainaBank, address(0), 4);
  }

  // -------------------------
  // 소유권/관리
  // -------------------------
  function transferOwnership(address newOwner) external onlyOwner {
    require(newOwner != address(0), "NEW_OWNER_ZERO");
    address prev = owner;
    owner = newOwner;
    emit OwnershipTransferred(prev, newOwner);
  }

  function setTaxThreshold(uint256 newThreshold) external onlyOwner {
    require(newThreshold > 0, "THRESHOLD_ZERO");
    taxThreshold = newThreshold;
  }

  // -------------------------
  // 회원가입/회원관리
  // -------------------------

  // 1) 반드시 멘토(레벨4 이상) 주소를 입력해야 회원가입, 가입 시 레벨1
  // 최초 멘토는 dainaBank(외부에서 mentor=dainaBank 입력하면 됨)
  function register(address mentor) external {
    require(!members[msg.sender].exists, "ALREADY_MEMBER");
    require(mentor != address(0), "MENTOR_ZERO");
    require(members[mentor].exists, "MENTOR_NOT_MEMBER");
    require(members[mentor].level >= 4, "MENTOR_LEVEL_LT4");

    members[msg.sender] = Member({
      level: 1,
      mentor: mentor,
      exp: 0,
      point: 0,
      pointFromMentees: 0,
      totalWithdrawn: 0,
      receivedHexTotal: 0,
      exists: true
    });

    emit MemberRegistered(msg.sender, mentor, 1);
  }

  // 관리자: 회원 멘토 변경
  function adminSetMentor(address user, address mentor) external onlyOwner {
    require(members[user].exists, "USER_NOT_MEMBER");
    require(mentor != address(0), "MENTOR_ZERO");
    require(members[mentor].exists, "MENTOR_NOT_MEMBER");
    require(members[mentor].level >= 4, "MENTOR_LEVEL_LT4");
    members[user].mentor = mentor;
    emit MemberUpdated(user);
  }

  // 관리자: 포인트/경험치 조정(운영상 필요)
  function adminSetPoints(address user, uint256 point) external onlyOwner {
    require(members[user].exists, "USER_NOT_MEMBER");
    members[user].point = point;
    emit MemberUpdated(user);
  }

  function adminSetExp(address user, uint256 exp) external onlyOwner {
    require(members[user].exists, "USER_NOT_MEMBER");
    members[user].exp = exp;
    emit MemberUpdated(user);
  }

  // 6) 레벨 수동 업 함수(관리자)
  function adminSetLevel(address user, uint8 newLevel) external onlyOwner {
    require(members[user].exists, "USER_NOT_MEMBER");
    require(newLevel >= 1, "LEVEL_MIN_1");
    members[user].level = newLevel;
    emit LevelSetByAdmin(user, newLevel);
  }

  // -------------------------
  // 레벨업
  // -------------------------

  // 3) 레벨업 함수: 현재레벨^2*10000 만큼 exp 필요
  // exp는 소모(차감)하는 방식으로 구현
  function levelUp() external onlyMember {
    Member storage m = members[msg.sender];
    uint256 required = uint256(m.level) * uint256(m.level) * 10000;
    require(m.exp >= required, "EXP_NOT_ENOUGH");

    m.exp -= required;
    m.level += 1;

    emit LevelUp(msg.sender, m.level, required);
  }

  // -------------------------
  // 상품
  // -------------------------

  function _requireLevel4(address user) internal view {
    require(members[user].exists, "NOT_MEMBER");
    require(members[user].level >= 4, "LEVEL_LT4");
  }

  // 2) 상품등록: 레벨4 이상만 가능
  // 입력값(구조): 상품명, 가격, 수당비율, 등록자(=msg.sender로 저장)
  function createProduct(
    string calldata name,
    uint256 price,
    uint16 commissionPercent
  ) external {
    _requireLevel4(msg.sender);
    require(bytes(name).length > 0, "NAME_EMPTY");
    require(price > 0, "PRICE_ZERO");
    require(commissionPercent <= 100, "COMM_PCT_GT100");

    productCount += 1;
    products[productCount] = Product({
      name: name,
      price: price,
      commissionPercent: commissionPercent,
      registrar: msg.sender,
      active: true
    });

    emit ProductCreated(productCount, msg.sender, price, commissionPercent);
  }

  // 수정 함수들
  function updateProductPrice(uint256 productId, uint256 newPrice) external {
    Product storage p = products[productId];
    require(p.registrar != address(0), "NO_PRODUCT");
    require(msg.sender == p.registrar || msg.sender == owner, "NO_PERMISSION");
    require(newPrice > 0, "PRICE_ZERO");
    p.price = newPrice;
    emit ProductUpdated(productId);
  }

  function updateProductCommission(uint256 productId, uint16 newCommissionPercent) external {
    Product storage p = products[productId];
    require(p.registrar != address(0), "NO_PRODUCT");
    require(msg.sender == p.registrar || msg.sender == owner, "NO_PERMISSION");
    require(newCommissionPercent <= 100, "COMM_PCT_GT100");
    p.commissionPercent = newCommissionPercent;
    emit ProductUpdated(productId);
  }

  function setProductActive(uint256 productId, bool active) external {
    Product storage p = products[productId];
    require(p.registrar != address(0), "NO_PRODUCT");
    require(msg.sender == p.registrar || msg.sender == owner, "NO_PERMISSION");
    p.active = active;
    emit ProductStatus(productId, active);
  }

  // -------------------------
  // 구매/정산
  // -------------------------

  // 4) 상품구매
  function buy(uint256 productId) external onlyMember {
    Product memory p = products[productId];
    require(p.registrar != address(0), "NO_PRODUCT");
    require(p.active, "INACTIVE_PRODUCT");
    require(members[p.registrar].exists, "REGISTRAR_NOT_MEMBER");

    Member storage buyer = members[msg.sender];
    address mentorAddr = buyer.mentor;
    require(mentorAddr != address(0), "NO_MENTOR");
    require(members[mentorAddr].exists, "MENTOR_NOT_MEMBER");

    uint256 price = p.price;

    // 구매자 HEX 차감 -> 컨트랙트로 입금
    require(HEX.transferFrom(msg.sender, address(this), price), "PAY_FAIL");

    // tax 10%
    uint256 taxAdded = (price * 10) / 100;

    // 포인트 비율(commissionPercent) 만큼은 "정산에서 제외"로 해석
    // 그중 절반만 멘토 포인트로 적립 (요구사항: /2)
    uint256 commissionTotal = (price * uint256(p.commissionPercent)) / 100;
    uint256 mentorPointAdded = commissionTotal / 2;

    // 멘토 포인트 가산 + 멘티로부터 받은 포인트 누적
    Member storage mentor = members[mentorAddr];
    mentor.point += mentorPointAdded;
    mentor.pointFromMentees += mentorPointAdded;

    // 구매자 경험치: 결제금액의 1/100
    uint256 expAdded = price / 100;
    buyer.exp += expAdded;

    // 등록자에게 지급: price - (commissionTotal + tax10%)
    // (요구사항: 포인트 비율 + tax 10% 제외한 hex 이체)
    uint256 registrarPaid = price - commissionTotal - taxAdded;
    require(HEX.transfer(p.registrar, registrarPaid), "REGISTRAR_PAY_FAIL");

    // 등록자 누적 HEX
    members[p.registrar].receivedHexTotal += registrarPaid;

    // tax 누적
    taxAccumulated += taxAdded;

    emit Purchased(
      productId,
      msg.sender,
      mentorAddr,
      p.registrar,
      price,
      mentorPointAdded,
      expAdded,
      registrarPaid,
      taxAdded
    );

    // tax가 threshold 이상이면 dainaBank로 전송
    _flushTaxIfNeeded();
  }

  function _flushTaxIfNeeded() internal {
    if (taxAccumulated >= taxThreshold) {
      uint256 amount = taxAccumulated;
      taxAccumulated = 0;

      require(HEX.transfer(dainaBank, amount), "TAX_TRANSFER_FAIL");
      emit TaxFlushed(amount, taxAccumulated);
    }
  }

  // 수동 tax flush (관리자)
  function adminFlushTax() external onlyOwner {
    uint256 amount = taxAccumulated;
    require(amount > 0, "NO_TAX");
    taxAccumulated = 0;
    require(HEX.transfer(dainaBank, amount), "TAX_TRANSFER_FAIL");
    emit TaxFlushed(amount, taxAccumulated);
  }

  // -------------------------
  // 인출
  // -------------------------

  // 5) 인출: 인출자가 가진 포인트 만큼 hex 인출
  // amount=0이면 전액 인출
  // 인출과 동시에 멘토에게 인출금액의 50% 포인트 가산
  function withdraw(uint256 amount) external onlyMember {
    Member storage w = members[msg.sender];
    uint256 available = w.point;

    uint256 amt = amount;
    if (amt == 0) amt = available;

    require(amt > 0, "AMOUNT_ZERO");
    require(available >= amt, "POINT_NOT_ENOUGH");

    // 포인트 차감
    w.point -= amt;

    // HEX 인출(컨트랙트 보유 잔액 필요)
    require(HEX.transfer(msg.sender, amt), "WITHDRAW_FAIL");
    w.totalWithdrawn += amt;

    // 멘토 보너스 포인트 50%
    address mentorAddr = w.mentor;
    require(mentorAddr != address(0), "NO_MENTOR");
    require(members[mentorAddr].exists, "MENTOR_NOT_MEMBER");

    uint256 mentorBonus = (amt * 50) / 100;
    members[mentorAddr].point += mentorBonus;
    members[mentorAddr].pointFromMentees += mentorBonus;

    emit Withdraw(msg.sender, amt, mentorAddr, mentorBonus);
  }

  // -------------------------
  // 조회 편의
  // -------------------------

  function requiredExpForLevelUp(address user) external view returns (uint256) {
    require(members[user].exists, "USER_NOT_MEMBER");
    uint256 lvl = uint256(members[user].level);
    return (lvl * lvl * 10000);
  }

  // 컨트랙트 보유 HEX(운영 점검용)
  function contractHexBalance() external view returns (uint256) {
    return HEX.balanceOf(address(this));
  }
}
