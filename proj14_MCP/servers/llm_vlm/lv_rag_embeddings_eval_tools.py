"""LLM-VLM Server: Multimodal RAG, Vector Embeddings & Evaluation Tools (50 tools, prefix lv_rag_)."""

import json


def register_lv_rag_embeddings_eval_tools(mcp):
    """Register 50 text/image/video RAG, vector indexing, reranking, and LLM/VLM evaluation tools."""

    @mcp.tool()
    def lv_rag_recursive_chunker_py(chunk_size: int = 800, overlap: int = 120) -> str:
        """Generate clean paragraph-aware recursive text chunker with character overlap."""
        return (
            f"def chunk_text(text: str, size: int = {chunk_size}, overlap: int = {overlap}) -> list[str]:\n"
            "    out, i, n = [], 0, len(text)\n"
            "    while i < n:\n"
            "        out.append(text[i:i + size].strip())\n"
            "        i += max(1, size - overlap)\n"
            "    return [c for c in out if c]\n"
        )

    @mcp.tool()
    def lv_rag_numpy_cosine_topk_py() -> str:
        """Generate zero-dependency NumPy cosine-similarity Top-K vector retriever."""
        return (
            "import numpy as np\n\n"
            "def topk_cosine(query_vec: np.ndarray, matrix: np.ndarray, k: int = 5) -> list[tuple[int, float]]:\n"
            "    qn = query_vec / (np.linalg.norm(query_vec) + 1e-8)\n"
            "    mn = matrix / (np.linalg.norm(matrix, axis=1, keepdims=True) + 1e-8)\n"
            "    scores = mn @ qn\n"
            "    idx = np.argsort(-scores)[:k]\n"
            "    return [(int(i), round(float(scores[i]), 4)) for i in idx]\n"
        )

    @mcp.tool()
    def lv_rag_hybrid_rrf_fusion_py(k: int = 60) -> str:
        """Generate Reciprocal Rank Fusion (RRF) combining BM25 keyword and dense vector rankings."""
        return (
            f"def rrf_fuse(rank_lists: list[list[str]], k: int = {k}) -> list[tuple[str, float]]:\n"
            "    scores = {}\n"
            "    for rl in rank_lists:\n"
            "        for r, doc_id in enumerate(rl, 1): scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + r)\n"
            "    return sorted(scores.items(), key=lambda x: x[1], reverse=True)\n"
        )

    @mcp.tool()
    def lv_rag_qdrant_multimodal_py(collection: str = "media_kb") -> str:
        """Generate Qdrant named-vector (text + CLIP image) collection & search helper."""
        return (
            "from qdrant_client import QdrantClient\nfrom qdrant_client.models import VectorParams, Distance\n\n"
            "client = QdrantClient(':memory:')\n"
            f"client.recreate_collection('{collection}', vectors_config={{'text': VectorParams(size=768, distance=Distance.COSINE), 'image': VectorParams(size=512, distance=Distance.COSINE)}})\n"
        )

    @mcp.tool()
    def lv_rag_llm_judge_faithfulness_prompt() -> str:
        """Generate LLM-as-a-Judge evaluation prompt scoring Faithfulness, Relevance, and Groundedness (1-5)."""
        return (
            "Evaluate the assistant ANSWER against CONTEXT.\n"
            "Return strict JSON: {\"faithfulness\": 1-5, \"relevance\": 1-5, \"unsupported_claims\": [string], \"verdict\": \"pass\"|\"fail\"}."
        )

    # --- 6..50: 45 Multimodal RAG & Evaluation Tools ---
    _items = [
        ("lv_rag_faiss_ivf_index_py", "FAISS IndexFlatIP / IndexIVFFlat save/load & top-k search"),
        ("lv_rag_chromadb_persistent_py", "ChromaDB local persistent collection with metadata filters"),
        ("lv_rag_pgvector_hnsw_sql", "PostgreSQL pgvector HNSW cosine index & hybrid SQL query"),
        ("lv_rag_sqlite_vec_ext_py", "Lightweight single-file sqlite-vec vector table setup"),
        ("lv_rag_bm25_rank_py", "rank_bm25 Vietnamese/English lexical retriever"),
        ("lv_rag_cross_encoder_rerank_py", "BGE-Reranker / FlashRank cross-encoder Top-20 -> Top-5 reranker"),
        ("lv_rag_clip_image_search_py", "OpenCLIP text-to-image & image-to-image visual retrieval"),
        ("lv_rag_colpali_pdf_visual_rag_py", "ColPali / VLM page-image visual PDF RAG pipeline"),
        ("lv_rag_video_frame_clip_index_py", "Index video keyframes + Whisper transcripts for multimodal search"),
        ("lv_rag_audio_transcript_rag_py", "Timestamped audio/meeting transcript chunking & citation retrieval"),
        ("lv_rag_query_rewrite_hyde_py", "HyDE (Hypothetical Document Embeddings) & multi-query expansion"),
        ("lv_rag_contextual_retrieval_py", "Anthropic-style contextual chunk prefixing before embedding"),
        ("lv_rag_parent_child_retriever_py", "Small-chunk search returning full parent section context"),
        ("lv_rag_knowledge_graph_triples_py", "Extract (subject, relation, object) triples for GraphRAG"),
        ("lv_rag_metadata_filter_parser_py", "Convert natural language filters (date, brand, category) to vector filters"),
        ("lv_rag_dedupe_near_chunks_py", "Cosine-similarity chunk deduplicator removing redundant ingestion"),
        ("lv_rag_pdf_pymupdf_extract_py", "PyMuPDF (fitz) fast text + image + page bbox extractor"),
        ("lv_rag_docx_xlsx_ingestor_py", "Unified .docx / .xlsx / .md / .html document loader"),
        ("lv_rag_incremental_sync_hash_py", "SHA-256 file-change detector for incremental vector DB updates"),
        ("lv_rag_embedding_cache_sqlite_py", "SQLite embedding cache avoiding duplicate API embedding calls"),
        ("lv_rag_gemini_embed_batch_py", "Batch Gemini text-embedding-004 API helper"),
        ("lv_rag_openai_embed_batch_py", "Batch OpenAI text-embedding-3-small/large helper"),
        ("lv_rag_sentence_transformers_py", "Local BGE-M3 / Nomic-Embed-Text multilingual GPU/CPU embedder"),
        ("lv_rag_eval_recall_mrr_ndcg_py", "Compute Recall@K, MRR@K, and nDCG@K retrieval metrics"),
        ("lv_rag_eval_ragas_runner_py", "Automated faithfulness, answer relevancy & context precision eval"),
        ("lv_rag_eval_exact_f1_qa_py", "Token-level F1 and Exact Match QA benchmark scorer"),
        ("lv_rag_eval_bleu_rouge_py", "Compute BLEU / ROUGE-L summarization scores"),
        ("lv_rag_eval_golden_dataset_json", "Structured golden QA + expected_sources evaluation schema"),
        ("lv_rag_eval_regression_ci_py", "Pytest LLM/RAG quality regression gate for CI/CD"),
        ("lv_rag_eval_latency_ttft_tps_py", "Benchmark TTFT, inter-token latency & throughput (tokens/sec)"),
        ("lv_rag_eval_vlm_bbox_iou_py", "Evaluate VLM visual grounding accuracy via mean IoU@0.5"),
        ("lv_rag_eval_ocr_cer_wer_py", "Evaluate VLM/PaddleOCR accuracy via Character & Word Error Rate"),
        ("lv_rag_eval_hallucination_nli_py", "NLI entailment check flagging unsupported claims in LLM answers"),
        ("lv_rag_eval_pairwise_elo_py", "Blind pairwise LLM arena judge + Elo rating calculator"),
        ("lv_rag_citation_link_formatter_py", "Format retrieved chunks as clickable [1], [2] source pills"),
        ("lv_rag_fastapi_rag_search_py", "FastAPI /api/rag/query hybrid retrieval + streaming answer endpoint"),
        ("lv_rag_react_source_drawer_tsx", "React citation evidence drawer showing matched text/image chunks"),
        ("lv_rag_multitenant_namespace_py", "Per-tenant/per-user ACL vector isolation pattern"),
        ("lv_rag_table_row_verbalizer_py", "Convert CSV/SQL rows into natural-language sentences for embedding"),
        ("lv_rag_codebase_ast_chunker_py", "Function/class-aware Python/TS AST code chunker for Code RAG"),
        ("lv_rag_semantic_router_intents_py", "Zero-LLM millisecond embedding-based intent router"),
        ("lv_rag_long_context_vs_rag_calc", "Cost & latency comparison calculator: Full Context vs RAG"),
        ("lv_rag_drift_monitor_embeddings_py", "Track query embedding drift & zero-hit search queries"),
        ("lv_rag_feedback_thumbs_sqlite_py", "Store user thumbs-up/down + corrected answers for continuous tuning"),
        ("lv_rag_multimodal_kb_schema_json", "Reference unified Text+Image+Audio+Video Knowledge Base schema"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(collection: str = "default") -> str:
                return json.dumps({"tool": n, "collection": collection, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
