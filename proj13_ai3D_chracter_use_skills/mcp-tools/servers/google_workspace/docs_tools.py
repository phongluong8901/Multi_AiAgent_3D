from typing import Any
from googleapiclient.discovery import build
from auth import get_creds


def _extract_doc_text(doc: dict[str, Any]) -> str:
    chunks: list[str] = []
    for element in doc.get("body", {}).get("content", []):
        paragraph = element.get("paragraph")
        if paragraph:
            for pe in paragraph.get("elements", []):
                text_run = pe.get("textRun")
                if text_run and "content" in text_run:
                    chunks.append(text_run["content"])
        table = element.get("table")
        if table:
            for row in table.get("tableRows", []):
                row_cells = []
                for cell in row.get("tableCells", []):
                    cell_text = []
                    for ce in cell.get("content", []):
                        p = ce.get("paragraph")
                        if p:
                            for pe in p.get("elements", []):
                                tr = pe.get("textRun")
                                if tr and "content" in tr:
                                    cell_text.append(tr["content"].strip())
                    row_cells.append(" ".join(t for t in cell_text if t))
                chunks.append(" | ".join(row_cells) + "\n")
    return "".join(chunks).strip()


def register_docs_tools(mcp):
    @mcp.tool()
    def create_google_doc(title: str, content: str = "") -> dict:
        """Tao tai lieu Google Docs moi (co the chen san noi dung van ban ban dau)."""
        service = build("docs", "v1", credentials=get_creds())
        doc = service.documents().create(body={"title": title}).execute()
        doc_id = doc["documentId"]
        if content:
            service.documents().batchUpdate(
                documentId=doc_id,
                body={
                    "requests": [
                        {
                            "insertText": {
                                "location": {"index": 1},
                                "text": content,
                            }
                        }
                    ]
                },
            ).execute()
        return {
            "document_id": doc_id,
            "title": doc.get("title", title),
            "url": f"https://docs.google.com/document/d/{doc_id}/edit",
        }

    @mcp.tool()
    def read_google_doc(document_id: str, max_chars: int = 15000) -> dict:
        """Doc tieu de va toan bo noi dung van ban cua mot tai lieu Google Docs theo document_id."""
        service = build("docs", "v1", credentials=get_creds())
        doc = service.documents().get(documentId=document_id).execute()
        text = _extract_doc_text(doc)
        return {
            "document_id": doc.get("documentId", document_id),
            "title": doc.get("title", ""),
            "content": text[:max_chars],
        }

    @mcp.tool()
    def append_google_doc(document_id: str, text: str) -> str:
        """Ghi noi them noi dung van ban vao cuoi tai lieu Google Docs."""
        service = build("docs", "v1", credentials=get_creds())
        doc = service.documents().get(documentId=document_id).execute()
        content_elements = doc.get("body", {}).get("content", [])
        end_index = max(1, content_elements[-1].get("endIndex", 2) - 1) if content_elements else 1
        prefix = "\n" if end_index > 1 and not text.startswith("\n") else ""
        service.documents().batchUpdate(
            documentId=document_id,
            body={
                "requests": [
                    {
                        "insertText": {
                            "location": {"index": end_index},
                            "text": prefix + text,
                        }
                    }
                ]
            },
        ).execute()
        return f"Da ghi noi {len(text)} ky tu vao cuoi tai lieu {document_id}."

    @mcp.tool()
    def replace_google_doc_text(document_id: str, find_text: str, replace_text: str) -> str:
        """Tim va thay the tat ca cac doan van ban khop trong Google Docs."""
        service = build("docs", "v1", credentials=get_creds())
        res = (
            service.documents()
            .batchUpdate(
                documentId=document_id,
                body={
                    "requests": [
                        {
                            "replaceAllText": {
                                "containsText": {"text": find_text, "matchCase": False},
                                "replaceText": replace_text,
                            }
                        }
                    ]
                },
            )
            .execute()
        )
        occurrences = res.get("replies", [{}])[0].get("replaceAllText", {}).get("occurrencesChanged", 0)
        return f"Da thay the {occurrences} vi tri trong tai lieu {document_id}."
