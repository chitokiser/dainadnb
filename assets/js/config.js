// /public/assets/js/config.js
// SSOT: 설정은 여기만 수정하면 전역 반영

window.DAINA_CONFIG = {
  APP_NAME: "DAINA",
  CHAIN_ID: 204, // 예: opBNB Mainnet=204 / BSC=56 (필요에 맞게 수정)
  CHAIN_NAME: "opBNB",
  EXPLORER_TX: "https://opbnbscan.com/tx/",

  // 컨트랙트 주소들 (필수 입력)
  PLATFORM_ADDRESS: "0x8762bD1e921442419a94Fc970Dca707e61f7b7fe",
  HEX_ADDRESS: "0x41F2Ea9F4eF7c4E35ba1a8438fC80937eD4E5464",
  DAINA_BANK: "0x8732ea996EF1527A9c1c8ed4AC71911648943304",

  // 운영자 접근 허용 지갑(보조). 컨트랙트 owner도 허용됨.
  ADMIN_ADDRESSES: [
    // "0xAdmin1",
  ],

  // Firestore
  FIREBASE: {
   apiKey: "AIzaSyCZ18-7nW35d1S_SFoz2LkC6VU6QXxdxjg",
  authDomain: "daina-homestay.firebaseapp.com",
  projectId: "daina-homestay",
  storageBucket: "daina-homestay.firebasestorage.app",
  messagingSenderId: "85201479198",
  appId: "1:85201479198:web:21c09e648e25f84af0b00f",
  measurementId: "G-B699JPF31S"
  },

  // 컬렉션명 SSOT
  COL: {
    NOTICES: "notices",
    BOOTCAMPS: "bootcamps",
    PURCHASES: "purchases",
    REVIEWS: "reviews",
    MENTOR_APPS: "mentor_applications",
    AUTO_ORDERS: "automation_orders",
  },

  // UI 기본값
  DEFAULT_THUMB: "./assets/images/daina.png",
};