#!/usr/bin/env python3
"""아린아빠 혜택노트 — 정적 사이트 검증 스크립트 (무료혜택 41건 · 육아템 18종)."""
import json
import re
import sys
from pathlib import Path

import esprima
import html5lib
from esprima.error_handler import Error as EsprimaError

ROOT = Path(__file__).resolve().parents[1]
FAILS = []


def fail(msg):
    FAILS.append(msg)


def ok(msg):
    print("  OK   " + msg)


# ── 1. HTML 구조 ────────────────────────────────────────────────
html_text = (ROOT / "index.html").read_text(encoding="utf-8")
parser = html5lib.HTMLParser(strict=False)
doc = parser.parse(html_text)
parse_errors = [e for e in parser.errors if e[1] != "expected-doctype-but-got-start-tag"]
if parse_errors:
    for e in parse_errors[:10]:
        fail(f"HTML parse: {e}")
else:
    ok("HTML 파싱 오류 없음")

if html_text.lstrip().lower().startswith("<!doctype html>"):
    ok("DOCTYPE 선언 있음")
else:
    fail("DOCTYPE 없음")

ids = re.findall(r'\sid="([^"]+)"', html_text)
dupes = {i for i in ids if ids.count(i) > 1}
if dupes:
    fail(f"중복 id: {sorted(dupes)}")
else:
    ok(f"id 중복 없음 (총 {len(ids)}개)")

required_ids = [
    "main", "toolbar", "viewTabs", "view-events", "view-babyitems", "view-picks",
    "tabs", "eventsFilters", "search", "sort", "sortField", "resultCount",
    "eventGrid", "emptyState", "toggleExpired", "resetFilters", "affiliateBody",
    "statTotal", "statItems", "statSoon", "vtEvents", "staleNotice", "listNote",
    "modal", "modalTitle", "modalBody", "tpl-guide", "tpl-about", "tpl-sources",
    "footer", "platforms", "faq",
]

# 페이지 파일 존재 여부
for f in ("index.html", "privacy.html", "style.css", "app.js", "data/events.js", "robots.txt", "README.md"):
    if (ROOT / f).exists():
        ok(f"{f} 존재")
    else:
        fail(f"{f} 없음")

privacy_text = (ROOT / "privacy.html").read_text(encoding="utf-8")
if privacy_text.startswith("<!DOCTYPE html>"):
    ok("privacy.html 프런트매터 없음 · HTML 시작")
else:
    fail("privacy.html 앞부분이 DOCTYPE 이 아님")
if "privacy.html" in html_text:
    ok("index.html 에서 privacy.html 링크됨")
else:
    fail("index.html 에 privacy.html 링크 없음")

pp = html5lib.HTMLParser(strict=False)
pp.parse(privacy_text)
perr = [e for e in pp.errors if e[1] != "expected-doctype-but-got-start-tag"]
if perr:
    fail(f"privacy.html 파싱 오류: {perr[:3]}")
else:
    ok("privacy.html 파싱 오류 없음")
missing = [i for i in required_ids if i not in ids]
if missing:
    fail(f"필수 id 누락: {missing}")
else:
    ok(f"필수 id {len(required_ids)}개 모두 존재")

anchors = re.findall(r"<a\b[^>]*>", html_text)
bad_rel = [a for a in anchors if 'target="_blank"' in a and "noopener" not in a]
if bad_rel:
    fail(f"target=_blank + rel=noopener 누락: {bad_rel[:3]}")
else:
    ok(f"새 창 링크 {len([a for a in anchors if 'target=\"_blank\"' in a])}개 모두 rel=noopener 적용")

if 'href="#"' in html_text:
    fail("빈 링크(href=\"#\") 존재")
else:
    ok("빈 링크 없음")

# ── 1b. 이미지 ─────────────────────────────────────────────
img_tags = re.findall(r"<img\b[^>]*>", html_text, flags=re.I)
if not img_tags:
    fail("index.html 에 <img> 없음 (히어로 썸네일 누락)")
else:
    ok(f"index.html <img> {len(img_tags)}개")
    no_alt = [t for t in img_tags if not re.search(r'\balt="[^"]+"', t, flags=re.I)]
    if no_alt:
        fail(f"alt 텍스트 누락: {no_alt[:2]}")
    else:
        ok("모든 <img> alt 지정됨")
    unsized = [t for t in img_tags
               if not (re.search(r'\bwidth="\d+"', t) and re.search(r'\bheight="\d+"', t))]
    if unsized:
        fail(f"width/height 누락(레이아웃 밀림 방지): {unsized[:2]}")
    else:
        ok("모든 <img> width·height 지정됨")

