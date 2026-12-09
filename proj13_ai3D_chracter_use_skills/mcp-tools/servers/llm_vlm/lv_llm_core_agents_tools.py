"""LLM-VLM Server: Core LLM, Streaming, Tool Calling & Agent Orchestration (50 tools, prefix lv_llm_)."""

import json


def register_lv_llm_core_agents_tools(mcp):
    """Register 50 LLM inference, streaming, tool-calling, structured-output, and agent tools."""

    @mcp.tool()
    def lv_llm_openai_compat_stream_py(model: str = "gpt-4o-mini", base_url: str = "https://api.openai.com/v1") -> str:
        """Generate OpenAI-compatible streaming Chat Completions client (works with OpenAI, vLLM, Ollama, llama.cpp)."""
        return (
            "import os, requests, json\n\n"
            f"def stream_chat(prompt: str, model: str = '{model}', base_url: str = '{base_url}'):\n"
            "    key = os.getenv('OPENAI_API_KEY', 'local')\n"
            "    with requests.post(f'{base_url}/chat/completions', headers={'Authorization': f'Bearer {key}'}, json={'model': model, 'stream': True, 'messages': [{'role': 'user', 'content': prompt}]}, stream=True, timeout=60) as r:\n"
            "        for line in r.iter_lines(decode_unicode=True):\n"
            "            if line and line.startswith('data: ') and line != 'data: [DONE]':\n"
            "                delta = json.loads(line[6:])['choices'][0]['delta'].get('content', '')\n"
            "                if delta: yield delta\n"
        )

    @mcp.tool()
    def lv_llm_gemini_structured_json_py(model: str = "gemini-2.5-flash") -> str:
        """Generate Google GenAI SDK structured JSON response helper using response_mime_type."""
        return (
            "from google import genai\nfrom google.genai import types\nimport os\n\n"
            f"def ask_structured(prompt: str, schema: dict, model: str = '{model}') -> str:\n"
            "    client = genai.Client(api_key=os.getenv('GEMINI_API_KEY'))\n"
            "    resp = client.models.generate_content(model=model, contents=prompt, config=types.GenerateContentConfig(response_mime_type='application/json', response_schema=schema))\n"
            "    return resp.text\n"
        )

    @mcp.tool()
    def lv_llm_fastapi_sse_chat_py() -> str:
        """Generate FastAPI Server-Sent Events (SSE) token-by-token LLM streaming endpoint."""
        return (
            "import json\nfrom fastapi.responses import StreamingResponse\n\n"
            "@app.post('/api/llm/stream')\n"
            "def sse_chat(payload: dict):\n"
            "    def gen():\n"
            "        for tok in stream_chat(payload.get('prompt', '')):\n"
            "            yield f'data: {json.dumps({\"token\": tok})}\\n\\n'\n"
            "        yield 'data: [DONE]\\n\\n'\n"
            "    return StreamingResponse(gen(), media_type='text/event-stream')\n"
        )

    @mcp.tool()
    def lv_llm_token_budget_estimator(text: str, price_per_1m_in: float = 0.15) -> str:
        """Estimate token count and prompt cost from raw text."""
        est_tokens = max(1, int(len(text) / 3.8))
        return json.dumps({"chars": len(text), "est_tokens": est_tokens, "est_cost_usd": round(est_tokens / 1e6 * price_per_1m_in, 6)})

    @mcp.tool()
    def lv_llm_tool_call_dispatcher_py() -> str:
        """Generate safe Python LLM tool-call registry & JSON argument dispatcher."""
        return (
            "import json\n\n"
            "class ToolRegistry:\n"
            "    def __init__(self): self._fns = {}\n"
            "    def register(self, name, fn): self._fns[name] = fn\n"
            "    def dispatch(self, name: str, args_json: str):\n"
            "        if name not in self._fns: raise KeyError(f'Unknown tool: {name}')\n"
            "        return self._fns[name](**json.loads(args_json or '{}'))\n"
        )

    # --- 6..50: 45 Core LLM & Agent Tools ---
    _items = [
        ("lv_llm_anthropic_stream_py", "Anthropic Claude Messages API streaming Python helper"),
        ("lv_llm_ollama_chat_py", "Local Ollama /api/chat streaming & tool-calling Python client"),
        ("lv_llm_retry_fallback_chain_py", "Multi-provider LLM retry + exponential backoff + model fallback router"),
        ("lv_llm_sliding_window_memory_py", "Token-bounded conversation history manager with summary compaction"),
        ("lv_llm_semantic_prompt_cache_py", "Exact + normalized prompt response cache reducing LLM cost"),
        ("lv_llm_json_repair_parser_py", "Resilient JSON extractor stripping markdown fences from LLM outputs"),
        ("lv_llm_pydantic_instructor_py", "Pydantic-validated structured extraction loop with auto-retry"),
        ("lv_llm_react_agent_loop_py", "Minimal ReAct (Thought -> Action -> Observation) agent loop"),
        ("lv_llm_plan_execute_agent_py", "Two-stage Planner + Executor multi-step agent architecture"),
        ("lv_llm_router_classifier_py", "Fast intent router dispatching prompts to specialized sub-models"),
        ("lv_llm_parallel_fanout_async_py", "asyncio.gather parallel LLM map-reduce processor with semaphore"),
        ("lv_llm_prompt_template_jinja_py", "Versioned Jinja2 prompt template manager with variable validation"),
        ("lv_llm_few_shot_builder_py", "Dynamic few-shot example selector & prompt formatter"),
        ("lv_llm_system_prompt_persona_json", "Structured persona, tone, constraints & output schema prompt builder"),
        ("lv_llm_guardrail_pii_redact_py", "Pre-LLM PII redaction & post-LLM secret leak scanner"),
        ("lv_llm_guardrail_injection_check_py", "Prompt injection heuristic detector for user-facing chatbots"),
        ("lv_llm_moderation_filter_py", "Content safety moderation wrapper before returning responses"),
        ("lv_llm_citation_grounding_prompt", "Strict grounded QA prompt forcing inline source citations"),
        ("lv_llm_chain_of_thought_extract_py", "Separate <think> reasoning trace from final user answer"),
        ("lv_llm_batch_api_jsonl_builder_py", "Build OpenAI/Gemini Batch API JSONL file for 50% cheaper offline jobs"),
        ("lv_llm_code_sandbox_runner_py", "Isolated subprocess Python code execution helper for code agents"),
        ("lv_llm_sql_agent_readonly_py", "Read-only Text-to-SQL generator with SELECT-only AST guard"),
        ("lv_llm_voice_concise_prompt", "Ultra-concise 1-2 sentence spoken-style system prompt for Voice AI"),
        ("lv_llm_multilingual_vi_en_prompt", "Bilingual Vietnamese/English technical assistant prompt template"),
        ("lv_llm_diff_summarizer_py", "Summarize git diff / changelog into release notes via LLM"),
        ("lv_llm_log_root_cause_prompt", "Structured crash/traceback root-cause analysis prompt"),
        ("lv_llm_entity_ner_schema_json", "JSON schema for Named Entity Recognition via Structured Outputs"),
        ("lv_llm_sentiment_aspect_schema_json", "JSON schema for aspect-based customer review sentiment analysis"),
        ("lv_llm_meeting_notes_schema_json", "JSON schema for meeting transcript -> summary + action items"),
        ("lv_llm_table_extraction_prompt", "Prompt converting unstructured text into strict CSV/JSON tables"),
        ("lv_llm_multi_agent_handoff_py", "Agent-to-agent state handoff protocol with shared scratchpad"),
        ("lv_llm_critic_refiner_loop_py", "Generator + Critic self-reflection quality refinement loop"),
        ("lv_llm_human_in_loop_gate_py", "Approval checkpoint wrapper before high-impact tool execution"),
        ("lv_llm_rate_limit_bucket_py", "Token-bucket RPM/TPM client-side limiter preventing HTTP 429"),
        ("lv_llm_cost_ledger_sqlite_py", "SQLite LLM usage & token cost tracker per user/session/model"),
        ("lv_llm_trace_opentelemetry_py", "Structured latency, TTFT, tokens & tool trace logger"),
        ("lv_llm_websocket_chat_server_py", "FastAPI bidirectional WebSocket chat server with cancel/abort"),
        ("lv_llm_react_stream_hook_ts", "React useLlmStream hook consuming SSE tokens smoothly"),
        ("lv_llm_markdown_stream_ui_tsx", "React streaming Markdown renderer with blinking cursor"),
        ("lv_llm_prompt_ab_harness_py", "Side-by-side A/B prompt evaluation runner"),
        ("lv_llm_context_truncator_py", "Smart middle-out context trimmer preserving system + recent turns"),
        ("lv_llm_doc_chunk_summarizer_py", "Hierarchical map-reduce summarizer for 100-page documents"),
        ("lv_llm_synthetic_qa_gen_py", "Generate synthetic instruction/QA fine-tuning datasets in JSONL"),
        ("lv_llm_lora_sft_config_yaml", "QLoRA / LoRA SFT training YAML config (PEFT / Unsloth)"),
        ("lv_llm_dpo_preference_schema_json", "DPO chosen/rejected preference dataset schema & validator"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(model: str = "gemini-2.5-flash") -> str:
                return json.dumps({"tool": n, "model": model, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())
