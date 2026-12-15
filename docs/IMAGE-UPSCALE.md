# Upscale images

In **Settings → Engines → Optional components**, install **Real-ESRGAN · ncnn Vulkan**. The Windows x64 package requires a Vulkan-compatible GPU and driver. The download is 45,474,481 bytes and the installed runtime and selected models total 43,636,188 bytes. The installer verifies SHA-256, extracts the executable, its OpenMP DLL and the supported model files, then clears the temporary ZIP. Disable the component to keep its files or remove it to reclaim the space.

Use **View components** in the tool to jump directly to its model card. The same shortcut is available in **Remove background**, **Separate stems** and **Translate subtitles**.

Open **Tools → Image and composition → Upscale image**. Select up to 12 still PNG, JPEG or WebP images from Library. Choose the model and the factor it supports.

| Model | Scales |
| --- | --- |
| Photo · RealESRGAN x4plus | ×4 |
| Illustration · AnimeVideo v3 | ×2, ×3, ×4 |

Select **Review dimensions** before running the model. The review shows the source and output dimensions for each image, along with the largest pixel memory estimate in the batch. It works with the bundled media tools even when the optional model is disabled. If an image exceeds the limits, the review names the file so you can remove it or choose a lower supported scale.

![Output dimensions and estimated pixel memory for two test images](upscale-batch-dimensions.png)

Choose one image in the batch. Click the thumbnail to place the crop, or adjust the horizontal and vertical sliders with the arrow keys. Press **Enter** on the thumbnail to center the crop. The outline and coordinates show the area of up to 160 × 160 source pixels. The thumbnail uses the same stored pixel orientation as the upscale engine and counts toward the Library thumbnail cache limit.

![Crop position and source pixel coordinates before generating a sample](upscale-crop-overview.png)

Select **Generate preview**. The comparison shows the same crop at the same size, using bicubic interpolation on the left and Real-ESRGAN on the right. Fine details are inferred. Results can vary with the source and model.

In **Side by side**, choose **Zoom both 2×** to inspect a detail. Focus either preview and use the arrow keys or scrollbars. The other preview follows the same point in the crop.

![Matched native crop comparison on an illustration](upscale-preview.png)

Choose **Slider** to see the two images overlaid in the same frame. Drag the divider across the image or use **Visible original** with the arrow keys. **Home** shows the processed crop and **End** shows the original. **Side by side** returns to the paired view. Both views use the same generated sample.

![Slider comparison using synthetic crops in Edge](upscale-slider.png)

The memory estimate covers uncompressed input and output RGBA pixels. Additional Vulkan model and driver allocations vary. The 64 and 128 pixel tiles let you choose between lower GPU memory use and larger blocks. Upscaling uses one GPU task at a time and also takes a slot from nabnab's processing limit.

Review the destination and select **Queue upscale**. The queue checks the source fingerprint again and publishes a new PNG linked to each original in Library. Jobs process stored pixel orientation and accept inputs up to 64 MiB. The output limit is 8192 pixels per side and 24 million pixels total. Cancelling a preview or job stops its local processes. Leaving the tool cancels its pending review or preview and releases the preview images. The selection, options, and queued jobs are kept.

**Latest export** shows the status and destination of each unfinished file in the latest batch. **View in Downloads** opens its job, where you can manage pauses, cancellations and failures. Available outputs appear in the same list.

To work on the enlarged copy, select **Remove background** next to its name in **Latest export**, or open the completed job in Downloads and select the same action. The background tool opens with the enlarged PNG selected. Generate a new sample there to check its edges before exporting. [Remove background](REMOVE-BACKGROUND.md)

![Removing the background from an enlarged test export](upscale-to-background.webp)

An approved preview is valid for ten minutes. If it expires or no longer matches, the tool clears it and focuses **Generate preview**. Your batch and settings are kept.

The optional engine uses the pinned upstream Windows build from April 24, 2022. The runtime code is MIT, the Real-ESRGAN project that publishes the weights is BSD-3-Clause, and the Windows binary includes Microsoft's OpenMP runtime. Inference runs locally with the verified files, using Vulkan and the bundled FFmpeg for image preparation. [Pinned upstream package](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0) · [Runtime license](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/blob/v0.2.0/LICENSE) · [Real-ESRGAN license](https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE)

The native crop check used the bundled media tools in WebView2. It verified orientation with an EXIF-rotated JPEG, reviewed output dimensions at two scales, and identified an oversized PNG by name. The Edge test checks the batch review and keyboard and pointer placement at 900 and 1180 pixels using a simulated comparison.
