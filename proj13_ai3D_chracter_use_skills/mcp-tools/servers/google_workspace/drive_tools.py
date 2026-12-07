import io
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseUpload
from auth import get_creds

GOOGLE_EXPORT_MIME = {
    "application/vnd.google-apps.document": "text/plain",
    "application/vnd.google-apps.spreadsheet": "text/csv",
    "application/vnd.google-apps.presentation": "text/plain",
}


def register_drive_tools(mcp):
    @mcp.tool()
    def search_drive_files(query: str, max_results: int = 10) -> list[dict]:
        """Tim kiem file hoac thu muc tren Google Drive theo ten hoac tu khoa."""
        service = build("drive", "v3", credentials=get_creds())
        safe_query = query.replace("\\", "\\\\").replace("'", "\\'")
        q = f"name contains '{safe_query}' and trashed = false"
        res = (
            service.files()
            .list(
                q=q,
                pageSize=max_results,
                fields="files(id, name, mimeType, modifiedTime, size, webViewLink)",
            )
            .execute()
        )
        return res.get("files", [])

    @mcp.tool()
    def list_drive_files(folder_id: str = "root", max_results: int = 20) -> list[dict]:
        """Liet ke file va thu muc ben trong mot thu muc tren Google Drive (mac dinh la 'root')."""
        service = build("drive", "v3", credentials=get_creds())
        safe_folder = folder_id.replace("\\", "\\\\").replace("'", "\\'")
        q = f"'{safe_folder}' in parents and trashed = false"
        res = (
            service.files()
            .list(
                q=q,
                pageSize=max_results,
                orderBy="folder,modifiedTime desc",
                fields="files(id, name, mimeType, modifiedTime, size, webViewLink)",
            )
            .execute()
        )
        return res.get("files", [])

    @mcp.tool()
    def get_drive_file_metadata(file_id: str) -> dict:
        """Xem thong tin chi tiet cua mot file hoac thu muc tren Google Drive theo file_id."""
        service = build("drive", "v3", credentials=get_creds())
        return (
            service.files()
            .get(
                fileId=file_id,
                fields="id, name, mimeType, size, createdTime, modifiedTime, parents, owners(displayName,emailAddress), webViewLink",
            )
            .execute()
        )

    @mcp.tool()
    def read_drive_text_file(file_id: str, max_chars: int = 15000) -> str:
        """Doc noi dung van ban cua file tren Drive (ho tro file txt/md/csv/json va Google Docs/Sheets/Slides)."""
        service = build("drive", "v3", credentials=get_creds())
        meta = service.files().get(fileId=file_id, fields="id, name, mimeType").execute()
        mime_type = meta.get("mimeType", "")
        if mime_type in GOOGLE_EXPORT_MIME:
            data = service.files().export(fileId=file_id, mimeType=GOOGLE_EXPORT_MIME[mime_type]).execute()
        else:
            data = service.files().get_media(fileId=file_id).execute()
        if isinstance(data, bytes):
            text = data.decode("utf-8", errors="replace")
        else:
            text = str(data)
        return text[:max_chars]

    @mcp.tool()
    def create_drive_folder(name: str, parent_id: str = "") -> dict:
        """Tao mot thu muc moi tren Google Drive (tuy chon thu muc cha parent_id)."""
        service = build("drive", "v3", credentials=get_creds())
        body: dict = {
            "name": name,
            "mimeType": "application/vnd.google-apps.folder",
        }
        if parent_id:
            body["parents"] = [parent_id]
        return service.files().create(body=body, fields="id, name, webViewLink").execute()

    @mcp.tool()
    def create_drive_text_file(
        name: str,
        content: str,
        mime_type: str = "text/plain",
        parent_id: str = "",
    ) -> dict:
        """Tao file van ban moi (txt, md, json, csv...) truc tiep tren Google Drive."""
        service = build("drive", "v3", credentials=get_creds())
        metadata: dict = {"name": name}
        if parent_id:
            metadata["parents"] = [parent_id]
        media = MediaIoBaseUpload(io.BytesIO(content.encode("utf-8")), mimetype=mime_type, resumable=False)
        return (
            service.files()
            .create(body=metadata, media_body=media, fields="id, name, mimeType, webViewLink")
            .execute()
        )

    @mcp.tool()
    def rename_drive_file(file_id: str, new_name: str) -> dict:
        """Doi ten file hoac thu muc tren Google Drive."""
        service = build("drive", "v3", credentials=get_creds())
        return (
            service.files()
            .update(fileId=file_id, body={"name": new_name}, fields="id, name, webViewLink")
            .execute()
        )

    @mcp.tool()
    def move_drive_file(file_id: str, new_parent_id: str) -> dict:
        """Di chuyen file hoac thu muc sang mot thu muc khac tren Google Drive."""
        service = build("drive", "v3", credentials=get_creds())
        current = service.files().get(fileId=file_id, fields="parents").execute()
        previous_parents = ",".join(current.get("parents", []))
        return (
            service.files()
            .update(
                fileId=file_id,
                addParents=new_parent_id,
                removeParents=previous_parents,
                fields="id, name, parents, webViewLink",
            )
            .execute()
        )

    @mcp.tool()
    def trash_drive_file(file_id: str) -> str:
        """Chuyen file hoac thu muc tren Google Drive vao thung rac."""
        service = build("drive", "v3", credentials=get_creds())
        res = service.files().update(fileId=file_id, body={"trashed": True}, fields="id, name").execute()
        return f"Da chuyen '{res.get('name', file_id)}' vao thung rac."

    @mcp.tool()
    def share_drive_file(file_id: str, email: str, role: str = "reader") -> str:
        """Chia se file hoac thu muc cho mot email voi quyen 'reader', 'commenter', hoac 'writer'."""
        if role not in {"reader", "commenter", "writer"}:
            return "Loi: role chi chap nhan 'reader', 'commenter', hoac 'writer'."
        service = build("drive", "v3", credentials=get_creds())
        perm = (
            service.permissions()
            .create(
                fileId=file_id,
                body={"type": "user", "role": role, "emailAddress": email},
                sendNotificationEmail=True,
                fields="id",
            )
            .execute()
        )
        return f"Da chia se file {file_id} cho {email} voi quyen {role} (Permission ID: {perm['id']})."
