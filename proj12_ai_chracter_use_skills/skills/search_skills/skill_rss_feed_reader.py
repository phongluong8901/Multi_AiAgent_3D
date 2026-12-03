import re
import httpx
from xml.etree import ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime


def _strip_html(raw: str, max_len: int = 220) -> str:
    if not raw:
        return ""
    clean = re.sub(r"<[^>]+>", " ", str(raw))
    clean = re.sub(r"\s+", " ", clean).strip()
    if len(clean) > max_len:
        return clean[: max_len - 3].rstrip() + "..."
    return clean


def _parse_rss_datetime(val):
    if not val:
        return None
    if isinstance(val, datetime):
        dt = val if val.tzinfo else val.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S %z")
    s = str(val).strip()
    try:
        dt = parsedate_to_datetime(s)
        dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S %z")
    except Exception:
        pass
    for fmt in (
        "%a, %d %b %Y %H:%M:%S %z",
        "%a, %d %b %Y %H:%M:%S %Z",
        "%a, %d %b %Y %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S%z",
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%d %H:%M:%S",
    ):
        try:
            dt = datetime.strptime(s, fmt)
            dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S %z")
        except Exception:
            continue
    return s


class RSSFeedReaderClient:
    def __init__(self, base_url: str = "https://vnexpress.net/rss/tin-moi-nhat.rss"):
        self.base_url = base_url

    def get_latest_articles(self, limit: int = 5, feed_url: str = ""):
        target_url = (feed_url or self.base_url or "https://vnexpress.net/rss/tin-moi-nhat.rss").strip()
        lim = max(1, min(int(limit or 5), 30))
        response = httpx.get(
            target_url,
            timeout=15.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"},
        )
        if response.status_code != 200:
            if response.headers.get("Content-Type", "").startswith("text/html"):
                raise RuntimeError(f"Failed to fetch RSS feed: HTTP {response.status_code}, HTML response received")
            raise RuntimeError(f"Failed to fetch RSS feed: HTTP {response.status_code}, {response.text[:200]}")

        try:
            root = ET.fromstring(response.content)
            articles = []

            rss_items = root.findall(".//item")
            if rss_items:
                for item in rss_items[:lim]:
                    title_el = item.find("title")
                    link_el = item.find("link")
                    author_el = item.find("author")
                    pub_el = item.find("pubDate")
                    desc_el = item.find("description")

                    published_time = _parse_rss_datetime(pub_el.text) if pub_el is not None and pub_el.text else None
                    articles.append({
                        "title": title_el.text.strip() if title_el is not None and title_el.text else None,
                        "link": link_el.text.strip() if link_el is not None and link_el.text else None,
                        "author": author_el.text.strip() if author_el is not None and author_el.text else None,
                        "published_time": published_time,
                        "summary": _strip_html(desc_el.text if desc_el is not None else ""),
                    })
                return articles

            # Atom feed support (<entry> with or without XML namespace)
            atom_entries = [el for el in root.iter() if el.tag.endswith("}entry") or el.tag == "entry"]
            for entry in atom_entries[:lim]:
                def _find_child(names):
                    for ch in entry:
                        local = ch.tag.split("}", 1)[-1]
                        if local in names:
                            return ch
                    return None

                title_el = _find_child({"title"})
                link_el = _find_child({"link"})
                pub_el = _find_child({"published", "updated"})
                sum_el = _find_child({"summary", "content"})
                author_el = _find_child({"author"})

                link_val = None
                if link_el is not None:
                    link_val = (link_el.attrib.get("href") or link_el.text or "").strip() or None
                author_val = None
                if author_el is not None:
                    for ch in author_el:
                        if ch.tag.split("}", 1)[-1] == "name" and ch.text:
                            author_val = ch.text.strip()
                            break

                published_time = _parse_rss_datetime(pub_el.text) if pub_el is not None and pub_el.text else None
                articles.append({
                    "title": title_el.text.strip() if title_el is not None and title_el.text else None,
                    "link": link_val,
                    "author": author_val,
                    "published_time": published_time,
                    "summary": _strip_html(sum_el.text if sum_el is not None else ""),
                })
            return articles
        except ET.ParseError as e:
            raise RuntimeError(f"Failed to parse RSS feed: {str(e)}")
        except Exception as e:
            raise RuntimeError(f"An unexpected error occurred: {str(e)}")
