import httpx


class HuggingFaceApiClient:
    def search_models(
        self,
        filter_task: str = "",
        sort: str = "downloads",
        direction: str = "-1",
        limit: int = 12,
    ) -> list:
        base_url = "https://huggingface.co/api/models"
        dir_str = str(direction or "-1").strip().lower()
        if dir_str == "desc":
            dir_str = "-1"
        elif dir_str == "asc":
            dir_str = "1"
        lim = max(1, min(int(limit or 12), 50))

        params = {
            "sort": sort or "downloads",
            "direction": dir_str,
            "limit": lim,
        }
        if filter_task and str(filter_task).strip():
            params["filter"] = str(filter_task).strip()

        headers = {"User-Agent": "DuckAIManager/2.0"}

        response = httpx.get(base_url, params=params, timeout=15.0, follow_redirects=True, headers=headers)

        if response.status_code != 200:
            raise RuntimeError(f"HTTP error {response.status_code}: {response.text}")

        try:
            data = response.json()
        except ValueError as e:
            raise RuntimeError(f"JSON decode error: {e}")

        if isinstance(data, list):
            items = data
        elif isinstance(data, dict) and "models" in data:
            items = data["models"]
        else:
            raise RuntimeError("Response does not contain 'models' key or list")

        normalized = []
        for item in items:
            if isinstance(item, dict):
                copied = dict(item)
                model_id = copied.get("id") or copied.get("modelId")
                if model_id and "url" not in copied:
                    copied["url"] = f"https://huggingface.co/{model_id}"
                normalized.append(copied)
            else:
                normalized.append(item)
        return normalized
