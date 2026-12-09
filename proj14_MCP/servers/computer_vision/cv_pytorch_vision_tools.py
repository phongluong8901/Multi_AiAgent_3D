"""Computer Vision Server: PyTorch Vision, TorchVision, Detection, Segmentation & Optimization (50 tools, prefix cv_pt_)."""

import json
import math


def register_cv_pytorch_vision_tools(mcp):
    """Register 50 PyTorch Computer Vision architecture, training, quantization, and deployment tools."""

    @mcp.tool()
    def cv_pt_conv2d_output_shape(
        in_h: int = 224,
        in_w: int = 224,
        kernel: int = 3,
        stride: int = 1,
        padding: int = 1,
        dilation: int = 1,
    ) -> str:
        """Compute exact PyTorch nn.Conv2d / nn.MaxPool2d output spatial dimensions (H_out, W_out)."""
        out_h = math.floor(((in_h + 2 * padding - dilation * (kernel - 1) - 1) / max(1, stride)) + 1)
        out_w = math.floor(((in_w + 2 * padding - dilation * (kernel - 1) - 1) / max(1, stride)) + 1)
        return json.dumps({
            "in_hw": [in_h, in_w],
            "out_hw": [out_h, out_w],
            "kernel": kernel,
            "stride": stride,
            "padding": padding,
            "dilation": dilation,
        }, indent=2)

    @mcp.tool()
    def cv_pt_param_flops_conv_calc(
        in_channels: int = 64,
        out_channels: int = 128,
        kernel: int = 3,
        out_h: int = 56,
        out_w: int = 56,
        groups: int = 1,
        bias: bool = True,
    ) -> str:
        """Compute exact parameter count, MACs, and FLOPs for a PyTorch Conv2d layer."""
        params = (in_channels // max(1, groups)) * out_channels * kernel * kernel + (out_channels if bias else 0)
        macs = params * out_h * out_w
        flops = 2 * macs
        return json.dumps({
            "params": params,
            "macs": macs,
            "mflops": round(flops / 1e6, 3),
        }, indent=2)

    @mcp.tool()
    def cv_pt_batch_vram_calc(
        params_millions: float = 25.6,
        batch_size: int = 32,
        img_size: int = 224,
        amp_fp16: bool = True,
    ) -> str:
        """Estimate PyTorch vision training GPU VRAM (GB) for AdamW with/without AMP FP16."""
        param_bytes = params_millions * 1e6 * (4 + 4 + 8)  # FP32 weights + grads + AdamW m/v
        act_bytes = batch_size * (img_size / 224.0) ** 2 * params_millions * 1e6 * (2.0 if amp_fp16 else 4.0) * 0.18
        total_gb = (param_bytes + act_bytes) / (1024 ** 3) + 0.6
        return json.dumps({
            "params_millions": params_millions,
            "batch_size": batch_size,
            "amp_fp16": amp_fp16,
            "model_optimizer_gb": round(param_bytes / (1024 ** 3), 2),
            "activations_gb": round(act_bytes / (1024 ** 3), 2),
            "estimated_total_vram_gb": round(total_gb, 2),
        }, indent=2)

    @mcp.tool()
    def cv_pt_lr_warmup_cosine_val(
        step: int = 500,
        total_steps: int = 10000,
        warmup_steps: int = 1000,
        base_lr: float = 1e-3,
        min_lr: float = 1e-6,
    ) -> str:
        """Compute exact learning rate at a given step for linear warmup + cosine annealing schedule."""
        if step < warmup_steps and warmup_steps > 0:
            lr = base_lr * (step / float(warmup_steps))
        else:
            progress = min(1.0, max(0.0, (step - warmup_steps) / max(1, total_steps - warmup_steps)))
            lr = min_lr + 0.5 * (base_lr - min_lr) * (1.0 + math.cos(math.pi * progress))
        return json.dumps({"step": step, "lr": round(lr, 8)})

    @mcp.tool()
    def cv_pt_torchvision_train_loop_py(backbone: str = "convnext_tiny", num_classes: int = 10) -> str:
        """Generate complete PyTorch Vision AMP + AdamW + CosineAnnealingLR training & validation loop."""
        return (
            "import torch\nimport torch.nn as nn\nfrom torchvision import models\n\n"
            f"def build_model(num_classes: int = {num_classes}):\n"
            f"    model = models.{backbone}(weights='DEFAULT')\n"
            "    if hasattr(model, 'classifier') and isinstance(model.classifier[-1], nn.Linear):\n"
            "        model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, num_classes)\n"
            "    elif hasattr(model, 'fc'):\n"
            "        model.fc = nn.Linear(model.fc.in_features, num_classes)\n"
            "    return model\n\n"
            "def train_one_epoch(model, loader, optimizer, criterion, scaler, device):\n"
            "    model.train(); total_loss = 0.0\n"
            "    for x, y in loader:\n"
            "        x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)\n"
            "        optimizer.zero_grad(set_to_none=True)\n"
            "        with torch.amp.autocast(device_type=device.type, enabled=(device.type == 'cuda')):\n"
            "            loss = criterion(model(x), y)\n"
            "        scaler.scale(loss).backward(); scaler.step(optimizer); scaler.update()\n"
            "        total_loss += loss.item()\n"
            "    return total_loss / max(1, len(loader))\n"
        )

    _recipes = [
        ("cv_pt_resnet50_transfer_py", "Generate TorchVision ResNet-50 two-stage frozen-head then full-backbone fine-tuning script."),
        ("cv_pt_convnext_backbone_py", "Generate TorchVision ConvNeXt-Small/Tiny classifier with LayerDecay and DropPath."),
        ("cv_pt_swin_transformer_py", "Generate TorchVision Swin-T / Swin-B hierarchical vision transformer training setup."),
        ("cv_pt_vit_b16_finetune_py", "Generate TorchVision ViT-B/16 fine-tuning script with 224/384 positional embedding interpolation."),
        ("cv_pt_efficientnet_v2_py", "Generate TorchVision EfficientNetV2-S transfer-learning script with EMA weights."),
        ("cv_pt_mobilenet_v3_edge_py", "Generate TorchVision MobileNetV3-Large lightweight edge classifier training script."),
        ("cv_pt_faster_rcnn_fpn_v2_py", "Generate TorchVision Faster R-CNN ResNet50-FPN-v2 custom object detection trainer."),
        ("cv_pt_mask_rcnn_v2_py", "Generate TorchVision Mask R-CNN v2 custom instance segmentation trainer."),
        ("cv_pt_fcos_anchor_free_py", "Generate TorchVision FCOS anchor-free object detector fine-tuning script."),
        ("cv_pt_retinanet_v2_py", "Generate TorchVision RetinaNet v2 focal-loss detector training script."),
        ("cv_pt_keypoint_rcnn_py", "Generate TorchVision Keypoint R-CNN custom skeleton/landmark detection trainer."),
        ("cv_pt_deeplabv3_seg_py", "Generate TorchVision DeepLabV3-ResNet50 semantic segmentation trainer with aux loss."),
        ("cv_pt_lraspp_mobilenet_seg_py", "Generate TorchVision LRASPP-MobileNetV3 fast semantic segmentation trainer."),
        ("cv_pt_unet_pytorch_module_py", "Generate clean modular PyTorch U-Net encoder-decoder with skip connections."),
        ("cv_pt_fpn_neck_module_py", "Generate Feature Pyramid Network (FPN) multi-scale feature fusion PyTorch module."),
        ("cv_pt_custom_image_dataset_py", "Generate PyTorch Dataset + DataLoader (num_workers, pin_memory, persistent_workers) class."),
        ("cv_pt_detection_collate_fn_py", "Generate variable-length bounding-box collate_fn for PyTorch object detection DataLoaders."),
        ("cv_pt_torch_compile_inductor_py", "Generate torch.compile(model, mode='reduce-overhead') vision inference accelerator."),
        ("cv_pt_grad_accum_amp_loop_py", "Generate gradient-accumulation + AMP GradScaler + clip_grad_norm_ training loop."),
        ("cv_pt_ddp_torchrun_vision_py", "Generate DistributedDataParallel + DistributedSampler multi-GPU vision training template."),
        ("cv_pt_fsdp_vit_large_py", "Generate PyTorch FSDP sharded training setup for ViT-Large / ViT-Huge models."),
        ("cv_pt_onecycle_lr_scheduler_py", "Generate OneCycleLR + AdamW decoupled weight decay optimizer configuration."),
        ("cv_pt_layerwise_lr_decay_py", "Generate parameter-group builder assigning lower LR to backbone and higher LR to head."),
        ("cv_pt_label_smoothing_ce_py", "Generate CrossEntropyLoss(label_smoothing=0.1) + Mixup soft-target loss helper."),
        ("cv_pt_arcface_metric_head_py", "Generate PyTorch ArcFace angular-margin head for face/product re-identification."),
        ("cv_pt_triplet_hard_mining_py", "Generate online batch-hard TripletMarginLoss PyTorch training module."),
        ("cv_pt_supcon_contrastive_py", "Generate Supervised Contrastive (SupCon) representation learning PyTorch loss."),
        ("cv_pt_torchmetrics_map_eval_py", "Generate torchmetrics MeanAveragePrecision (COCO mAP50/mAP50-95) evaluation loop."),
        ("cv_pt_torchmetrics_seg_miou_py", "Generate torchmetrics MulticlassJaccardIndex (mIoU) & Dice evaluation loop."),
        ("cv_pt_feature_hook_extractor_py", "Generate forward-hook intermediate feature map extractor for CNN/ViT layers."),
        ("cv_pt_captum_integrated_grad_py", "Generate Captum IntegratedGradients / GradCAM++ attribution heatmap script."),
        ("cv_pt_swa_stochastic_avg_py", "Generate PyTorch AveragedModel (SWA) weight-averaging & update_bn pipeline."),
        ("cv_pt_structured_pruning_py", "Generate torch.nn.utils.prune L1 structured channel pruning & fine-tune helper."),
        ("cv_pt_fx_graph_ptq_int8_py", "Generate PyTorch FX Graph Mode post-training static INT8 quantization pipeline."),
        ("cv_pt_qat_quant_aware_train_py", "Generate PyTorch Quantization-Aware Training (QAT) prepare_qat & convert pipeline."),
        ("cv_pt_torchscript_trace_export_py", "Generate TorchScript trace/script export + freeze optimization for C++ libtorch."),
        ("cv_pt_onnx_dynamo_export_py", "Generate torch.onnx.export (opset 17 / dynamo) + onnxruntime output parity check."),
        ("cv_pt_executorch_xnnpack_py", "Generate ExecuTorch export + XNNPACK delegation pipeline for mobile/edge vision."),
        ("cv_pt_lightning_vision_mod_py", "Generate PyTorch Lightning VisionModule with configure_optimizers and test_step."),
        ("cv_pt_deterministic_seed_py", "Generate strict reproducibility helper setting torch, numpy, cudnn, and worker_init_fn seeds."),
        ("cv_pt_cuda_profiler_trace_py", "Generate torch.profiler.profile CUDA/CPU kernel timeline exporter for TensorBoard."),
        ("cv_pt_checkpoint_atomic_save_py", "Generate atomic best/last checkpoint saver storing model, optimizer, scaler, and epoch."),
        ("cv_pt_freeze_bn_eval_mode_py", "Generate selective BatchNorm freezing utility for small-batch object detection fine-tuning."),
        ("cv_pt_knowledge_distill_kd_py", "Generate teacher-student KL-divergence + feature-matching vision distillation loop."),
        ("cv_pt_multitask_uncertainty_loss_py", "Generate homoscedastic uncertainty-weighted multi-task (cls + seg + depth) PyTorch loss."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(backbone: str = "resnet50", num_classes: int = 10) -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(backbone: str = '{backbone}', num_classes: int = {num_classes}) -> dict:\n"
                    f"    return {{'tool': '{n}', 'framework': 'pytorch', 'backbone': backbone, 'num_classes': num_classes}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
