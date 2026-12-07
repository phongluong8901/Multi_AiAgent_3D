import re
import xml.etree.ElementTree as ET
from typing import List

import httpx

ATOM_NS = "{http://www.w3.org/2005/Atom}"


class ArxivPaper(dict):
    """JSON-serializable dict that also exposes fields as attributes (id, title, summary, etc.)."""

    def __getattr__(self, name: str):
        try:
            return self[name]
        except KeyError as exc:
            raise AttributeError(name) from exc


def _collapse_ws(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()


class ArXivApiClient:
    def search_papers(self, query: str, max_results: int = 5) -> List[ArxivPaper]:
        q_raw = (query or "").strip() or "all:artificial intelligence"
        has_prefix = any(p in q_raw for p in ("all:", "ti:", "au:", "abs:", "cat:", "AND", "OR"))
        search_q = q_raw if has_prefix else f"all:{q_raw}"
        lim = max(1, min(int(max_results or 5), 25))

        base_url = "https://export.arxiv.org/api/query"
        params = {
            "search_query": search_q,
            "max_results": str(lim),
            "sortBy": "submittedDate",
            "sortOrder": "descending",
        }
        headers = {
            "User-Agent": "DuckAIManager/2.0 (https://github.com/mbw2025)"
        }

        response = httpx.get(base_url, params=params, timeout=15.0, follow_redirects=True, headers=headers)

        if response.status_code != 200:
            raise RuntimeError(f"HTTP error {response.status_code}: {response.text}")

        if not response.content:
            raise RuntimeError("No content returned from the API")

        root = ET.fromstring(response.content)
        papers: List[ArxivPaper] = []

        for entry in root.findall(f"{ATOM_NS}entry"):
            title_el = entry.find(f"{ATOM_NS}title")
            sum_el = entry.find(f"{ATOM_NS}summary")
            id_el = entry.find(f"{ATOM_NS}id")
            pub_el = entry.find(f"{ATOM_NS}published")

            title = _collapse_ws(title_el.text if title_el is not None and title_el.text else "")
            summary = _collapse_ws(sum_el.text if sum_el is not None and sum_el.text else "")
            raw_id = (id_el.text if id_el is not None and id_el.text else "").strip()
            paper_id = raw_id.split("/")[-1] if raw_id else ""
            published = (pub_el.text if pub_el is not None and pub_el.text else "").strip()

            authors: List[str] = []
            for author_el in entry.findall(f"{ATOM_NS}author"):
                name_el = author_el.find(f"{ATOM_NS}name")
                if name_el is not None and name_el.text:
                    authors.append(name_el.text.strip())

            abs_url = f"https://arxiv.org/abs/{paper_id}" if paper_id else ""
            pdf_url = f"https://arxiv.org/pdf/{paper_id}.pdf" if paper_id else ""

            papers.append(
                ArxivPaper(
                    id=paper_id,
                    title=title,
                    summary=summary,
                    authors=authors,
                    published=published,
                    url=abs_url,
                    pdf_url=pdf_url,
                )
            )

        return papers
