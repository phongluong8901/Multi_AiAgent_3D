import re
import xml.etree.ElementTree as ET
from urllib.parse import quote_plus
import requests
from research_tools import UA


def _rss(url: str, limit: int = 10) -> list[dict]:
    r = requests.get(url, headers=UA, timeout=15)
    r.raise_for_status()
    root = ET.fromstring(r.text)
    out = [
        {"title": (it.findtext("title") or "").strip(), "link": (it.findtext("link") or "").strip(), "pubDate": (it.findtext("pubDate") or "").strip()}
        for it in root.findall(".//item")[: max(1, min(limit, 25))]
    ]
    if not out:
        ns = {"a": "http://www.w3.org/2005/Atom"}
        for e in root.findall(".//a:entry", ns)[: max(1, min(limit, 25))]:
            lk = e.find("a:link", ns)
            out.append({"title": (e.findtext("a:title", "", ns) or "").strip(), "link": lk.attrib.get("href", "") if lk is not None else "", "pubDate": (e.findtext("a:updated", "", ns) or "").strip()})
    return out


def register_news_culture_tools(mcp):
    @mcp.tool()
    def res_vn_cafef_news(limit: int = 10) -> list[dict]:
        """Doc tin tai chinh - chung khoan moi nhat tu CafeF RSS."""
        return _rss("https://cafef.vn/thi-truong-chung-khoan.rss", limit)

    @mcp.tool()
    def res_vn_vietnamnet_news(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe moi nhat tu VietNamNet RSS."""
        return _rss("https://vietnamnet.vn/rss/thong-tin-truyen-thong.rss", limit)

    @mcp.tool()
    def res_vn_genk_news(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe moi nhat tu GenK RSS."""
        return _rss("https://genk.vn/rss/home.rss", limit)

    @mcp.tool()
    def res_vn_tinhte_rss(limit: int = 10) -> list[dict]:
        """Doc bai viet cong nghe moi nhat tu TinhTe RSS."""
        return _rss("https://tinhte.vn/rss", limit)

    @mcp.tool()
    def res_guardian_tech_rss(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe tu The Guardian RSS."""
        return _rss("https://www.theguardian.com/uk/technology/rss", limit)

    @mcp.tool()
    def res_engadget_rss(limit: int = 10) -> list[dict]:
        """Doc tin thiet bi va cong nghe tu Engadget RSS."""
        return _rss("https://www.engadget.com/rss.xml", limit)

    @mcp.tool()
    def res_zdnet_rss(limit: int = 10) -> list[dict]:
        """Doc tin cong nghe doanh nghiep tu ZDNET RSS."""
        return _rss("https://www.zdnet.com/news/rss.xml", limit)

    @mcp.tool()
    def res_krebsonsecurity_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc an ninh mang tu Krebs on Security RSS."""
        return _rss("https://krebsonsecurity.com/feed/", limit)

    @mcp.tool()
    def res_bleepingcomputer_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc bao mat va cong nghe tu BleepingComputer RSS."""
        return _rss("https://www.bleepingcomputer.com/feed/", limit)

    @mcp.tool()
    def res_thehackernews_rss(limit: int = 10) -> list[dict]:
        """Doc tin tuc an ninh mang quoc te tu The Hacker News RSS."""
        return _rss("https://feeds.feedburner.com/TheHackersNews", limit)

    @mcp.tool()
    def res_openai_blog_rss(limit: int = 10) -> list[dict]:
        """Doc bai viet moi nhat tu OpenAI News RSS."""
        return _rss("https://openai.com/news/rss.xml", limit)

    @mcp.tool()
    def res_google_ai_blog_rss(limit: int = 10) -> list[dict]:
        """Doc bai viet nghien cuu AI moi nhat tu Google Research Blog RSS."""
        return _rss("https://research.google/blog/rss/", limit)

    @mcp.tool()
    def res_huggingface_blog_rss(limit: int = 10) -> list[dict]:
        """Doc bai viet AI ma nguon mo tu Hugging Face Blog RSS."""
        return _rss("https://huggingface.co/blog/feed.xml", limit)

    @mcp.tool()
    def res_python_insider_rss(limit: int = 10) -> list[dict]:
        """Doc thong bao phien ban Python chinh thuc tu Python Insider RSS."""
        return _rss("https://blog.python.org/feeds/posts/default?alt=rss", limit)

    @mcp.tool()
    def res_rust_blog_rss(limit: int = 10) -> list[dict]:
        """Doc thong bao chinh thuc tu Rust Programming Language Blog RSS."""
        return _rss("https://blog.rust-lang.org/feed.xml", limit)

    @mcp.tool()
    def res_openlibrary_isbn_lookup(isbn: str) -> dict:
        """Tra cuu thong tin sach chinh xac theo ma ISBN tren OpenLibrary."""
        clean = re.sub(r"[^0-9Xx]", "", isbn)
        r = requests.get(f"https://openlibrary.org/isbn/{clean}.json", headers=UA, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"isbn": clean, "title": d.get("title"), "publish_date": d.get("publish_date"), "number_of_pages": d.get("number_of_pages"), "publishers": d.get("publishers", [])}

    @mcp.tool()
    def res_openlibrary_subject_books(subject: str = "artificial_intelligence", limit: int = 10) -> list[dict]:
        """Tim sach theo chu de (subject) tren OpenLibrary."""
        r = requests.get(f"https://openlibrary.org/subjects/{quote_plus(subject.strip().lower())}.json", params={"limit": max(1, min(limit, 20))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": w.get("title"), "first_publish_year": w.get("first_publish_year"), "authors": [a.get("name") for a in w.get("authors", [])[:3]]} for w in r.json().get("works", [])]

    @mcp.tool()
    def res_crossref_search_works(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem bai bao khoa hoc theo tu khoa tren CrossRef."""
        r = requests.get("https://api.crossref.org/works", params={"query": query, "rows": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"doi": x.get("DOI"), "title": (x.get("title") or [""])[0], "publisher": x.get("publisher"), "cited": x.get("is-referenced-by-count", 0)} for x in r.json().get("message", {}).get("items", [])]

    @mcp.tool()
    def res_arxiv_paper_by_id(arxiv_id: str) -> dict:
        """Lay chi tiet 1 bai bao arXiv theo ma ID (VD: '1706.03762')."""
        r = requests.get("http://export.arxiv.org/api/query", params={"id_list": arxiv_id.strip()}, headers=UA, timeout=15)
        r.raise_for_status()
        root = ET.fromstring(r.text)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        entry = root.find("a:entry", ns)
        if entry is None:
            return {"id": arxiv_id, "found": False}
        authors = [a.findtext("a:name", "", ns) for a in entry.findall("a:author", ns)]
        return {
            "id": arxiv_id,
            "title": (entry.findtext("a:title", "", ns) or "").strip().replace("\n", " "),
            "authors": authors[:10],
            "published": (entry.findtext("a:published", "", ns) or "")[:10],
            "summary": (entry.findtext("a:summary", "", ns) or "").strip().replace("\n", " ")[:1500],
        }

    @mcp.tool()
    def res_wikipedia_search_images(title: str, lang: str = "en", limit: int = 10) -> list[str]:
        """Liet ke ten cac file hinh anh co trong mot bai viet Wikipedia."""
        r = requests.get(f"https://{lang}.wikipedia.org/w/api.php", params={"action": "query", "titles": title, "prop": "images", "imlimit": max(1, min(limit, 30)), "format": "json"}, headers=UA, timeout=15)
        r.raise_for_status()
        for p in r.json().get("query", {}).get("pages", {}).values():
            return [im.get("title", "") for im in p.get("images", [])]
        return []

    @mcp.tool()
    def res_datamuse_antonyms(word: str, limit: int = 12) -> list[str]:
        """Tim tu trai nghia tieng Anh qua Datamuse API."""
        r = requests.get("https://api.datamuse.com/words", params={"rel_ant": word.strip(), "max": max(1, min(limit, 25))}, timeout=12)
        r.raise_for_status()
        return [x.get("word", "") for x in r.json()]

    @mcp.tool()
    def res_datamuse_spelled_like(pattern: str, limit: int = 12) -> list[str]:
        """Tim tu tieng Anh co cach viet gan giong (ho tro wildcard ?, *) qua Datamuse API."""
        r = requests.get("https://api.datamuse.com/words", params={"sp": pattern.strip(), "max": max(1, min(limit, 25))}, timeout=12)
        r.raise_for_status()
        return [x.get("word", "") for x in r.json()]

    @mcp.tool()
    def res_datamuse_sounds_like(word: str, limit: int = 12) -> list[str]:
        """Tim tu tieng Anh phat am gan giong qua Datamuse API."""
        r = requests.get("https://api.datamuse.com/words", params={"sl": word.strip(), "max": max(1, min(limit, 25))}, timeout=12)
        r.raise_for_status()
        return [x.get("word", "") for x in r.json()]

    @mcp.tool()
    def res_word_and_char_stats(text: str) -> dict:
        """Thong ke chi tiet van ban: so tu, ky tu (co/khong khoang trang), so dong, so doan, do dai tu trung binh."""
        words = re.findall(r"\S+", text)
        lines = text.splitlines()
        paras = [p for p in re.split(r"\n\s*\n", text) if p.strip()]
        avg_w = round(sum(len(w) for w in words) / len(words), 2) if words else 0.0
        return {"words": len(words), "chars_with_spaces": len(text), "chars_no_spaces": len(re.sub(r"\s+", "", text)), "lines": len(lines), "paragraphs": len(paras), "avg_word_len": avg_w}

    @mcp.tool()
    def res_markdown_toc_generator(markdown_text: str) -> str:
        """Tu dong tao Muc luc (Table of Contents) cho mot tai lieu Markdown tu cac tieu de #..###."""
        toc = []
        for m in re.finditer(r"^(#{1,4})\s+(.*)$", markdown_text, re.M):
            lvl = len(m.group(1))
            title = m.group(2).strip()
            anchor = re.sub(r"[^a-z0-9\- ]", "", title.lower()).replace(" ", "-")
            toc.append("  " * (lvl - 1) + f"- [{title}](#{anchor})")
        return "\n".join(toc)