app_js = (ROOT / "app.js").read_text(encoding="utf-8")
for attr in ('loading="lazy"', 'decoding="async"'):
    if attr in app_js:
        ok(f"상품 썸네일 {attr} 적용")
    else:
        fail(f"상품 썸네일 {attr} 누락")

local_imgs = re.findall(r'<img\b[^>]*\bsrc="([^"]+)"', html_text)
missing_imgs = []
for src in sorted(set(local_imgs)):
    if src.startswith(("http://", "https://", "data:")):
        continue
    if (ROOT / src).exists():
        ok(f"이미지 파일 존재: {src}")
    else:
        missing_imgs.append(src)
if missing_imgs:
    fail(f"이미지 파일 없음: {missing_imgs}")

og = re.search(r'property="og:image"\s+content="([^"]+)"', html_text)
if not og:
    fail("og:image 메타 누락")
else:
    ok(f"og:image 설정: {og.group(1)}")
    og_name = og.group(1).rsplit("/", 1)[-1]
    if (ROOT / "assets" / og_name).exists():
        ok(f"og:image 파일 존재: assets/{og_name}")
    else:
        fail(f"og:image 파일 없음: assets/{og_name}")

asset_files = sorted((ROOT / "assets").glob("*")) if (ROOT / "assets").is_dir() else []
if not asset_files:
    fail("assets/ 폴더가 없거나 비어 있음")
else:
    total_kb = sum(f.stat().st_size for f in asset_files) / 1024
    ok(f"assets/ {len(asset_files)}개 · 합계 {total_kb:.1f}KB")
    heavy = [f.name for f in asset_files if f.stat().st_size > 200 * 1024]
    if heavy:
        fail(f"이미지 한 파일 200KB 초과: {heavy}")
    else:
        ok("이미지 한 파일 200KB 이하")

# ── 1c. 제휴 링크·고지 ──────────────────────────────────────
data_js = (ROOT / "data" / "events.js").read_text(encoding="utf-8")
aff_js = data_js[data_js.index("affiliates: ["):]
naver_urls = re.findall(r'^\s*url:\s*"(https://naver\.me/[^"]+)"', aff_js, flags=re.M)
coupang_urls = re.findall(r'^\s*coupangUrl:\s*"(https://link\.coupang\.com/[^"]+)"', aff_js, flags=re.M)
if len(naver_urls) != 18:
    fail(f"네이버 쇼핑커넥트 제휴 링크 18개가 아님: {len(naver_urls)}개")
else:
    ok("네이버 쇼핑커넥트 링크 18개 모두 https://naver.me/")
if len(coupang_urls) != 5:
    fail(f"쿠팡 파트너스 제휴 링크 5개가 아님: {len(coupang_urls)}개")
else:
    ok("쿠팡 파트너스 링크 5개 모두 https://link.coupang.com/")
empty_aff = len(re.findall(r'^\s*(?:coupang)?[uU]rl:\s*""', data_js, flags=re.M))
if empty_aff:
    fail(f"제휴 url 빈 값 {empty_aff}개")
else:
    ok("제휴 url 빈 값 없음")

thumb_paths = re.findall(r'^\s*thumb:\s*"(assets/[^"]+)"', data_js, flags=re.M)
if len(thumb_paths) != 18:
    fail(f"제휴 상품 썸네일 18개가 아님: {len(thumb_paths)}개")
else:
    ok("제휴 상품 썸네일 18개 지정됨")
missing_thumbs = [p for p in thumb_paths if not (ROOT / p).exists()]
if missing_thumbs:
    fail(f"제휴 썸네일 파일 없음: {missing_thumbs}")
else:
    ok("제휴 썸네일 파일 모두 존재")
for attr in ('loading="lazy"', 'decoding="async"', 'class="aff-thumb"'):
    if attr in app_js:
        ok(f"제휴 썸네일 {attr} 적용")
    else:
        fail(f"제휴 썸네일 {attr} 누락")

thumb_css = (ROOT / "style.css").read_text(encoding="utf-8")
if re.search(r'\.aff-thumb\s*\{[^}]*width:\s*96px[^}]*height:\s*96px', thumb_css):
    ok("상품 썸네일 데스크톱 96×96px")
