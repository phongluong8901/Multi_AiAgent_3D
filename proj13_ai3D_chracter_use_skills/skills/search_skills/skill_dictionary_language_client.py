"""Dictionary, Phonetics (IPA), Related Words, and Language Translation Client."""

from __future__ import annotations

from typing import Any, Dict, List
from urllib.parse import quote, quote_plus

import httpx


class DictionaryLanguageClient:
    """Lookup English definitions/IPA, synonyms/rhymes (Datamuse), and translate via MyMemory."""

    def __init__(self) -> None:
        self.headers = {
            "User-Agent": "DuckAiDictionary/1.0",
            "Accept": "application/json",
        }

    def _get_json(self, url: str) -> Any:
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = client.get(url, headers=self.headers)
        except Exception as exc:
            raise RuntimeError(f"Network error requesting {url}: {exc}") from exc
        if resp.status_code == 404:
            return None
        if resp.status_code != 200:
            raise RuntimeError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        return resp.json()

    def lookup_word(self, word: str = "serendipity") -> Dict[str, Any]:
        """Lookup word definitions, IPA phonetics, audio pronunciation URL, and examples."""
        w = (word or "").strip()
        if not w:
            return {"ok": False, "error": "Word cannot be empty."}
        url = f"https://api.dictionaryapi.dev/api/v2/entries/en/{quote(w)}"
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "FreeDictionaryAPI", "error": str(exc)}

        if not data or not isinstance(data, list):
            return {
                "ok": False,
                "source": "FreeDictionaryAPI",
                "error": f"No dictionary entry found for {w!r}.",
            }

        entry = data[0]
        phonetic_text = entry.get("phonetic") or ""
        audio_url = ""
        for ph in entry.get("phonetics") or []:
            if not phonetic_text and ph.get("text"):
                phonetic_text = ph["text"]
            if not audio_url and ph.get("audio"):
                audio_url = ph["audio"]

        meanings: List[Dict[str, Any]] = []
        synonyms_all: List[str] = []
        antonyms_all: List[str] = []
        for m in entry.get("meanings") or []:
            pos = m.get("partOfSpeech") or ""
            defs: List[Dict[str, Any]] = []
            for d in (m.get("definitions") or [])[:4]:
                defs.append(
                    {
                        "definition": d.get("definition") or "",
                        "example": d.get("example") or "",
                    }
                )
            for syn in m.get("synonyms") or []:
                if syn not in synonyms_all:
                    synonyms_all.append(syn)
            for ant in m.get("antonyms") or []:
                if ant not in antonyms_all:
                    antonyms_all.append(ant)
            meanings.append(
                {
                    "part_of_speech": pos,
                    "definitions": defs,
                }
            )

        return {
            "ok": True,
            "source": "FreeDictionaryAPI",
            "word": entry.get("word") or w,
            "phonetic": phonetic_text,
            "audio_url": audio_url,
            "meanings": meanings,
            "synonyms": synonyms_all[:15],
            "antonyms": antonyms_all[:15],
        }

    def find_related_words(
        self, word: str = "innovation", relation: str = "synonyms", limit: int = 15
    ) -> Dict[str, Any]:
        """Find synonyms, antonyms, rhymes, or semantically similar words via Datamuse API."""
        w = (word or "").strip()
        if not w:
            return {"ok": False, "error": "Word cannot be empty.", "words": []}
        rel_map = {
            "synonyms": "rel_syn",
            "antonyms": "rel_ant",
            "rhymes": "rel_rhy",
            "means_like": "ml",
            "sounds_like": "sl",
        }
        rel_key = (relation or "synonyms").strip().lower()
        param = rel_map.get(rel_key, "rel_syn")
        lim = max(1, min(int(limit or 15), 30))
        url = f"https://api.datamuse.com/words?{param}={quote_plus(w)}&max={lim}"
        try:
            rows = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "Datamuse", "error": str(exc), "words": []}

        words = [
            {
                "word": r.get("word") or "",
                "score": r.get("score") or 0,
                "num_syllables": r.get("numSyllables"),
            }
            for r in (rows if isinstance(rows, list) else [])
            if r.get("word")
        ]
        return {
            "ok": True,
            "source": "Datamuse",
            "query": w,
            "relation": rel_key,
            "count": len(words),
            "words": words,
        }

    def translate_text(
        self, text: str = "Hello world", source_lang: str = "en", target_lang: str = "vi"
    ) -> Dict[str, Any]:
        """Translate short phrases between languages via MyMemory public translation API."""
        clean_text = (text or "").strip()
        if not clean_text:
            return {"ok": False, "error": "Text to translate cannot be empty."}
        src = (source_lang or "en").strip().lower()
        tgt = (target_lang or "vi").strip().lower()
        if src == tgt:
            return {
                "ok": True,
                "source": "identity",
                "source_lang": src,
                "target_lang": tgt,
                "original_text": clean_text,
                "translated_text": clean_text,
            }
        url = (
            f"https://api.mymemory.translated.net/get?q={quote_plus(clean_text[:500])}"
            f"&langpair={quote_plus(src)}|{quote_plus(tgt)}"
        )
        try:
            data = self._get_json(url)
        except Exception as exc:
            return {"ok": False, "source": "MyMemory", "error": str(exc)}

        if not isinstance(data, dict) or "responseData" not in data:
            return {"ok": False, "source": "MyMemory", "error": "Invalid translation response."}

        rd = data.get("responseData") or {}
        translated = (rd.get("translatedText") or "").strip()
        matches = [
            {
                "segment": m.get("segment") or "",
                "translation": m.get("translation") or "",
                "quality": m.get("quality"),
            }
            for m in (data.get("matches") or [])[:4]
        ]
        return {
            "ok": True,
            "source": "MyMemory",
            "source_lang": src,
            "target_lang": tgt,
            "original_text": clean_text,
            "translated_text": translated,
            "matches": matches,
        }
