/* wait-gate.js — 광장(world·town·maker)은 탑승자가 ship.openAt(3만 명)에 닿을 때까지 닫혀 있다.
   11-28 대표 「탑승 대기실로 만들고 팔로우 3만되면 열거니까 접속 안되게 하고, 클릭하면 팔로우 탑승자 3만명시 열린다는 식으로 막아놔」.
   data.js 다음, 다른 스크립트보다 먼저 부른다 → 닫혀 있으면 입구 대기실(start.html#wait)로 바로 돌려보낸다.
   운영 시험용 예외: 내 컴퓨터(localhost·127.0.0.1)에서만 주소에 ?dev=1. */
(function () {
  var D = window.DWK || {}, s = D.ship || {};
  var open = (+s.boarded || 0) >= (+s.openAt || 30000);
  var local = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname); // 공개 주소에서는 ?dev=1 이 안 통한다 · 같은 와이파이 폰 시험 허용(2026-12-04)
  if (open || (local && /[?&]dev=1(&|$)/.test(location.search))) return;
  location.replace('start.html#wait');
})();
