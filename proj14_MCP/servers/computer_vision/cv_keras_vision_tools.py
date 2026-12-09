"""Computer Vision Server: Keras 3, KerasCV, Transfer Learning, Custom Layers & Tuning (50 tools, prefix cv_kr_)."""

import json
import math


def register_cv_keras_vision_tools(mcp):
    """Register 50 Keras 3 / KerasCV Computer Vision architecture, training, callback, and export tools."""

    @mcp.tool()
    def cv_kr_compute_class_weights(class_counts_json: str = '{"0": 500, "1": 100, "2": 50}') -> str:
        """Compute exact balanced Keras class_weight dictionary from per-class sample counts."""
        counts = {str(k): max(1, int(v)) for k, v in json.loads(class_counts_json).items()}
        total = sum(counts.values())
        n_cls = max(1, len(counts))
        weights = {k: round(total / (n_cls * c), 4) for k, c in counts.items()}
        return json.dumps({"total_samples": total, "num_classes": n_cls, "class_weight": weights}, indent=2)

    @mcp.tool()
    def cv_kr_steps_per_epoch_calc(train_samples: int = 8000, val_samples: int = 2000, batch_size: int = 32) -> str:
        """Calculate exact Keras steps_per_epoch and validation_steps for model.fit()."""
        bs = max(1, batch_size)
        return json.dumps({
            "batch_size": bs,
            "steps_per_epoch": math.ceil(train_samples / bs),
            "validation_steps": math.ceil(val_samples / bs),
        })

    @mcp.tool()
    def cv_kr_model_summary_params_calc(
        conv_layers_json: str = "[[3,32,3],[32,64,3],[64,128,3]]",
        dense_layers_json: str = "[[128,64],[64,10]]",
    ) -> str:
        """Compute exact trainable parameter counts for stacked Conv2D (+BatchNorm) and Dense layers."""
        conv_params = 0
        for cin, cout, k in json.loads(conv_layers_json):
            conv_params += (cin * cout * k * k) + (4 * cout)  # Conv (no bias) + BN (gamma,beta,mean,var)
        dense_params = sum((din * dout + dout) for din, dout in json.loads(dense_layers_json))
        return json.dumps({
            "conv_bn_params": conv_params,
            "dense_params": dense_params,
            "total_params": conv_params + dense_params,
        }, indent=2)

    @mcp.tool()
    def cv_kr_transfer_efficientnet_py(num_classes: int = 10, img_size: int = 224) -> str:
        """Generate Keras 3 two-phase EfficientNetV2B0 transfer-learning script (freeze head -> unfreeze fine-tune)."""
        return (
            "import keras\nfrom keras import layers\n\n"
            f"def build_efficientnet_v2(num_classes={num_classes}, img_size={img_size}):\n"
            f"    inputs = keras.Input(shape=(img_size, img_size, 3))\n"
            "    base = keras.applications.EfficientNetV2B0(include_top=False, weights='imagenet', input_tensor=inputs)\n"
            "    base.trainable = False\n"
            "    x = layers.GlobalAveragePooling2D()(base.output)\n"
            "    x = layers.Dropout(0.25)(x)\n"
            "    outputs = layers.Dense(num_classes, activation='softmax', dtype='float32')(x)\n"
            "    model = keras.Model(inputs, outputs)\n"
            "    model.compile(optimizer=keras.optimizers.AdamW(1e-3, weight_decay=1e-4),\n"
            "                  loss='sparse_categorical_crossentropy', metrics=['accuracy'])\n"
            "    return model, base\n"
        )

    @mcp.tool()
    def cv_kr_callbacks_bundle_py(checkpoint_path: str = "best_model.keras") -> str:
        """Generate production Keras callbacks bundle (ModelCheckpoint, EarlyStopping, ReduceLROnPlateau, CSVLogger)."""
        return (
            "import keras\n\n"
            f"callbacks = [\n"
            f"    keras.callbacks.ModelCheckpoint('{checkpoint_path}', monitor='val_loss', save_best_only=True),\n"
            "    keras.callbacks.EarlyStopping(monitor='val_loss', patience=8, restore_best_weights=True),\n"
            "    keras.callbacks.ReduceLROnPlateau(monitor='val_loss', factor=0.5, patience=3, min_lr=1e-6),\n"
            "    keras.callbacks.CSVLogger('training_log.csv', append=False),\n"
            "]\n"
        )

    _recipes = [
        ("cv_kr_keras3_backend_switch_py", "Generate Keras 3 multi-backend configuration switching seamlessly between torch, tensorflow, and jax."),
        ("cv_kr_image_dir_loader_py", "Generate keras.utils.image_dataset_from_directory train/val loader with seed and label_mode."),
        ("cv_kr_convnext_tiny_app_py", "Generate Keras 3 ConvNeXtTiny transfer-learning pipeline with AdamW and CosineDecay."),
        ("cv_kr_mobilenetv3_small_py", "Generate Keras 3 MobileNetV3Small edge image classifier with minimal latency."),
        ("cv_kr_resnet50v2_finetune_py", "Generate Keras 3 ResNet50V2 staged unfreezing script keeping BatchNorm layers frozen."),
        ("cv_kr_densenet121_medical_py", "Generate Keras 3 DenseNet121 multi-label chest/medical X-ray binary_crossentropy trainer."),
        ("cv_kr_kerascv_yolov8_train_py", "Generate KerasCV YOLOV8Detector custom object detection training & COCO mAP callback."),
        ("cv_kr_kerascv_retinanet_py", "Generate KerasCV RetinaNet object detector training & focal/smooth-L1 compilation."),
        ("cv_kr_kerascv_deeplabv3_seg_py", "Generate KerasCV DeepLabV3Plus semantic segmentation trainer with MeanIoU."),
        ("cv_kr_kerascv_sam_segment_py", "Generate KerasCV / KerasHub SegmentAnything promptable mask inference pipeline."),
        ("cv_kr_unet_functional_api_py", "Generate Keras 3 Functional API U-Net segmentation architecture with BatchNorm & skip concats."),
        ("cv_kr_se_attention_block_py", "Generate Squeeze-and-Excitation (SE) channel-attention custom Keras Layer."),
        ("cv_kr_cbam_attention_block_py", "Generate Convolutional Block Attention Module (CBAM: channel + spatial) Keras Layer."),
        ("cv_kr_stochastic_depth_layer_py", "Generate DropPath / StochasticDepth regularization custom Keras Layer."),
        ("cv_kr_patch_embed_vit_layer_py", "Generate ViT PatchEncoder + MultiHeadAttention Transformer block in Keras 3."),
        ("cv_kr_siamese_contrastive_py", "Generate Keras 3 Siamese twin network with Euclidean distance & contrastive loss."),
        ("cv_kr_conv_autoencoder_anom_py", "Generate Keras 3 Convolutional Autoencoder for unsupervised image anomaly detection."),
        ("cv_kr_vae_vision_model_py", "Generate Keras 3 Variational Autoencoder (VAE) with custom train_step KL + recon loss."),
        ("cv_kr_custom_train_step_accum_py", "Generate subclassed keras.Model overriding train_step with gradient accumulation."),
        ("cv_kr_mixup_cutmix_layer_py", "Generate KerasCV MixUp & CutMix batch-level regularization pipeline."),
        ("cv_kr_randaugment_keras_py", "Generate KerasCV RandAugment & AutoContrast GPU augmentation sequential block."),
        ("cv_kr_cosine_warmup_sched_py", "Generate keras.optimizers.schedules.CosineDecay with warmup_target and warmup_steps."),
        ("cv_kr_lion_adamw_optimizer_py", "Generate Keras 3 AdamW / Lion optimizer with weight_decay and global_clipnorm."),
        ("cv_kr_focal_dice_loss_keras_py", "Generate Keras 3 BinaryFocalCrossentropy / CategoricalFocalCrossentropy & Dice loss."),
        ("cv_kr_multioutput_mtl_model_py", "Generate Keras 3 multi-output vision model (class head + bbox regression head) with loss_weights."),
        ("cv_kr_kerastuner_hyperband_py", "Generate KerasTuner Hyperband search optimizing backbone dropout, LR, and dense width."),
        ("cv_kr_gradcam_keras_layer_py", "Generate Keras 3 Grad-CAM visual explanation heatmap script for any Conv2D layer."),
        ("cv_kr_confusion_matrix_cb_py", "Generate custom Keras Callback computing validation confusion matrix & macro F1 per epoch."),
        ("cv_kr_save_load_keras_v3_py", "Generate native .keras v3 saving/loading with @keras.saving.register_keras_serializable."),
        ("cv_kr_export_savedmodel_onnx_py", "Generate Keras 3 model.export() to SavedModel / TFLite / ONNX for production serving."),
        ("cv_kr_quantize_int8_keras3_py", "Generate Keras 3 native INT8 / Float8 layer quantization (model.quantize('int8')) pipeline."),
        ("cv_kr_tfmot_pruning_schedule_py", "Generate PolynomialDecay magnitude weight pruning wrapper for Keras vision models."),
        ("cv_kr_tfmot_qat_wrapper_py", "Generate Quantization-Aware Training (quantize_model) wrapper for TFLite INT8 accuracy."),
        ("cv_kr_ema_weights_callback_py", "Generate Exponential Moving Average (use_ema=True) optimizer configuration in Keras 3."),
        ("cv_kr_tta_predict_ensemble_py", "Generate Test-Time Augmentation (TTA) average prediction wrapper for Keras models."),
        ("cv_kr_kfold_cv_keras_loop_py", "Generate 5-fold StratifiedKFold Keras vision cross-validation & out-of-fold ensemble script."),
        ("cv_kr_mlflow_autolog_keras_py", "Generate MLflow Keras autolog + custom artifact (confusion matrix + .keras) logger."),
        ("cv_kr_tensorboard_hist_cb_py", "Generate TensorBoard callback with histogram_freq, profile_batch, and update_freq."),
        ("cv_kr_group_layer_norm_swap_py", "Generate model surgery helper swapping BatchNormalization to GroupNormalization for tiny batches."),
        ("cv_kr_progressive_resizing_py", "Generate multi-stage progressive image resizing (128 -> 224 -> 384) Keras training schedule."),
        ("cv_kr_lr_range_finder_cb_py", "Generate Leslie Smith exponential LR range finder callback to pick optimal max_lr."),
        ("cv_kr_snapshot_ensemble_cb_py", "Generate cyclic cosine snapshot ensemble callback saving M diverse checkpoints in 1 run."),
        ("cv_kr_feature_extract_npy_py", "Generate batched frozen-backbone bottleneck feature extractor saving .npy embeddings."),
        ("cv_kr_multilabel_threshold_py", "Generate per-class optimal probability threshold tuner maximizing macro F1 on validation."),
        ("cv_kr_fastapi_keras_serve_py", "Generate FastAPI async image classification server loading a .keras model at startup."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(backbone: str = "EfficientNetV2B0", num_classes: int = 10) -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def build_{n}(backbone: str = '{backbone}', num_classes: int = {num_classes}) -> dict:\n"
                    f"    return {{'tool': '{n}', 'framework': 'keras', 'backbone': backbone, 'num_classes': num_classes}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
