/* data/events.js 를 고친 뒤 index.html 의 <noscript> 목록을 다시 만듭니다.
 * 사용: <node> site/tools/make-noscript.js
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const DATA = require(path.join(ROOT, "data", "events.js"));
const API = require(path.join(ROOT, "app.js"));
const now = new Date();

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const list = API.filterAndSort(DATA.events, { now });
const rows = list
  .map((e) => {
    return (
      '        <li><span class="nojs-cat">' + esc(API.categoryLabel(e.cat)) + "</span> " +
      '<a href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer">' + esc(e.title) + "</a>" +
      ' <span class="nojs-meta">' + esc(e.host) + " · 마감 " + esc(API.formatDeadline(e.deadline, now)) + "</span></li>"
    );
  })
  .join("\n");

const block =
  '        <noscript>\n      <div class="nojs">\n' +
  '        <p class="nojs-title">자바스크립트를 끄고 보시는 경우 — ' + DATA.updatedAt + " 기준 마감 전 목록</p>\n" +
  "        <ul>\n" + rows + "\n        </ul>\n      </div>\n    </noscript>";

const file = path.join(ROOT, "index.html");
const html = fs.readFileSync(file, "utf8");
if (!/^[ \t]*<noscript>[\s\S]*?<\/noscript>/m.test(html)) {
  console.error("index.html 에 <noscript> 블록이 없습니다.");
  process.exit(1);
}
fs.writeFileSync(file, html.replace(/^[ \t]*<noscript>[\s\S]*?<\/noscript>/m, block), "utf8");
console.log("<noscript> 목록 갱신 완료 · " + list.length + "건");