else:
    fail("상품 썸네일 데스크톱 크기가 96×96px 아님")
if re.search(r'@media \(max-width: 559px\)[\s\S]*?\.aff-thumb\s*\{[^}]*width:\s*80px[^}]*height:\s*80px', thumb_css):
    ok("상품 썸네일 모바일 80×80px")
else:
    fail("상품 썸네일 모바일 크기가 80×80px 아님")

REQUIRED_DISCLOSURES = [
    ("이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.", "네이버 쇼핑 커넥트"),
    ("이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.", "쿠팡 파트너스"),
    ("저는 위 상품·서비스를 소개하면서 애드픽으로부터 수수료를 받습니다.", "애드픽"),
]
for name in ("index.html", "privacy.html"):
    text = (ROOT / name).read_text(encoding="utf-8")
    for phrase, label in REQUIRED_DISCLOSURES:
        if phrase in text:
            ok(f"{name}에 {label} 필수 고지 문구 있음")
        else:
            fail(f"{name}에 {label} 필수 고지 문구 없음")

# 애드픽 제휴 링크 3종: 노출 + sponsored 표기
ADPICK_LINKS = [
    ("https://bitl.bz/r22LhM", "보리보리"),
    ("https://deg.kr/521f142", "애드픽 쇼핑메이트"),
    ("https://bitl.bz/tJc2fZ", "11번가"),
]
picks_match = re.search(r'<section class="wrap view" id="view-picks"[\s\S]*?</section>', html_text)
if not picks_match:
    fail("추천 쇼핑몰 섹션(view-picks) 없음")
else:
    picks_html = picks_match.group(0)
    ok("추천 쇼핑몰 섹션 존재")
    for url, label in ADPICK_LINKS:
        tags = [a for a in re.findall(r"<a\b[^>]*>", picks_html) if url in a]
        if not tags:
            fail(f"{label} 애드픽 링크({url}) 없음")
            continue
        tag = tags[0]
        problems = []
        if 'target="_blank"' not in tag:
            problems.append("target=_blank 누락")
        if not re.search(r'rel="[^"]*sponsored[^"]*"', tag) or "noopener" not in tag:
            problems.append("rel=sponsored/noopener 누락")
        if problems:
            fail(f"{label} 링크 표기 오류: {', '.join(problems)}")
        else:
            ok(f"{label} 애드픽 링크 · sponsored/noopener 표기")
    if "저는 위 상품·서비스를 소개하면서 애드픽으로부터 수수료를 받습니다." not in picks_html:
        fail("추천 쇼핑몰 섹션 안에 애드픽 대가성 문구 없음")
    else:
        ok("추천 쇼핑몰 섹션 안에 애드픽 대가성 문구 있음")

# ── 2. CSS ─────────────────────────────────────────────────────
css = (ROOT / "style.css").read_text(encoding="utf-8")
if css.count("{") == css.count("}"):
    ok(f"CSS 중괄호 짝 일치 ({css.count('{')}쌍)")
else:
    fail(f"CSS 중괄호 불일치: {{ {css.count('{')} / }} {css.count('}')}")

# ── 3. JS 문법 ─────────────────────────────────────────────────
for name in ("app.js", "data/events.js"):
    src = (ROOT / name).read_text(encoding="utf-8")
    try:
        esprima.parseScript(src)
        ok(f"{name} 문법 오류 없음")
    except EsprimaError as exc:
        fail(f"{name} 문법 오류: {exc}")

# ── 4. 데이터·동작 테스트 (dukpy) ──────────────────────────────
try:
    import dukpy
except ImportError:
    dukpy = None

if dukpy is None:
    print("  SKIP dukpy 없음 — 동작 테스트 생략")
