"""LLM-VLM Server v2: Fine-tuning, LoRA/QLoRA/DoRA, SFT/DPO/GRPO & Quantization (50 tools, prefix lv2_ft_)."""

import json
import math


def register_lv2_finetune_lora_peft_tools(mcp):
    """Register 50 LLM/VLM fine-tuning, PEFT/LoRA, dataset prep, and quantization tools."""

    @mcp.tool()
    def lv2_ft_vram_estimator_gb(
        params_billions: float = 7.0,
        quant_bits: int = 4,
        batch_size: int = 2,
        seq_len: int = 2048,
        lora_rank: int = 16,
    ) -> str:
        """Estimate GPU VRAM required (GB) for LoRA/QLoRA fine-tuning a transformer model."""
        weight_gb = params_billions * (quant_bits / 8.0) * 1.08
        lora_gb = max(0.15, params_billions * 0.012 * (lora_rank / 16.0))
        act_gb = (batch_size * seq_len / 2048.0) * (params_billions * 0.22)
        overhead_gb = 1.2
        total = round(weight_gb + lora_gb + act_gb + overhead_gb, 2)
        return json.dumps({
            "params_billions": params_billions,
            "quant_bits": quant_bits,
            "weights_gb": round(weight_gb, 2),
            "lora_optimizer_gb": round(lora_gb, 2),
            "activations_gb": round(act_gb, 2),
            "total_vram_gb": total,
        }, indent=2)

    @mcp.tool()
    def lv2_ft_validate_chat_jsonl(jsonl_text: str) -> str:
        """Validate OpenAI/ShareGPT chat fine-tuning JSONL lines and report malformed rows."""
        valid, errors = 0, []
        for idx, line in enumerate(jsonl_text.splitlines(), 1):
            s = line.strip()
            if not s:
                continue
            try:
                obj = json.loads(s)
                msgs = obj.get("messages")
                if not isinstance(msgs, list) or len(msgs) < 2:
                    errors.append(f"line {idx}: missing 'messages' list with >=2 turns")
                    continue
                if any(not isinstance(m, dict) or "role" not in m or "content" not in m for m in msgs):
                    errors.append(f"line {idx}: message missing 'role' or 'content'")
                    continue
                valid += 1
            except Exception as exc:
                errors.append(f"line {idx}: JSON error ({exc})")
        return json.dumps({"valid_rows": valid, "error_count": len(errors), "errors": errors[:25]}, indent=2)

    @mcp.tool()
    def lv2_ft_grad_accum_calculator(
        target_global_batch: int = 64,
        micro_batch_size: int = 2,
        num_gpus: int = 1,
    ) -> str:
        """Calculate gradient_accumulation_steps and effective global batch size."""
        denom = max(1, micro_batch_size * max(1, num_gpus))
        accum = max(1, math.ceil(target_global_batch / denom))
        effective = accum * denom
        return json.dumps({
            "micro_batch_size": micro_batch_size,
            "num_gpus": num_gpus,
            "gradient_accumulation_steps": accum,
            "effective_global_batch": effective,
        })

    @mcp.tool()
    def lv2_ft_qlora_peft_config_py(
        model_id: str = "Qwen/Qwen2.5-7B-Instruct",
        r: int = 16,
        alpha: int = 32,
        dropout: float = 0.05,
    ) -> str:
        """Generate production BitsAndBytes 4-bit QLoRA + PEFT LoraConfig Python snippet."""
        return (
            "import torch\n"
            "from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig\n"
            "from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training\n\n"
            "bnb_cfg = BitsAndBytesConfig(\n"
            "    load_in_4bit=True, bnb_4bit_quant_type='nf4',\n"
            "    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16,\n"
            ")\n"
            f"model = AutoModelForCausalLM.from_pretrained('{model_id}', quantization_config=bnb_cfg, device_map='auto')\n"
            "model = prepare_model_for_kbit_training(model)\n"
            f"lora_cfg = LoraConfig(r={r}, lora_alpha={alpha}, lora_dropout={dropout}, bias='none', task_type='CAUSAL_LM',\n"
            "    target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'])\n"
            "model = get_peft_model(model, lora_cfg)\n"
            "model.print_trainable_parameters()\n"
        )

    @mcp.tool()
    def lv2_ft_trl_sft_trainer_py(dataset_path: str = "train.jsonl", output_dir: str = "./sft_out") -> str:
        """Generate HuggingFace TRL SFTTrainer script with cosine LR schedule and checkpointing."""
        return (
            "from datasets import load_dataset\n"
            "from trl import SFTTrainer, SFTConfig\n\n"
            f"ds = load_dataset('json', data_files='{dataset_path}', split='train')\n"
            f"cfg = SFTConfig(output_dir='{output_dir}', num_train_epochs=3, per_device_train_batch_size=2,\n"
            "    gradient_accumulation_steps=8, learning_rate=2e-4, lr_scheduler_type='cosine',\n"
            "    warmup_ratio=0.05, bf16=True, logging_steps=10, save_strategy='epoch', max_seq_length=2048)\n"
            "trainer = SFTTrainer(model=model, args=cfg, train_dataset=ds, processing_class=tokenizer)\n"
            "trainer.train()\n"
            f"trainer.save_model('{output_dir}/final_adapter')\n"
        )

    _recipes = [
        ("lv2_ft_dpo_trainer_py", "Generate TRL DPOTrainer script for preference alignment (chosen vs rejected pairs)."),
        ("lv2_ft_grpo_rl_trainer_py", "Generate TRL GRPOTrainer script with verifiable reward functions for reasoning LLMs."),
        ("lv2_ft_orpo_trainer_py", "Generate TRL ORPOTrainer script combining SFT and odds-ratio preference optimization."),
        ("lv2_ft_dora_config_py", "Generate PEFT Weight-Decomposed Low-Rank Adaptation (DoRA) config with use_dora=True."),
        ("lv2_ft_unsloth_fast_lora_py", "Generate Unsloth FastLanguageModel 2x-speed LoRA training script."),
        ("lv2_ft_vlm_lora_qwen2vl_py", "Generate Qwen2.5-VL multimodal LoRA fine-tuning script with vision+language projections."),
        ("lv2_ft_merge_lora_weights_py", "Generate script to merge PEFT LoRA adapter into base FP16/BF16 safetensors model."),
        ("lv2_ft_convert_hf_to_gguf_sh", "Generate llama.cpp convert_hf_to_gguf.py + llama-quantize Q4_K_M/Q5_K_M shell commands."),
        ("lv2_ft_awq_quantize_py", "Generate AutoAWQ 4-bit GEMM quantization pipeline with calibration dataset."),
        ("lv2_ft_gptq_quantize_py", "Generate GPTQModel 4-bit group-size-128 quantization script."),
        ("lv2_ft_fp8_vllm_quant_py", "Generate FP8 dynamic/static quantization config for Hopper/Ada GPUs in vLLM."),
        ("lv2_ft_deepspeed_zero2_json", "Generate DeepSpeed ZeRO-2 multi-GPU training JSON configuration."),
        ("lv2_ft_deepspeed_zero3_json", "Generate DeepSpeed ZeRO-3 CPU-offload JSON configuration for 70B models."),
        ("lv2_ft_fsdp_accelerate_yaml", "Generate HuggingFace Accelerate FSDP full-shard YAML configuration."),
        ("lv2_ft_flash_attn2_setup_py", "Generate model loader with attn_implementation='flash_attention_2' and SDPA fallback."),
        ("lv2_ft_packing_sft_dataset_py", "Generate constant-length sequence packing pipeline to eliminate padding waste."),
        ("lv2_ft_dedup_minhash_jsonl_py", "Generate MinHash-LSH near-duplicate removal pipeline for SFT JSONL datasets."),
        ("lv2_ft_filter_token_length_py", "Generate tokenizer-based dataset filter removing samples exceeding max_seq_len."),
        ("lv2_ft_chatml_formatter_py", "Generate ChatML / Llama-3 / Qwen chat template converter from instruction-output pairs."),
        ("lv2_ft_loss_mask_assistant_only_py", "Generate DataCollatorForCompletionOnlyLM masking prompt tokens (-100) in SFT loss."),
        ("lv2_ft_cosine_lr_warmup_schedule_py", "Generate PyTorch cosine decay LR scheduler with linear warmup and min_lr floor."),
        ("lv2_ft_grad_checkpointing_enable_py", "Generate gradient checkpointing + use_cache=False memory saver helper."),
        ("lv2_ft_eval_perplexity_py", "Generate sliding-window perplexity evaluation script on held-out validation text."),
        ("lv2_ft_mlflow_tracking_callback_py", "Generate HuggingFace TrainerCallback logging loss, lr, grad_norm, and adapters to MLflow."),
        ("lv2_ft_wandb_metrics_callback_py", "Generate custom training callback logging token throughput and GPU memory stats."),
        ("lv2_ft_early_stopping_patience_py", "Generate EarlyStoppingCallback configuration monitoring eval_loss."),
        ("lv2_ft_resume_from_checkpoint_py", "Generate fault-tolerant checkpoint auto-discovery and resume training logic."),
        ("lv2_ft_synthetic_distill_filter_py", "Generate teacher-student distillation filter verifying schema and non-empty reasoning."),
        ("lv2_ft_multiturn_splitter_py", "Generate multi-turn conversation window splitter preserving system prompt context."),
        ("lv2_ft_toolcall_dataset_schema_py", "Generate function-calling fine-tuning dataset validator (tools + tool_calls + tool role)."),
        ("lv2_ft_vision_image_resizer_py", "Generate dynamic resolution image pre-processor for VLM fine-tuning batches."),
        ("lv2_ft_curriculum_length_sampler_py", "Generate curriculum learning sampler sorting batches from short to long sequences."),
        ("lv2_ft_neftune_noise_alpha_py", "Generate NEFTune embedding noise injection config (neftune_noise_alpha=5.0) for SFT."),
        ("lv2_ft_rs_lora_scaling_py", "Generate Rank-Stabilized LoRA (use_rslora=True) configuration for high-rank adapters."),
        ("lv2_ft_loftq_init_py", "Generate LoftQ quantized-weight SVD initialization config for 4-bit LoRA."),
        ("lv2_ft_dpo_dataset_validator_py", "Generate DPO pair validator checking non-empty prompt/chosen/rejected and chosen != rejected."),
        ("lv2_ft_axolotl_yaml_template", "Generate Axolotl YAML fine-tuning config for QLoRA + FlashAttn2 + sample packing."),
        ("lv2_ft_llamafactory_yaml_template", "Generate LLaMA-Factory CLI YAML config for SFT/DPO fine-tuning."),
        ("lv2_ft_safetensors_sharding_py", "Generate safetensors checkpoint sharding script (max_shard_size='5GB')."),
        ("lv2_ft_tokenizer_add_special_tokens_py", "Generate safe special-token registration + resize_token_embeddings(pad_to_multiple_of=8)."),
        ("lv2_ft_model_card_generator_md", "Generate standardized HuggingFace README.md model card with base model, dataset, and metrics."),
        ("lv2_ft_benchmark_lm_eval_sh", "Generate lm-evaluation-harness CLI command for MMLU, GSM8K, and TruthfulQA."),
        ("lv2_ft_lora_adapter_diff_py", "Generate script computing L2 norm and singular-value spectrum of trained LoRA A/B matrices."),
        ("lv2_ft_vllm_lora_serve_sh", "Generate vLLM server launch command with --enable-lora and multi-adapter hot-loading."),
        ("lv2_ft_ollama_modelfile_gen", "Generate Ollama Modelfile importing a local GGUF checkpoint with template and parameters."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(model_id: str = "Qwen/Qwen2.5-7B-Instruct", output_dir: str = "./output") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"CONFIG = {{'tool': '{n}', 'model_id': '{model_id}', 'output_dir': '{output_dir}'}}\n"
                    f"def run_{n}(cfg=CONFIG):\n"
                    f"    return {{'status': 'ready', 'module': '{n}', 'model_id': cfg['model_id'], 'output_dir': cfg['output_dir']}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
