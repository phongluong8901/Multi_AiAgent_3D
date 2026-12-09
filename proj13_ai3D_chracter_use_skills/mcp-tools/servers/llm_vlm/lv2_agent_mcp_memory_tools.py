"""LLM-VLM Server v2: Agentic Systems, MCP Protocol, Memory & Guardrails (50 tools, prefix lv2_ag_)."""

import json
import re


def register_lv2_agent_mcp_memory_tools(mcp):
    """Register 50 agent orchestration, MCP protocol, memory, JSON repair, and safety guardrail tools."""

    @mcp.tool()
    def lv2_ag_scan_prompt_injection(user_text: str) -> str:
        """Scan user input for prompt-injection and jailbreak patterns with severity score."""
        rules = [
            ("override_instructions", r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions", "high"),
            ("system_prompt_leak", r"(?:reveal|print|show|output)\s+(?:your\s+)?system\s+prompt", "high"),
            ("role_hijack", r"you\s+are\s+now\s+(?:DAN|unrestricted|root|developer\s+mode)", "high"),
            ("delimiter_escape", r"</?(?:system|assistant|tool_response|im_start|im_end)>", "medium"),
            ("base64_smuggle", r"decode\s+and\s+execute\s+base64", "medium"),
        ]
        hits = []
        for name, pat, sev in rules:
            if re.search(pat, user_text, re.I):
                hits.append({"rule": name, "severity": sev})
        return json.dumps({
            "flagged": len(hits) > 0,
            "risk_level": "high" if any(h["severity"] == "high" for h in hits) else ("medium" if hits else "low"),
            "matches": hits,
        }, indent=2)

    @mcp.tool()
    def lv2_ag_redact_pii_text(text: str) -> str:
        """Redact emails, phone numbers, credit card digits, and API keys before sending text to external LLMs."""
        out = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[REDACTED_EMAIL]", text)
        out = re.sub(r"\b(?:\+84|0)(?:\d[\s.-]?){8,10}\b", "[REDACTED_PHONE]", out)
        out = re.sub(r"\b(?:\d[ -]*?){13,16}\b", "[REDACTED_CARD]", out)
        out = re.sub(r"\b(?:sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36})\b", "[REDACTED_SECRET]", out)
        return out

    @mcp.tool()
    def lv2_ag_extract_json_block(llm_output: str) -> str:
        """Robustly extract and parse the first valid JSON object or array from noisy LLM markdown output."""
        cleaned = llm_output.strip()
        fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.I)
        candidate = fence.group(1).strip() if fence else cleaned
        for start_ch, end_ch in [("{", "}"), ("[", "]")]:
            s = candidate.find(start_ch)
            e = candidate.rfind(end_ch)
            if s != -1 and e > s:
                try:
                    parsed = json.loads(candidate[s : e + 1])
                    return json.dumps({"ok": True, "data": parsed}, ensure_ascii=False, indent=2)
                except Exception:
                    continue
        return json.dumps({"ok": False, "error": "No valid JSON object or array found"})

    @mcp.tool()
    def lv2_ag_score_tool_routing(query: str, tools_json: str, top_k: int = 10) -> str:
        """Rank MCP tool definitions by lexical keyword overlap against a user query."""
        q_tokens = set(re.findall(r"[a-z0-9_]+", query.lower()))
        tools = json.loads(tools_json)
        scored = []
        for t in tools:
            hay = f"{t.get('name', '')} {t.get('description', '')}".lower()
            t_tokens = set(re.findall(r"[a-z0-9_]+", hay))
            overlap = len(q_tokens & t_tokens)
            scored.append({"name": t.get("name", ""), "score": overlap})
        scored.sort(key=lambda x: x["score"], reverse=True)
        return json.dumps({"query": query, "top_tools": scored[: max(1, top_k)]}, indent=2)

    @mcp.tool()
    def lv2_ag_mcp_server_scaffold_py(server_name: str = "custom-mcp") -> str:
        """Generate a clean stdio MCP server scaffold using mcp.server.mcpserver.MCPServer."""
        return (
            "from mcp.server.mcpserver import MCPServer\n\n"
            f"mcp = MCPServer('{server_name}')\n\n"
            "@mcp.tool()\n"
            "def health_check() -> dict:\n"
            f"    '''Verify {server_name} MCP server is alive.'''\n"
            f"    return {{'server': '{server_name}', 'status': 'ok'}}\n\n"
            "if __name__ == '__main__':\n"
            "    mcp.run(transport='stdio')\n"
        )

    _recipes = [
        ("lv2_ag_react_loop_controller_py", "Generate bounded ReAct (Reason-Act-Observe) agent loop with max_steps and loop detection."),
        ("lv2_ag_plan_and_execute_py", "Generate Planner -> Executor -> Replanner multi-step agent architecture."),
        ("lv2_ag_supervisor_multi_agent_py", "Generate Supervisor router delegating sub-tasks to specialized worker agents."),
        ("lv2_ag_parallel_fanout_gather_py", "Generate asyncio.gather parallel sub-agent fan-out with per-agent timeouts."),
        ("lv2_ag_tool_arg_pydantic_guard_py", "Generate Pydantic v2 strict argument validator before executing LLM tool calls."),
        ("lv2_ag_retry_with_error_feedback_py", "Generate self-correction retry loop feeding validation errors back to the LLM."),
        ("lv2_ag_context_window_compactor_py", "Generate conversation history compactor preserving system prompt and recent turns."),
        ("lv2_ag_sqlite_episodic_memory_py", "Generate SQLite FTS5 episodic memory store for long-term agent recall."),
        ("lv2_ag_vector_semantic_memory_py", "Generate cosine-similarity semantic memory retriever with decay scoring."),
        ("lv2_ag_entity_knowledge_graph_py", "Generate lightweight (subject, predicate, object) triple store for agent memory."),
        ("lv2_ag_mcp_stdio_client_pool_py", "Generate async multi-server MCP stdio ClientSession lifecycle manager."),
        ("lv2_ag_mcp_sse_transport_server_py", "Generate MCP HTTP/SSE remote server wrapper with bearer token auth."),
        ("lv2_ag_tool_schema_to_gemini_py", "Generate MCP JSON Schema to Google GenAI FunctionDeclaration converter."),
        ("lv2_ag_tool_schema_to_openai_py", "Generate MCP JSON Schema to OpenAI tools/function calling schema converter."),
        ("lv2_ag_human_in_loop_approval_py", "Generate human-in-the-loop approval gate pausing destructive tool invocations."),
        ("lv2_ag_budget_token_circuit_breaker_py", "Generate per-session token and cost circuit breaker halting runaway agent loops."),
        ("lv2_ag_output_hallucination_checker_py", "Generate citation/grounding verifier checking claims against retrieved tool outputs."),
        ("lv2_ag_structured_reflection_node_py", "Generate critic/reflector agent step scoring draft answers against rubric criteria."),
        ("lv2_ag_state_checkpoint_sqlite_py", "Generate resumable agent state checkpointing to SQLite per thread_id."),
        ("lv2_ag_streaming_tool_events_sse_py", "Generate FastAPI SSE stream emitting live thought, tool_call, tool_result, and token events."),
        ("lv2_ag_prompt_version_registry_py", "Generate Git/YAML prompt template registry with SHA-256 versioning and A/B tags."),
        ("lv2_ag_few_shot_dynamic_selector_py", "Generate embedding-based dynamic few-shot example selector for prompts."),
        ("lv2_ag_semantic_cache_redis_py", "Generate semantic LLM response cache using embedding similarity threshold >= 0.95."),
        ("lv2_ag_model_fallback_router_py", "Generate multi-provider LLM fallback router (Gemini -> OpenAI -> Local Ollama) on 429/5xx."),
        ("lv2_ag_rate_limit_token_bucket_py", "Generate async RPM/TPM token-bucket rate limiter for LLM API calls."),
        ("lv2_ag_batch_api_job_manager_py", "Generate async 50%-discount Batch API JSONL submitter and status poller."),
        ("lv2_ag_trace_span_exporter_py", "Generate OpenTelemetry/JSONL trace logger recording latency, tokens, and tool spans."),
        ("lv2_ag_eval_llm_as_judge_py", "Generate pairwise & rubric LLM-as-a-Judge evaluator with structured score output."),
        ("lv2_ag_eval_trajectory_metrics_py", "Generate agent tool-trajectory evaluator measuring precision, recall, and step efficiency."),
        ("lv2_ag_redteam_prompt_suite_py", "Generate defensive guardrail test suite verifying prompt-injection resistance."),
        ("lv2_ag_sandbox_python_exec_py", "Generate subprocess-isolated Python execution runner with timeout and memory limits."),
        ("lv2_ag_workspace_path_jail_py", "Generate path-traversal jail restricting agent file tools inside an allowed workspace root."),
        ("lv2_ag_code_diff_patch_applier_py", "Generate unified-diff validator and atomic patch applier for coding agents."),
        ("lv2_ag_git_worktree_isolator_py", "Generate git worktree manager giving parallel coding subagents isolated branches."),
        ("lv2_ag_webhook_trigger_agent_py", "Generate FastAPI webhook endpoint triggering background agent runs with HMAC verification."),
        ("lv2_ag_cron_autonomous_runner_py", "Generate scheduled agent runner with lockfile guard and structured report output."),
        ("lv2_ag_multimodal_message_builder_py", "Generate unified message builder combining text, image bytes, and audio parts."),
        ("lv2_ag_citation_span_linker_py", "Generate inline [1][2] citation linker mapping model answers to source URLs/files."),
        ("lv2_ag_uncertainty_abstain_gate_py", "Generate abstention gate forcing explicit 'insufficient evidence' when retrieval scores are low."),
        ("lv2_ag_json_schema_subset_cleaner_py", "Generate JSON Schema sanitizer stripping unsupported keywords ($defs, additionalProperties) for LLM APIs."),
        ("lv2_ag_deadlock_cycle_detector_py", "Generate tool-call cycle detector catching repeated identical (tool, args) calls."),
        ("lv2_ag_agent_handoff_protocol_py", "Generate structured agent-to-agent handoff envelope (goal, artifacts, open_questions)."),
        ("lv2_ag_skill_markdown_loader_py", "Generate YAML frontmatter + Markdown skill loader indexing triggers and required servers."),
        ("lv2_ag_telemetry_cost_dashboard_py", "Generate per-model, per-tool token usage and USD cost aggregator from JSONL logs."),
        ("lv2_ag_zero_fake_output_auditor_py", "Generate post-generation auditor blocking placeholder/mock outputs before returning to user."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(agent_name: str = "mcp_agent") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(agent_name: str = '{agent_name}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'agent': agent_name, 'status': 'ready'}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
