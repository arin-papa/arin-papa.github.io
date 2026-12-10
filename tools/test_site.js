/* 아린아빠 혜택노트 — 동작 테스트 (Node)
 * 무료혜택 38건 · 육아템 13종 기준. */
"use strict";

const path = require("node:path");
const fs = require("node:fs");
const ROOT = path.join(__dirname, "..");
const DATA = require(path.join(ROOT, "data", "events.js"));
const API = require(path.join(ROOT, "app.js"));

let fails = 0;
let passes = 0;

function t(name, cond, extra) {
  if (cond) {
    passes += 1;
    console.log("  OK   " + name + (extra !== undefined ? " [" + extra + "]" : ""));
  } else {
    fails += 1;
    console.log("  FAIL " + name + (extra !== undefined ? " [" + extra + "]" : ""));
  }
}

const now = new Date(2026, 10, 17, 11, 0, 0);

console.log("— 데이터 구조 —");
t("카테고리 5개(전체 포함)", DATA.categories.length === 5, DATA.categories.length);
t("무료혜택 38건", DATA.events.length === 38, DATA.events.length);
t("육아템 13종", DATA.affiliates.length === 13, DATA.affiliates.length);
t("id 중복 없음", new Set(DATA.events.map((e) => e.id)).size === DATA.events.length);
t(
  "필수 필드 완비",
  DATA.events.every(
    (e) =>
      e.id && e.cat && e.title && e.host && e.benefit && e.condition &&
      e.deadline && e.url && e.source && e.checked && e.tip && e.tip.length > 5
  )
);
t(
  "카테고리 값 유효",
  DATA.events.every((e) => ["baby", "survey", "delivery", "contest"].includes(e.cat))
);
t("모든 링크 https", DATA.events.every((e) => e.url.startsWith("https://")));
t("마감일 파싱 가능", DATA.events.every((e) => API.toDate(e.deadline) !== null));
t("확인일 형식", DATA.events.every((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.checked)));
t(
  "공유 정보(verified:false) 11건에 대상 조건 11건",
  DATA.events.filter((e) => e.verified === false).length === 11 &&
    DATA.events.filter((e) => e.target).length === 11
);

console.log("— 필터 · 정렬 · 검색 —"
);
const all = API.filterAndSort(DATA.events, { now });
t("오늘 기준 38건 노출", all.length === 38, all.length);
t("첫 카드가 오늘 마감", API.daysLeft(all[0].deadline, now) === 0, all[0].id);
const ddays = all.map((e) => API.daysLeft(e.deadline, now));
t(
  "마감 임박순 단조 증가",
  ddays.every((v, i) => i === 0 || ddays[i - 1] <= v),
  ddays.slice(0, 10).join(",")
);

for (const [cat, expected] of [["baby", 2], ["survey", 27], ["delivery", 6], ["contest", 3]]) {
  const n = API.filterAndSort(DATA.events, { now, category: cat }).length;
  t(`카테고리 ${cat} = ${expected}`, n === expected, n);
}

t(
  "검색 '가습기'",
  API.filterAndSort(DATA.events, { now, query: "가습기" }).length === 1
);
t(
  "검색 '가습기' + 공모전 탭 → 0건",
  API.filterAndSort(DATA.events, { now, query: "가습기", category: "contest" }).length === 0
);
t(
  "검색 '네이버페이'",
  API.filterAndSort(DATA.events, { now, query: "네이버페이" }).length >= 1
);
t(
  "검색 '공모전' → 공모전 3건 (카테고리명도 검색)",
  API.filterAndSort(DATA.events, { now, query: "공모전" }).length === 3
);
t(
  "검색 '물티슈' → 육아템 1종",
  API.filterAffiliates(DATA.affiliates, "물티슈").length === 1
);
t(
  "검색 '젖병' → 육아템 2종 이상",
  API.filterAffiliates(DATA.affiliates, "젖병").length >= 2
);
t(
  "없는 키워드 → 0건",
  API.filterAndSort(DATA.events, { now, query: "ㅁㅁㅁ없음" }).length === 0
);
t(
  "검색어 앞뒤 공백 무시",
  API.filterAndSort(DATA.events, { now, query: "  가습기  " }).length === 1
);

const latest = API.filterAndSort(DATA.events, { now, sort: "latest" });
t(
  "최신순 게시일 내림차순",
  latest.every(
    (e, i) =>
      i === 0 ||
      API.toDate(latest[i - 1].posted).getTime() >= API.toDate(e.posted).getTime()
  ),
  latest[0].id
);

const future = new Date(2026, 11, 10, 9, 0, 0);
t("12/10 기준 전부 숨김", API.filterAndSort(DATA.events, { now: future }).length === 0);
t(
  "마감 포함 옵션",
  API.filterAndSort(DATA.events, { now: future, showExpired: true }).length === 38
);