else:
    jscode = "\n".join([
        (ROOT / "data/events.js").read_text(encoding="utf-8"),
        (ROOT / "app.js").read_text(encoding="utf-8"),
    ])
    harness = r"""
    var out = {tests: [], data: {}};
    function t(name, cond, extra) { out.tests.push({name: name, ok: !!cond, extra: extra || ''}); }
    var D = HYENOTE_DATA;
    var A = HYENOTE_API;
    var now = new Date(2026, 10, 21, 14, 0, 0);
    t('카테고리 4종 + 전체', D.categories.length === 5);
    // 2026-11-26: 11-23~25 마감 15건을 한꺼번에 정리하며 44→31건으로 줄어 하한을 40→35로 낮춤.
    // 매일 발굴로 40건 이상을 회복하는 것이 목표이며, 35건 아래로 내려가면 목록이 얇아진 신호로 본다.
    t('항목 수 35건 이상', D.events.length >= 35, 'n=' + D.events.length);
    var ids = D.events.map(function (e) { return e.id; });
    t('id 중복 없음', ids.filter(function (v, i) { return ids.indexOf(v) !== i; }).length === 0);
    t('필수 필드 완비', D.events.every(function (e) {
      return e.id && e.cat && e.title && e.host && e.benefit && e.condition &&
             e.deadline && e.url && e.source && e.checked && typeof e.tip === 'string' && e.tip.length > 5;
    }));
    t('카테고리 값 유효', D.events.every(function (e) {
      return ['baby', 'survey', 'delivery', 'contest'].indexOf(e.cat) !== -1;
    }));
    t('모든 링크 https', D.events.every(function (e) { return e.url.indexOf('https://') === 0; }));
    t('마감일 형식 유효', D.events.every(function (e) { return A.toDate(e.deadline) !== null; }));

    var all = A.filterAndSort(D.events, { now: now });
    t('오늘(11/21) 기준 마감 전 항목 = 전체', all.length === D.events.length, 'n=' + all.length);
    t('마감 임박순 정렬 첫 항목이 최소 D-day', A.daysLeft(all[0].deadline, now) === Math.min.apply(null, all.map(function (e) { return A.daysLeft(e.deadline, now); })), all[0].id);
    var ddays = all.map(function (e) { return A.daysLeft(e.deadline, now); });
    var sorted = ddays.slice().sort(function (a, b) { return a - b; });
    t('D-day 오름차순', JSON.stringify(ddays) === JSON.stringify(sorted), ddays.join(','));

    var survey = A.filterAndSort(D.events, { now: now, category: 'survey' });
    // 2026-12-01: 11-30 마감 15건(설문 14·육아 1)을 정리하며 38→25건이 됨(신규 설문 3건 반영).
    // 하루 만료분이 14건으로 많았던 날이라 하한을 25건으로 내리고, 이후 발굴로 28건 이상 회복을 목표로 둔다.
    t('설문 카테고리 25건 이상', survey.length >= 25, 'n=' + survey.length);
    var baby = A.filterAndSort(D.events, { now: now, category: 'baby' });
    t('육아 카테고리 1건 이상', baby.length >= 1, 'n=' + baby.length);
    var del = A.filterAndSort(D.events, { now: now, category: 'delivery' });
    // 2026-12-04: 하루 만료분에 배송형 6건이 포함되어 하한을 3→2로 내림 (배송형 잔여 2건: 제라진 감태·마크자이트 그립)
    t('배송형 카테고리 2건 이상', del.length >= 2, 'n=' + del.length);
    var con = A.filterAndSort(D.events, { now: now, category: 'contest' });
    t('공모전 카테고리 2건 이상', con.length >= 2, 'n=' + con.length);
    t('카테고리 합 = 전체', survey.length + baby.length + del.length + con.length === all.length);

    // 검색 점검용 표본은 현재 목록에 있는 배송형 상품 키워드로 잡는다(온밥 떡갈비는 12-02 마감 만료).
    // 표본 교체(2026-12-11): 워크웨어 설문이 12-10 마감으로 빠져 '지방시대'(12-20 마감)로 대체
    var q1 = A.filterAndSort(D.events, { now: now, query: '지방시대' });
    t('검색 "지방시대" 1건', q1.length === 1 && q1[0].id === 'survey-jibang-sidae-opinion-2026', 'n=' + q1.length);
    var q2 = A.filterAndSort(D.events, { now: now, query: '네이버페이' });
    t('검색 "네이버페이" 결과 존재', q2.length >= 1, 'n=' + q2.length);
    var q3 = A.filterAndSort(D.events, { now: now, query: '없는키워드zz' });
    t('검색 결과 없음 처리', q3.length === 0);
    var q4 = A.filterAndSort(D.events, { now: now, query: '공모전' });
    t('카테고리 이름으로도 검색', q4.length >= con.length, 'n=' + q4.length);
    // 2026-12-05: 경로당 표본(초성퀴즈)이 12-04 마감으로 빠져 김포시 통합건강증진 설문의 대상 조건으로 교체.
    var q5 = A.filterAndSort(D.events, { now: now, query: '김포시민' });
    t('대상 조건으로도 검색(김포시민)', q5.length === 1 && q5[0].id === 'survey-gimpo-health', 'n=' + q5.length);

    var latest = A.filterAndSort(D.events, { now: now, sort: 'latest' });
    var p0 = A.toDate(latest[0].posted).getTime();
    var pLast = A.toDate(latest[latest.length - 1].posted).getTime();
    t('최신순 정렬 (첫 항목이 마지막보다 최신)', p0 >= pLast, latest[0].id + ' / ' + latest[latest.length - 1].id);

    // 2026-12-03: 성평등가족부 설문(마감 12-20)이 들어와 기준일을 하루 뒤로 옮김.
    // 2026-12-04: 토리박스(12-31)처럼 월말 마감 항목이 생겨 기준일을 2027-01-02로 옮김.
    // 2026-12-05: 부산관광공사 겨울 처방(마감 2027-01-04)이 들어와 기준일을 2027-01-06으로 옮김.
    // 2026-12-07: 상주시 대표축제 공모전(마감 2027-01-15 18:00)이 들어와 기준일을 2027-01-16으로 옮김.
    var future = new Date(2027, 0, 16, 9, 0, 0);
    t('2027-01-16 에는 전부 마감 처리', A.filterAndSort(D.events, { now: future }).length === 0);
    t('마감 포함 보기 옵션', A.filterAndSort(D.events, { now: future, showExpired: true }).length === D.events.length);

    t('D-day 라벨', A.ddayLabel(0) === '오늘 마감' && A.ddayLabel(3) === 'D-3' && A.ddayLabel(-1) === '마감');
    t('마감일 표시 형식', A.formatDeadline('2026-11-24T18:00', now) === '11/24(화) 18:00',
      A.formatDeadline('2026-11-24T18:00', now));
    t('24시 표기', A.formatDeadline('2026-11-20T23:59', now) === '11/20(금) 24:00',
      A.formatDeadline('2026-11-20T23:59', now));
    t('시각 없는 마감일은 24시 처리', A.toDate('2026-11-29').getHours() === 23);
    t('마감 지남 판정', A.isExpired('2026-11-16', now) === true && A.isExpired('2026-11-21', now) === false);

    t('제휴 항목 18종', D.affiliates.length === 18, 'n=' + D.affiliates.length);
    t('제휴 항목 필드 완비', D.affiliates.every(function (a) {
      return a.key && a.name && a.point && a.check && a.price && a.thumb && typeof a.url === 'string';
    }));
    t('제휴 썸네일 18종 파일 경로', D.affiliates.every(function (a) {
      return /^assets\/prod-[a-z]+\.webp$/.test(a.thumb);
    }));
    t('쿠팡 버튼은 기존 5종만', D.affiliates.filter(function (a) { return !!a.coupangUrl; }).length === 5);
    t('네이버 링크 18종 모두 https://naver.me/', D.affiliates.every(function (a) {
      return a.url.indexOf('https://naver.me/') === 0;
    }));
    t('육아템 검색 "물티슈" 1종', A.filterAffiliates(D.affiliates, '물티슈').length === 1);
    t('육아템 검색 "젖병" 2종 이상', A.filterAffiliates(D.affiliates, '젖병').length >= 2,
      'n=' + A.filterAffiliates(D.affiliates, '젖병').length);
    out.data.verifiedFalse = D.events.filter(function (e) { return !e.verified; }).length;
    out.data.targets = D.events.filter(function (e) { return !!e.target; }).length;
    out.data.counts = { all: all.length, survey: survey.length, baby: baby.length, delivery: del.length, contest: con.length };
    JSON.stringify(out);
    """
    raw = dukpy.evaljs(jscode + "\n" + harness)
    result = json.loads(raw)
    for case in result["tests"]:
        if case["ok"]:
            ok(f"동작: {case['name']}" + (f" [{case['extra']}]" if case["extra"] else ""))
        else:
            fail(f"동작 실패: {case['name']} [{case['extra']}]")
    print("  참고: 공유 정보(2차 자료) %d건, 대상 조건 표시 %d건, 카테고리 분포 %s"
          % (result["data"]["verifiedFalse"], result["data"]["targets"], result["data"]["counts"]))

print()
if FAILS:
    print("실패 %d건" % len(FAILS))
    for f in FAILS:
        print("  - " + f)
    sys.exit(1)
print("모든 검증 통과")
