/* 아린아빠 혜택노트 — DOM 배선 테스트 (최소 DOM 셰임)
 * 실제 index.html/app.js 를 그대로 불러와 렌더·보기 탭·검색·정렬·모달 동작을 확인합니다.
 * 기준 데이터: 무료혜택 38건 · 육아템 13종 (2026-11-17). */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert");

const ROOT = path.join(__dirname, "..");
const HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

let fails = 0;
let passes = 0;
function t(name, fn) {
  try {
    fn();
    passes += 1;
    console.log("  OK   " + name);
  } catch (err) {
    fails += 1;
    console.log("  FAIL " + name + " → " + err.message);
  }
}

class ClassList {
  constructor(initial) { this.set = new Set(initial ? initial.split(/\s+/).filter(Boolean) : []); }
  add(...c) { c.forEach((x) => this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  contains(c) { return this.set.has(c); }
  toggle(c, force) {
    const on = force === undefined ? !this.set.has(c) : !!force;
    if (on) { this.set.add(c); } else { this.set.delete(c); }
    return on;
  }
}

class El {
  constructor(tagName, id, classes) {
    this.tagName = tagName;
    this.id = id || "";
    this.attributes = {};
    this.children = [];
    this.innerHTML = "";
    this.textContent = "";
    this.hidden = false;
    this.value = "";
    this.listeners = {};
    this.classList = new ClassList(classes);
    this.focused = false;
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type, ev) { (this.listeners[type] || []).forEach((fn) => fn(ev || {})); }
  closest(sel) {
    if (sel[0] === ".") { return this.classList.contains(sel.slice(1)) ? this : null; }
    if (sel[0] === "[") {
      const key = sel.slice(1, -1);
      return this.getAttribute(key) !== null ? this : null;
    }
    return null;
  }
  querySelector(sel) {
    if (sel === ".modal-close") return modalCloseBtn;
    return null;
  }
  querySelectorAll() { return []; }
  appendChild(node) { this.children.push(node); this.innerHTML += "[fragment]"; return node; }
  focus() { this.focused = true; document.activeElement = this; }
}

const registry = new Map();
const ids = [...HTML.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
ids.forEach((id) => registry.set(id, new El("div", id)));

const modalCloseBtn = new El("button", "modalCloseBtn");
const templateNode = { content: { cloneNode: () => ({ __fragment: true }) } };

/* 보기 패널 3개 */
const panels = ["events", "babyitems", "picks"].map((view) => {
  const el = registry.get("view-" + view);
  el.setAttribute("data-view-panel", view);
  return el;
});

/* 보기 탭 3개 */
const viewButtons = ["events", "babyitems", "picks"].map((view, i) => {
  const btn = new El("button", "vt-" + view, i === 0 ? "view-tab is-active" : "view-tab");
  btn.setAttribute("data-view", view);
  btn.setAttribute("aria-selected", i === 0 ? "true" : "false");
  return btn;
});
const viewTabs = registry.get("viewTabs");
viewTabs.querySelectorAll = (sel) => (sel === ".view-tab" ? viewButtons : []);

/* 검색 필드 래퍼 (.search-field) */
const searchWrap = new El("div", "searchWrap", "search-field");
registry.get("search").closest = (sel) => (sel === ".search-field" ? searchWrap : null);

const documentListeners = {};
const document = {
  activeElement: null,
  body: new El("body", "body"),
  getElementById(id) {
    if (ids.indexOf(id) === -1) return null;
    return registry.get(id);
  },
  querySelectorAll(sel) { return sel === "[data-view-panel]" ? panels : []; },
  addEventListener(type, fn) { (documentListeners[type] = documentListeners[type] || []).push(fn); },
  dispatch(type, ev) { (documentListeners[type] || []).forEach((fn) => fn(ev || {})); }
};

ids.filter((id) => id.indexOf("tpl-") === 0).forEach((id) => registry.set(id, templateNode));

global.document = document;
global.location = { hash: "" };
global.HYENOTE_DATA = require(path.join(ROOT, "data", "events.js"));
require(path.join(ROOT, "app.js"));

const grid = registry.get("eventGrid");
const tabs = registry.get("tabs");
const countEl = registry.get("resultCount");
const emptyEl = registry.get("emptyState");
const search = registry.get("search");
const sort = registry.get("sort");
const toggle = registry.get("toggleExpired");
const modal = registry.get("modal");
const modalTitle = registry.get("modalTitle");
const modalBody = registry.get("modalBody");
const statTotal = registry.get("statTotal");
const statSoon = registry.get("statSoon");
const statItems = registry.get("statItems");
const affiliateBody = registry.get("affiliateBody");
const affiliateGrid = registry.get("affiliateBody");

function clickView(view) {
  viewTabs.dispatch("click", {
    target: {
      closest(sel) {
        if (sel === ".view-tab") {
          return viewButtons.find((b) => b.getAttribute("data-view") === view);
        }
        return null;
      }
    },
    preventDefault() {}
  });
}

function clickTab(cat) {
  tabs.dispatch("click", {
    target: {
      closest(sel) {
        if (sel === ".tab") {
          return { getAttribute: (k) => (k === "data-cat" ? cat : null) };
        }
        return null;
      }
    },
    preventDefault() {}
  });
}

function clickDocument(attr, value) {
  document.dispatch("click", {
    target: {
      closest(sel) {
        if (sel === "[" + attr + "]") {
          return { getAttribute: (k) => (k === attr ? value : null) };
        }
        return null;
      }
    },
    preventDefault() {}
  });
}

function cards() {
  return (grid.innerHTML.match(/<article class="card /g) || []).length;
}
function affCards() {
  return (affiliateBody.innerHTML.match(/<article class="aff-card"/g) || []).length;
}

console.log("— 최초 렌더 —");
t("통계: 전체 38건", () => assert.strictEqual(statTotal.textContent, "38"));
t("통계: 육아템 13종", () => assert.strictEqual(statItems.textContent, "13"));
t("통계: 3일 내 마감 13건", () => assert.strictEqual(statSoon.textContent, "13"));
t("카드 38장 렌더", () => assert.strictEqual(cards(), 38));
t("빈 상태 숨김", () => assert.strictEqual(emptyEl.hidden, true));
t("카테고리 탭 5개 렌더", () => assert.strictEqual((tabs.innerHTML.match(/role="tab"/g) || []).length, 5));
t("전체 탭이 활성", () => assert.ok(tabs.innerHTML.indexOf('aria-selected="true">전체') !== -1));
t("결과 문구", () => assert.ok(/38개 표시 중 · 마감 임박순/.test(countEl.textContent), countEl.textContent));
t("기본 보기는 무료혜택", () => {
  assert.strictEqual(registry.get("view-events").hidden, false);
  assert.strictEqual(registry.get("view-babyitems").hidden, true);
  assert.strictEqual(registry.get("view-picks").hidden, true);
});
t("카드에 새 창 링크(rel=noopener)", () => {
  const anchors = grid.innerHTML.match(/<a class="go"[^>]*>/g) || [];
  assert.strictEqual(anchors.length, 38);
  anchors.forEach((a) => assert.ok(a.indexOf('rel="noopener noreferrer"') !== -1, a));
});
t("카드 38장 모두 대상 조건 또는 조건 details", () => {
  const details = grid.innerHTML.match(/<details class="card-more">/g) || [];
  assert.strictEqual(details.length, 38);
});
t("공유 정보 배지 11건", () => {
  assert.strictEqual((grid.innerHTML.match(/<span class="flag">공유 정보<\/span>/g) || []).length, 11);
});
t("히어로 이미지 마크업", () => {
  assert.ok(/<img[^>]+src="assets\/hero\.webp"[^>]*alt="[^"]+"/.test(HTML));
});
t("og:image 절대 URL", () => {
  assert.ok(/property="og:image"\s+content="https:\/\/arin-papa\.github\.io\/assets\/hero-og\.jpg"/.test(HTML));
});

console.log("— 카테고리 탭 —");
t("설문 탭 → 27장", () => {
  clickTab("survey");
  assert.strictEqual(cards(), 27);
  assert.ok(countEl.textContent.indexOf("설문·기프티콘") === 0, countEl.textContent);
});
t("육아 탭 → 2장", () => {
  clickTab("baby");
  assert.strictEqual(cards(), 2);
});
t("배송형 탭 → 6장", () => {
  clickTab("delivery");
  assert.strictEqual(cards(), 6);
});
t("공모전 탭 → 3장", () => {
  clickTab("contest");
  assert.strictEqual(cards(), 3);
});
t("전체로 복귀 → 38장", () => {
  clickTab("all");
  assert.strictEqual(cards(), 38);
});

console.log("— 보기 탭 —");
t("육아템 비교 탭 → 패널 전환", () => {
  clickView("babyitems");
  assert.strictEqual(registry.get("view-babyitems").hidden, false);
  assert.strictEqual(registry.get("view-events").hidden, true);
  assert.strictEqual(viewButtons[1].getAttribute("aria-selected"), "true");
});
t("육아템 13종 카드 렌더", () => assert.strictEqual(affCards(), 13));
t("육아템 탭 결과 문구", () => assert.ok(/13종 표시 중/.test(countEl.textContent), countEl.textContent));
t("추천 쇼핑몰 탭 → 패널 전환", () => {
  clickView("picks");
  assert.strictEqual(registry.get("view-picks").hidden, false);
  assert.strictEqual(registry.get("view-babyitems").hidden, true);
});
t("무료혜택 탭 복귀", () => {
  clickView("events");
  assert.strictEqual(registry.get("view-events").hidden, false);
  assert.ok(/38개 표시 중/.test(countEl.textContent), countEl.textContent);
});

console.log("— 검색 · 정렬 · 빈 상태 —");
search.value = "가습기";
search.dispatch("input", {});

setTimeout(() => {
  t("검색 디바운스 적용 후 1장", () => {
    assert.strictEqual(cards(), 1);
    assert.ok(grid.innerHTML.indexOf("스텐 가열식 가습기") !== -1);
  });

  t("검색 결과 없음 → 빈 상태 표시", () => {
    search.value = "존재하지않는키워드";
    search.dispatch("input", {});
  });

  setTimeout(() => {
    t("빈 상태 노출 · 카드 0장", () => {
      assert.strictEqual(cards(), 0);
      assert.strictEqual(emptyEl.hidden, false);
    });

    t("검색어 초기화 → 38장 복귀", () => {
      search.value = "";
      search.dispatch("input", {});
    });

    setTimeout(() => {
      t("초기화 확인", () => assert.strictEqual(cards(), 38));

      t("최신순 정렬 → 첫 카드가 11/17 등록", () => {
        sort.value = "latest";
        sort.dispatch("change", {});
        const first = (grid.innerHTML.match(/data-id="([^"]+)"/) || [])[1];
        assert.strictEqual(first, "delivery-minong");
      });

      t("마감 임박순 복귀", () => {
        sort.value = "deadline";
        sort.dispatch("change", {});
        const first = (grid.innerHTML.match(/data-id="([^"]+)"/) || [])[1];
        assert.strictEqual(first, "delivery-minong");
      });

      t("마감 포함 보기 토글", () => {
        toggle.dispatch("click", {});
        assert.strictEqual(toggle.getAttribute("aria-pressed"), "true");
        assert.ok(toggle.textContent.indexOf("숨기기") !== -1, toggle.textContent);
      });

      t("다시 끄기", () => {
        toggle.dispatch("click", {});
        assert.strictEqual(toggle.getAttribute("aria-pressed"), "false");
      });

      console.log("— 육아템 검색 —");
      t("육아템 탭에서 '물티슈' 검색 → 1종", () => {
        clickView("babyitems");
        search.value = "물티슈";
        search.dispatch("input", {});
      });

      setTimeout(() => {
        t("육아템 검색 결과 1종", () => {
          assert.strictEqual(affCards(), 1);
          assert.ok(/1종 표시 중/.test(countEl.textContent), countEl.textContent);
        });

        t("검색어 비우면 13종 복귀", () => {
          search.value = "";
          search.dispatch("input", {});
        });

        setTimeout(() => {
          t("13종 복귀 확인", () => assert.strictEqual(affCards(), 13));

          t("육아템 카드에 네이버 버튼 13개 · 쿠팡 5개", () => {
            const body = affiliateBody.innerHTML;
            assert.strictEqual((body.match(/>네이버 </g) || []).length, 13);
            assert.strictEqual((body.match(/>쿠팡 </g) || []).length, 5);
            assert.strictEqual((body.match(/rel="sponsored noopener noreferrer"/g) || []).length, 18);
          });

          t("육아템 썸네일 13장 (lazy·alt·width/height)", () => {
            const body = affiliateBody.innerHTML;
            const thumbs = body.match(/<img class="aff-thumb"[^>]*>/g) || [];
            assert.strictEqual(thumbs.length, 13);
            thumbs.forEach((img) => {
              assert.ok(img.indexOf('loading="lazy"') !== -1, img);
              assert.ok(img.indexOf('decoding="async"') !== -1, img);
              assert.ok(/alt="[^"]+"/.test(img), img);
              assert.ok(img.indexOf('width="96"') !== -1 && img.indexOf('height="96"') !== -1, img);
            });
          });

          t("육아템 13종 모두 가격 표기", () => {
            const body = affiliateBody.innerHTML;
            assert.strictEqual((body.match(/class="aff-price"/g) || []).length, 13);
          });

          console.log("— 안내 모달 —");
          t("모달 열기", () => {
            clickDocument("data-modal", "guide");
            assert.strictEqual(modal.hidden, false);
            assert.strictEqual(modalTitle.textContent, "사이트 안내");
            assert.strictEqual(modalBody.children.length, 1);
            assert.ok(document.body.classList.contains("modal-open"));
            assert.strictEqual(modalCloseBtn.focused, true);
          });

          t("ESC 로 닫기", () => {
            document.dispatch("keydown", { key: "Escape" });
            assert.strictEqual(modal.hidden, true);
            assert.ok(!document.body.classList.contains("modal-open"));
          });

          t("다른 안내 문서도 열린다 (데이터 출처)", () => {
            clickDocument("data-modal", "sources");
            assert.strictEqual(modalTitle.textContent, "데이터 출처·면책");
            document.dispatch("keydown", { key: "Escape" });
          });

          t("배경 클릭으로 닫기", () => {
            clickDocument("data-modal", "about");
            assert.strictEqual(modal.hidden, false);
            clickDocument("data-close", "backdrop");
            assert.strictEqual(modal.hidden, true);
          });

          t("공유/애드픽 고지 문구 유지", () => {
            assert.ok(HTML.indexOf("이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.") !== -1);
            assert.ok(HTML.indexOf("이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.") !== -1);
            assert.ok(HTML.indexOf("저는 위 상품·서비스를 소개하면서 애드픽으로부터 수수료를 받습니다.") !== -1);
          });

          t("추천 쇼핑몰 애드픽 링크 3개 · sponsored + 새 창", () => {
            const picks = HTML.slice(HTML.indexOf('id="view-picks"'), HTML.indexOf('id="faq"'));
            const anchors = picks.split("<a ").slice(1).map((s) => s.slice(0, s.indexOf(">") + 1));
            const urls = ["https://bitl.bz/r22LhM", "https://deg.kr/521f142", "https://bitl.bz/tJc2fZ"];
            urls.forEach((url) => {
              const tag = anchors.filter((a) => a.indexOf(url) !== -1)[0];
              assert.ok(tag, url + " 링크 없음");
              assert.ok(tag.indexOf('rel="sponsored noopener noreferrer"') !== -1, tag);
              assert.ok(tag.indexOf('target="_blank"') !== -1, tag);
            });
          });

          console.log("");
          if (fails) {
            console.log(`실패 ${fails}건 / 통과 ${passes}건`);
            process.exit(1);
          }
          console.log(`DOM 테스트 통과 (${passes}건)`);
        }, 200);
      }, 200);
    }, 200);
  }, 200);
}, 200);
