import base64
import re
from email.message import EmailMessage
from typing import Any
from googleapiclient.discovery import build
from auth import get_creds


def _decode_b64url(data: str) -> str:
    if not data:
        return ""
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8", errors="replace")


def _extract_body_and_attachments(payload: dict[str, Any]) -> tuple[str, list[str]]:
    plain_parts: list[str] = []
    html_parts: list[str] = []
    attachments: list[str] = []

    def walk(part: dict[str, Any]):
        filename = part.get("filename")
        if filename:
            attachments.append(filename)
        mime_type = part.get("mimeType", "")
        body_data = part.get("body", {}).get("data", "")
        if mime_type == "text/plain" and body_data:
            plain_parts.append(_decode_b64url(body_data))
        elif mime_type == "text/html" and body_data:
            html_parts.append(_decode_b64url(body_data))
        for sub in part.get("parts", []):
            walk(sub)

    walk(payload)
    if plain_parts:
        text = "\n".join(plain_parts).strip()
    elif html_parts:
        raw_html = "\n".join(html_parts)
        text = re.sub(r"<[^>]+>", " ", raw_html)
        text = re.sub(r"\s+", " ", text).strip()
    else:
        text = ""
    return text, attachments


def _build_email_message(to: str, subject: str, body: str, cc: str = "", bcc: str = "") -> EmailMessage:
    msg = EmailMessage()
    msg.set_content(body)
    msg["To"] = to
    msg["Subject"] = subject
    if cc:
        msg["Cc"] = cc
    if bcc:
        msg["Bcc"] = bcc
    return msg


