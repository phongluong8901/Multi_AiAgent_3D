"""Strict Zero-Fake / Zero-Mock Enforcement Guard for generated web apps (Data, Model, API, Logic)."""

import os
import re


def audit_no_fake_content(file_path: str, content: str) -> list[str]:
    """Return a list of blocking violations if content contains fake/mock data, models, APIs, or logic."""
    norm = file_path.replace("\\", "/")
    if "output_web_product" not in norm:
        return []

    ext = os.path.splitext(norm)[1].lower()
    errors: list[str] = []

    # 1. Frontend JS / HTML / TS / React checks
    if ext in {".html", ".htm", ".js", ".jsx", ".ts", ".tsx"}:
        if re.search(
            r"\b(?:mockData|MOCK_[A-Z0-9_]+|dummyData|fakeData|sampleData|demoData|stubData|fakeFetch|mockApi|mockResponse|simulateApi|simulateTraining|simulateInference|dummyPredict)\b",
            content,
            re.I,
        ):
            errors.append("FAKE_DATA_OR_API: phat hien ten bien/ham gia lap (mock/dummy/fake/simulate)")

        if re.search(
            r"(?:0901234567|0912345678|0908123456|0988777666|Nguy[eễ]n V[aă]n A|Tr[aầ]n Th[iị] B)",
            content,
            re.I,
        ):
            errors.append("FAKE_IDENTITY: phat hien ten nguoi hoac so dien thoai gia mao")

        if re.search(
            r"\b(?:let|const|var)\s+(?:stops|orders|products|items|songs|users|customers|tasks|posts|draws|results|processes|employees|records|transactions|metrics|sensors|devices)\s*=\s*\[\s*\{",
            content,
            re.I,
        ):
            errors.append("FAKE_DATA_ARRAY: hardcode mang object du lieu gia trong JS (hay de [] + Empty State hoac goi API/localStorage)")

        if re.search(
            r"(?:accuracy|loss|confidence|prob|prediction|predicted\w*|randomClass|cpuUsage|ramUsage|threadCount|temperature|humidity|heartRate|price)\s*[=+\-*\/]=\s*[^\n;]{0,90}Math\.random\(",
            content,
            re.I,
        ):
            errors.append("FAKE_MODEL_OR_METRIC: cam dung Math.random() gia lap ket qua model AI, accuracy/loss, hoac thong so he thong")

        if re.search(
            r"(?:classes|labels|categories)\[\s*Math\.floor\(\s*Math\.random\(",
            content,
            re.I,
        ):
            errors.append("FAKE_INFERENCE: cam chon nhan ngau nhien bang Math.random() de gia lam du doan AI (hay dung TensorFlow.js/MobileNet/KNNClassifier hoac backend AI that)")

        if re.search(
            r"//[^\n]*(?:gi[aả]\s*l[aậ]p|m[oô]\s*ph[oỏ]ng\s*(?:api|train|hu[aấ]n\s*luy[eệ]n|d[uự]\s*[dđ]o[aá]n|model)|simulate\s*(?:api|training|inference|model|response)|mock\s*(?:api|response|data))",
            content,
            re.I,
        ):
            errors.append("FAKE_LOGIC_COMMENT: phat hien logic gia lap/mo phong API hoac huan luyen model")

    # 2. Backend Python checks
    elif ext == ".py":
        if re.search(
            r"\b(?:MOCK_DATA|FAKE_DATA|DUMMY_DATA|SAMPLE_DATA|mock_predict|fake_predict|simulate_training|dummy_inference)\b",
            content,
            re.I,
        ):
            errors.append("FAKE_PY_MOCK: phat hien bien/ham mock/fake/simulate trong Python backend")

        if re.search(
            r"(?:accuracy|loss|confidence|prediction|cpu|ram|temperature)\s*=\s*[^\n]{0,80}\brandom\.(?:uniform|randint|random|choice)\(",
            content,
            re.I,
        ):
            errors.append("FAKE_PY_MODEL: cam dung random.* gia lap du doan AI, accuracy/loss hoac thong so phan cung trong backend")

        if re.search(
            r"#[^\n]*(?:gi[aả]\s*l[aậ]p|mock\s*(?:api|model|data)|fake\s*(?:response|prediction|data)|simulate\s*(?:training|inference))",
            content,
            re.I,
        ):
            errors.append("FAKE_PY_LOGIC: phat hien logic gia lap trong Python backend (neu thieu lib/API key thi tra HTTP 501/503 ro rang)")

    return errors
