// /assets/js/firebase.js
(function () {
  const CFG = window.DAINA_CONFIG;
  if (!CFG?.FIREBASE?.projectId) {
    console.warn("FIREBASE 설정이 비어있습니다. assets/js/config.js 를 확인하세요.");
    return;
  }

  // Firebase init (compat)
  const app = firebase.apps?.length ? firebase.app() : firebase.initializeApp(CFG.FIREBASE);
  const db = firebase.firestore(app);

  // DB는 "함수"로 두고(구버전 호환), 필요한 유틸을 프로퍼티로 붙입니다.
  function DB() { return db; }
  DB.app = app;
  DB.db = db;
  DB.col = (name) => db.collection(name);
  DB.doc = (colName, id) => db.collection(colName).doc(id);
  DB.now = () => firebase.firestore.FieldValue.serverTimestamp();
  DB.collection = (name) => db.collection(name); // DB().collection("x") 호환

  window.DB = DB;
  console.log("[firebase.js] Firestore ready. window.DB set.");
})();
