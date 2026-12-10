#!/usr/bin/env python3
"""data/events.js 를 고친 뒤 index.html 의 <noscript> 목록을 다시 만듭니다.

node 가 없는 환경에서 make-noscript.js 와 같은 결과를 내도록 dukpy 로
app.js 의 filterAndSort / categoryLabel / formatDeadline 을 그대로 실행합니다.

사용: python3 site/tools/make_noscript.py
"""
import json
import re
from pathlib import Path

import dukpy

ROOT = Path(__file__).resolve().parents[1]

jscode = "\n".join([
    (ROOT / "data" / "events.js").read_text(encoding="utf-8"),
    (ROOT / "app.js").read_text(encoding="utf-8"),
])
harness = """
var now = new Date();
var D = HYENOTE_DATA;
var A = HYENOTE_API;
var list = A.filterAndSort(D.events, { now: now });
JSON.stringify({
  updatedAt: D.updatedAt,
  rows: list.map(function (e) {
    return {
      cat: A.categoryLabel(e.cat),
      url: e.url,
      title: e.title,
      host: e.host,
      deadline: A.formatDeadline(e.deadline, now)
    };
  })
});
"""
payload = json.loads(dukpy.evaljs(jscode + "\n" + harness))


def esc(s):
    return (str(s)
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace('"', "&quot;")
            .replace("'", "&#39;"))


rows = "\n".join(
    '        <li><span class="nojs-cat">' + esc(r["cat"]) + "</span> "
    '<a href="' + esc(r["url"]) + '" target="_blank" rel="noopener noreferrer">' + esc(r["title"]) + "</a>"
    ' <span class="nojs-meta">' + esc(r["host"]) + " · 마감 " + esc(r["deadline"]) + "</span></li>"
    for r in payload["rows"]
)

block = (
    "        <noscript>\n"
    '      <div class="nojs">\n'
    '        <p class="nojs-title">자바스크립트를 끄고 보시는 경우 — ' + payload["updatedAt"] + " 기준 마감 전 목록</p>\n"
    "        <ul>\n" + rows + "\n        </ul>\n"
    "      </div>\n"
    "    </noscript>"
)

path = ROOT / "index.html"
html = path.read_text(encoding="utf-8")
if not re.search(r"^[ \t]*<noscript>[\s\S]*?</noscript>", html, flags=re.M):
    raise SystemExit("index.html 에 <noscript> 블록이 없습니다.")
html = re.sub(r"^[ \t]*<noscript>[\s\S]*?</noscript>", lambda _m: block, html, count=1, flags=re.M)
path.write_text(html, encoding="utf-8")
print("<noscript> 목록 갱신 완료 · %d건" % len(payload["rows"]))
