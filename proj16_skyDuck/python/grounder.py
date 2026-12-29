import json
import os
import time
from typing import Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

_GROUNDING_PROMPT_TEMPLATE = """Locate the exact UI element on this Windows screenshot:
Target: "{target}"{hint_clause}

Return ONLY valid JSON with this exact schema:
{{"found": true, "box_2d": [ymin, xmin, ymax, xmax], "label": "short element label"}}

Rules:
- box_2d uses Gemini's native normalized 0..1000 coordinate system: [ymin, xmin, ymax, xmax] where 0 is top/left and 1000 is bottom/right.
- Tightly enclose ONLY the clickable button, icon, tab, link, or input box itself (not surrounding panels).
- If multiple similar elements exist, choose the one closest to the hint coordinates if provided.
- If the target is clearly not visible on screen, return {{"found": false, "box_2d": [0, 0, 0, 0], "label": ""}}.
"""


class VisionGrounder:
    """High-precision 2D UI element localizer using Gemini's native [ymin, xmin, ymax, xmax] grounding."""

    def __init__(self, model: Optional[str] = None):
        api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        self.model = model or os.getenv("GEMINI_GROUNDING_MODEL", "gemini-2.5-flash")
        self.enabled = bool(api_key) and os.getenv("SKYD_DISABLE_GROUNDER", "0") != "1"
        self._client = genai.Client(api_key=api_key) if self.enabled else None

    def locate(
        self,
        target: str,
        clean_jpeg: bytes,
        hint_x: Optional[float] = None,
        hint_y: Optional[float] = None,
    ) -> dict:
        if not self.enabled or self._client is None:
            return {"found": False, "reason": "grounder_disabled"}

        t_str = str(target).strip()
        if not t_str:
            return {"found": False, "reason": "empty_target"}

        hint_clause = ""
        if hint_x is not None and hint_y is not None:
            hint_clause = f"\nApproximate location hint (0..1000): x={int(round(hint_x))}, y={int(round(hint_y))}"

        prompt = _GROUNDING_PROMPT_TEMPLATE.format(target=t_str, hint_clause=hint_clause)
        t0 = time.perf_counter()

        try:
            resp = self._client.models.generate_content(
                model=self.model,
                contents=[
                    types.Part.from_bytes(data=clean_jpeg, mime_type="image/jpeg"),
                    prompt,
                ],
                config=types.GenerateContentConfig(
                    temperature=0.0,
                    max_output_tokens=128,
                    response_mime_type="application/json",
                    thinking_config=types.ThinkingConfig(thinking_budget=0),
                ),
            )
            raw_text = (resp.text or "").strip()
            data = json.loads(raw_text)
            if isinstance(data, list) and data:
                data = data[0]

            ground_ms = int((time.perf_counter() - t0) * 1000)
            if not isinstance(data, dict) or not data.get("found"):
                return {"found": False, "reason": "not_visible", "ground_ms": ground_ms}

            box = data.get("box_2d")
            if not isinstance(box, list) or len(box) != 4:
                return {"found": False, "reason": "invalid_box", "ground_ms": ground_ms}

            ymin, xmin, ymax, xmax = [float(v) for v in box]
            ymin = max(0.0, min(1000.0, ymin))
            xmin = max(0.0, min(1000.0, xmin))
            ymax = max(0.0, min(1000.0, ymax))
            xmax = max(0.0, min(1000.0, xmax))

            if ymax <= ymin or xmax <= xmin:
                return {"found": False, "reason": "degenerate_box", "ground_ms": ground_ms}

            cx = (xmin + xmax) / 2.0
            cy = (ymin + ymax) / 2.0
            print(
                f"[GROUND] target={t_str!r} -> ({cx:.1f}, {cy:.1f}) "
                f"box={[int(round(ymin)), int(round(xmin)), int(round(ymax)), int(round(xmax))]} ({ground_ms}ms)"
            )
            return {
                "found": True,
                "x": round(cx, 1),
                "y": round(cy, 1),
                "box_2d": [int(round(ymin)), int(round(xmin)), int(round(ymax)), int(round(xmax))],
                "label": str(data.get("label", t_str))[:50],
                "ground_ms": ground_ms,
                "model": self.model,
            }
        except Exception as exc:
            err = f"{type(exc).__name__}: {exc}"
            print(f"[WARN] Grounder error ({self.model}): {err}")
            return {
                "found": False,
                "reason": err,
                "ground_ms": int((time.perf_counter() - t0) * 1000),
            }