def register_gmail_tools(mcp):
    @mcp.tool()
    def search_gmail(query: str = "is:unread", max_results: int = 10) -> list[dict]:
        """Tim kiem email trong Gmail theo bo loc (VD: 'is:unread', 'from:abc@gmail.com', 'subject:hoa don')."""
        service = build("gmail", "v1", credentials=get_creds())
        res = service.users().messages().list(userId="me", q=query, maxResults=max_results).execute()
        output = []
        for msg in res.get("messages", []):
            detail = (
                service.users()
                .messages()
                .get(
                    userId="me",
                    id=msg["id"],
                    format="metadata",
                    metadataHeaders=["From", "To", "Subject", "Date"],
                )
                .execute()
            )
            headers = {h["name"]: h["value"] for h in detail.get("payload", {}).get("headers", [])}
            output.append({
                "id": msg["id"],
                "thread_id": detail.get("threadId", ""),
                "from": headers.get("From", ""),
                "to": headers.get("To", ""),
                "subject": headers.get("Subject", ""),
                "date": headers.get("Date", ""),
                "label_ids": detail.get("labelIds", []),
                "snippet": detail.get("snippet", ""),
            })
        return output

    @mcp.tool()
    def get_gmail_stats() -> dict:
        """Lay thong ke tong so email trong tai khoan Gmail va hop thu den (INBOX), bao gom so thu chua doc."""
        service = build("gmail", "v1", credentials=get_creds())
        profile = service.users().getProfile(userId="me").execute()
        inbox = service.users().labels().get(userId="me", id="INBOX").execute()
        return {
            "email_address": profile.get("emailAddress", ""),
            "total_messages": profile.get("messagesTotal", 0),
            "total_threads": profile.get("threadsTotal", 0),
            "inbox_messages": inbox.get("messagesTotal", 0),
            "inbox_unread": inbox.get("messagesUnread", 0),
        }

    @mcp.tool()
    def get_gmail_message(message_id: str, max_chars: int = 10000) -> dict:
        """Doc toan bo noi dung chi tiet, tieu de va danh sach file dinh kem cua mot email theo message_id."""
        service = build("gmail", "v1", credentials=get_creds())
        detail = service.users().messages().get(userId="me", id=message_id, format="full").execute()
        payload = detail.get("payload", {})
        headers = {h["name"]: h["value"] for h in payload.get("headers", [])}
        body, attachments = _extract_body_and_attachments(payload)
        return {
            "id": detail.get("id", ""),
            "thread_id": detail.get("threadId", ""),
            "from": headers.get("From", ""),
            "to": headers.get("To", ""),
            "cc": headers.get("Cc", ""),
            "subject": headers.get("Subject", ""),
            "date": headers.get("Date", ""),
            "label_ids": detail.get("labelIds", []),
            "attachments": attachments,
            "body": body[:max_chars],
        }

    @mcp.tool()
    def get_gmail_thread(thread_id: str, max_chars_per_message: int = 4000) -> list[dict]:
        """Doc toan bo chuoi hoi thoai (tat ca email trong mot thread) theo thread_id."""
        service = build("gmail", "v1", credentials=get_creds())
        thread = service.users().threads().get(userId="me", id=thread_id, format="full").execute()
        messages = []
        for msg in thread.get("messages", []):
            payload = msg.get("payload", {})
            headers = {h["name"]: h["value"] for h in payload.get("headers", [])}
            body, attachments = _extract_body_and_attachments(payload)
            messages.append({
                "id": msg.get("id", ""),
                "from": headers.get("From", ""),
                "to": headers.get("To", ""),
                "subject": headers.get("Subject", ""),
                "date": headers.get("Date", ""),
                "attachments": attachments,
                "body": body[:max_chars_per_message],
            })
        return messages

    @mcp.tool()
    def create_gmail_draft(to: str, subject: str, body: str, cc: str = "", bcc: str = "") -> str:
        """Tao email nhap (Draft) trong Gmail."""
        service = build("gmail", "v1", credentials=get_creds())
        msg = _build_email_message(to=to, subject=subject, body=body, cc=cc, bcc=bcc)
        encoded = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
        draft = service.users().drafts().create(userId="me", body={"message": {"raw": encoded}}).execute()
        return f"Da tao draft ID: {draft['id']}"

    @mcp.tool()
    def send_gmail(to: str, subject: str, body: str, cc: str = "", bcc: str = "") -> str:
        """Gui email truc tiep tu tai khoan Gmail."""
        service = build("gmail", "v1", credentials=get_creds())
        msg = _build_email_message(to=to, subject=subject, body=body, cc=cc, bcc=bcc)
        encoded = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
        sent = service.users().messages().send(userId="me", body={"raw": encoded}).execute()
        return f"Da gui email thanh cong. Message ID: {sent['id']}"

    @mcp.tool()
    def reply_gmail(message_id: str, body: str) -> str:
        """Tra loi (reply) mot email hien co va giu dung chuoi hoi thoai (thread)."""
        service = build("gmail", "v1", credentials=get_creds())
        orig = (
            service.users()
            .messages()
            .get(
                userId="me",
                id=message_id,
                format="metadata",
                metadataHeaders=["From", "Reply-To", "Subject", "Message-ID", "References"],
            )
            .execute()
        )
        headers = {h["name"]: h["value"] for h in orig.get("payload", {}).get("headers", [])}
        reply_to = headers.get("Reply-To") or headers.get("From", "")
        subject = headers.get("Subject", "")
        if not subject.lower().startswith("re:"):
            subject = f"Re: {subject}"

        msg = EmailMessage()
        msg.set_content(body)
        msg["To"] = reply_to
        msg["Subject"] = subject
        orig_msg_id = headers.get("Message-ID", "")
        if orig_msg_id:
            msg["In-Reply-To"] = orig_msg_id
            refs = headers.get("References", "")
            msg["References"] = f"{refs} {orig_msg_id}".strip()

        encoded = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
        sent = (
            service.users()
            .messages()
            .send(userId="me", body={"raw": encoded, "threadId": orig.get("threadId")})
            .execute()
        )
        return f"Da tra loi email thanh cong. Message ID: {sent['id']}"

    @mcp.tool()
    def list_gmail_labels() -> list[dict]:
        """Liet ke tat ca nhan (labels) trong Gmail."""
        service = build("gmail", "v1", credentials=get_creds())
        res = service.users().labels().list(userId="me").execute()
        return [
            {"id": lb.get("id", ""), "name": lb.get("name", ""), "type": lb.get("type", "")}
            for lb in res.get("labels", [])
        ]

    @mcp.tool()
    def modify_gmail_labels(
        message_id: str,
        add_labels: list[str] | None = None,
        remove_labels: list[str] | None = None,
    ) -> dict:
        """Gan hoac go nhan cho mot email (VD: go 'UNREAD' de danh dau da doc, them 'STARRED', go 'INBOX' de luu tru)."""
        service = build("gmail", "v1", credentials=get_creds())
        body = {
            "addLabelIds": add_labels or [],
            "removeLabelIds": remove_labels or [],
        }
        updated = service.users().messages().modify(userId="me", id=message_id, body=body).execute()
        return {"id": updated.get("id", ""), "label_ids": updated.get("labelIds", [])}

    @mcp.tool()
    def mark_gmail_as_read(message_ids: list[str]) -> str:
        """Danh dau da doc cho mot hoac nhieu email cung luc theo danh sach message_ids."""
        if not message_ids:
            return "Danh sach message_ids dang trong."
        service = build("gmail", "v1", credentials=get_creds())
        service.users().messages().batchModify(
            userId="me",
            body={"ids": message_ids, "removeLabelIds": ["UNREAD"]},
        ).execute()
        return f"Da danh dau da doc {len(message_ids)} email."

    @mcp.tool()
    def trash_gmail_message(message_id: str) -> str:
        """Chuyen mot email vao thung rac (Trash)."""
        service = build("gmail", "v1", credentials=get_creds())
        service.users().messages().trash(userId="me", id=message_id).execute()
        return f"Da chuyen email {message_id} vao thung rac."

    @mcp.tool()
    def list_gmail_drafts(max_results: int = 10) -> list[dict]:
        """Liet ke danh sach email nhap (Drafts) trong Gmail."""
        service = build("gmail", "v1", credentials=get_creds())
        res = service.users().drafts().list(userId="me", maxResults=max_results).execute()
        output = []
        for item in res.get("drafts", []):
            draft = service.users().drafts().get(userId="me", id=item["id"], format="metadata").execute()
            msg = draft.get("message", {})
            headers = {h["name"]: h["value"] for h in msg.get("payload", {}).get("headers", [])}
            output.append({
                "draft_id": item["id"],
                "message_id": msg.get("id", ""),
                "to": headers.get("To", ""),
                "subject": headers.get("Subject", ""),
                "snippet": msg.get("snippet", ""),
            })
        return output