console.log("— 카드 —");
const one = DATA.events.find((e) => e.id === "survey-haman-policy");
const oneHtml = API.cardHtml(one, now);
t("카드에 카테고리 배지", oneHtml.includes('class="badge badge--survey"'));
t("카드에 D-day", /class="dday is-/.test(oneHtml));
t("카드에 핵심 혜택 1줄", oneHtml.includes('class="card-benefit"'));
t("대상 조건 1줄 표시", oneHtml.includes('class="card-target"') && oneHtml.includes("함안 군민"));
t("신청 버튼은 새 창 + noopener", /class="go" href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer"/.test(oneHtml));
t("조건·팁은 접힌 details", oneHtml.includes('<details class="card-more">'));

const unverified = DATA.events.find((e) => e.id === "survey-ansan");
const unHtml = API.cardHtml(unverified, now);
t("공유 정보 배지", unHtml.includes('<span class="flag">공유 정보</span>'));
t("공유 정보 재확인 안내", unHtml.includes("공유 자료로 확인한 항목"));
t("공유 정보는 details 안에서 안내", unHtml.indexOf("card-warn") > unHtml.indexOf("card-more"));

const verified = DATA.events.find((e) => e.id === "survey-higt");
t("원문 확인 항목에는 공유 정보 배지 없음", !API.cardHtml(verified, now).includes('class="flag"'));
t("모든 카드에 title·host·deadline", DATA.events.every((e) => {
  const h = API.cardHtml(e, now);
  return h.includes('class="card-title"') && h.includes('class="card-host"') && h.includes('class="card-deadline"');
}));

console.log("— 육아템 13종 —");
t(
  "제휴 필드 완비",
  DATA.affiliates.every((a) => a.key && a.name && a.point && a.check && a.price && a.thumb && typeof a.url === "string")
);
t(
  "13종 모두 네이버 쇼핑커넥트 https 링크",
  DATA.affiliates.every((a) => a.url.startsWith("https://naver.me/")),
  DATA.affiliates.map((a) => a.url).join(" ")
);
t(
  "쿠팡 파트너스 버튼은 기존 5종",
  DATA.affiliates.filter((a) => a.coupangUrl).length === 5 &&
    DATA.affiliates.filter((a) => a.coupangUrl).every((a) => a.coupangUrl.startsWith("https://link.coupang.com/"))
);
t(
  "상품 썸네일 경로(assets/prod-*.webp)",
  DATA.affiliates.every((a) => /^assets\/prod-[a-z]+\.webp$/.test(String(a.thumb)))
);
t(
  "썸네일 파일 실제 존재",
  DATA.affiliates.every((a) => fs.existsSync(path.join(ROOT, a.thumb)))
);
t(
  "썸네일 img에 class·lazy·decoding·alt·width/height",
  DATA.affiliates.every((a) => {
    const img = (API.affiliateCardHtml(a).match(/<img[^>]*>/) || [""])[0];
    return (
      img.includes('class="aff-thumb"') &&
      img.includes('src="' + a.thumb + '"') &&
      img.includes('loading="lazy"') &&
      img.includes('decoding="async"') &&
      /alt="[^"]+"/.test(img) &&
      img.includes('width="96"') &&
      img.includes('height="96"')
    );
  })
);
t(
  "모든 카드에 네이버 버튼 · sponsored 표기",
  DATA.affiliates.every((a) => {
    const row = API.affiliateCardHtml(a);
    return row.includes(">네이버 ") && row.includes('rel="sponsored noopener noreferrer"');
  })
);
t(
  "기존 5종은 네이버·쿠팡 버튼 2개",
  DATA.affiliates.filter((a) => a.coupangUrl).every((a) => {
    const row = API.affiliateCardHtml(a);
    return row.includes(">쿠팡 ") && (row.match(/rel="sponsored noopener noreferrer"/g) || []).length === 2;
  })
);
t("가격·판매처 표기", DATA.affiliates.every((a) => API.affiliateCardHtml(a).includes(a.price)));
t("히어로 이미지 존재", fs.existsSync(path.join(ROOT, "assets", "hero.webp")));

console.log("— 표시 형식 —");
t("D-day 라벨", API.ddayLabel(0) === "오늘 마감" && API.ddayLabel(1) === "D-1" && API.ddayLabel(-1) === "마감");
t(
  "마감일 표시",
  API.formatDeadline("2026-11-24T18:00", now) === "11/24(화) 18:00",
  API.formatDeadline("2026-11-24T18:00", now)
);
t("24:00 표기", API.formatDeadline("2026-11-20T23:59", now) === "11/20(금) 24:00");
t(
  "연도가 다르면 연도 표시",
  API.formatDeadline("2027-01-05", now) === "2027/1/5(화)",
  API.formatDeadline("2027-01-05", now)
);
t("마감 판정", API.isExpired("2026-11-16", now) && !API.isExpired("2026-11-18", now));

console.log("");
if (fails) {
  console.log(`실패 ${fails}건 / 통과 ${passes}건`);
  process.exit(1);
}
console.log(`모든 테스트 통과 (${passes}건)`);
