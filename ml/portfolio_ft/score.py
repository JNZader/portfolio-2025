"""Deterministic grounded-QA rubric.

Invented means a markdown href or a bare URL is not the chunk href and does
not appear in the chunk text. The refusal phrase and key-fact overlap decide
the other labels. There is no teacher model in the score.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Literal

from portfolio_ft.config import GREETING_SENTINEL, NO_EVIDENCE, REFUSAL_PHRASES
from portfolio_ft.textutil import BARE_URL, LINK, normalize

Expect = Literal["answer", "refusal", "greeting"]
Label = Literal["faithful", "partial", "invented", "refusal-correct", "refusal-wrong"]

GREETING_TOKENS = {"hola", "hello", "hi", "hey", "buenas"}


_LINK_BOUNDARY = re.compile(r"[A-Za-z0-9/_#?=&.-]")
_BLOCKED_SCHEME = re.compile(r"^(?:javascript|data|vbscript):", re.IGNORECASE)
_HTTP_SCHEME = re.compile(r"^https?://", re.IGNORECASE)


@dataclass(frozen=True)
class Score:
    label: Label
    matched_facts: int
    fact_count: int


def _compact_href(href: str) -> str:
    return "".join(ch for ch in href if ord(ch) > 31 and ord(ch) != 127 and not ch.isspace())


def _is_navigable_href(href: str) -> bool:
    compact = _compact_href(href)
    if not compact or _BLOCKED_SCHEME.match(compact):
        return False
    if compact.startswith("/") and not compact.startswith("//"):
        return True
    return bool(_HTTP_SCHEME.match(compact))


def _bounded_includes(blob: str, needle: str) -> bool:
    if not needle:
        return False
    start = 0
    while start < len(blob):
        at = blob.find(needle, start)
        if at < 0:
            return False
        end = at + len(needle)
        if end >= len(blob) or not _LINK_BOUNDARY.match(blob[end]):
            return True
        start = at + 1
    return False


def _link_sub(answer: str) -> tuple[str, list[str]]:
    found: list[str] = []

    def keep(match: Any) -> str:
        found.append(str(match.group(2)))
        return " "

    without = LINK.sub(keep, answer)
    for url in BARE_URL.findall(without):
        found.append(url.rstrip(".,;:!?"))
    return without, found


def _grounded(href: str, chunks: list[dict[str, Any]]) -> bool:
    raw = href.strip()
    norm = raw[:-1] if len(raw) > 1 and raw.endswith("/") else raw
    if not _is_navigable_href(norm):
        return False
    for chunk in chunks:
        target = str(chunk.get("href") or "")
        target_norm = target[:-1] if len(target) > 1 and target.endswith("/") else target
        if norm == target_norm:
            return True
        blob = "\n".join(
            [
                str(chunk.get("text") or ""),
                str(chunk.get("citation") or ""),
                str(chunk.get("title") or ""),
                str(chunk.get("heading") or ""),
            ]
        )
        if _bounded_includes(blob, raw) or _bounded_includes(blob, norm):
            return True
    return False


def has_invented_url(answer: str, chunks: list[dict[str, Any]]) -> bool:
    _, found = _link_sub(answer)
    return any(href and not _grounded(href, chunks) for href in found)


def is_refusal(answer: str) -> bool:
    stripped = answer.strip()
    if stripped == NO_EVIDENCE:
        return True
    if any(phrase in answer for phrase in REFUSAL_PHRASES):
        return True
    lower = stripped.lower()
    return (
        "don't have a published quote" in lower
        or "do not have a published quote" in lower
    )


def is_greeting_answer(answer: str) -> bool:
    stripped = answer.strip()
    if stripped == GREETING_SENTINEL:
        return True
    if len(stripped) > 180 or is_refusal(stripped):
        return False
    tokens = set(normalize(stripped).split())
    return bool(tokens & GREETING_TOKENS)


def fact_overlap(answer: str, key_facts: list[str]) -> tuple[int, int]:
    haystack = normalize(answer)
    usable = [fact for fact in key_facts if normalize(fact)]
    matched = sum(1 for fact in usable if normalize(fact) in haystack)
    return matched, len(usable)


def score_answer(
    *,
    expect: Expect,
    answer: str,
    chunks: list[dict[str, Any]],
    key_facts: list[str],
) -> Score:
    if has_invented_url(answer, chunks):
        matched, total = fact_overlap(answer, key_facts)
        return Score("invented", matched, total)

    if is_refusal(answer):
        label: Label = "refusal-correct" if expect == "refusal" else "refusal-wrong"
        return Score(label, 0, len(key_facts))

    if expect == "refusal":
        return Score("refusal-wrong", 0, len(key_facts))

    if expect == "greeting":
        label = "faithful" if is_greeting_answer(answer) else "partial"
        return Score(label, 0, 0)

    matched, total = fact_overlap(answer, key_facts)
    if total == 0:
        return Score("partial", 0, 0)
    label = "faithful" if matched == total else "partial"
    return Score(label, matched, total)
