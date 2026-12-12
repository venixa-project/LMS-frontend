# Proctoring model assets

| Asset | Source | SHA-256 | License |
| --- | --- | --- | --- |
| `yolo11n.onnx` | [Ultralytics assets v8.3.0](https://github.com/ultralytics/assets/releases/tag/v8.3.0) | `634279b40c07c6391472c51ad45b81ebc48706a9a1fe72dd3396322acd0c053b` | AGPL-3.0; see [licenses/ULTRALYTICS-AGPL-3.0.txt](./licenses/ULTRALYTICS-AGPL-3.0.txt) |
| `face_detection_yunet_2023mar.onnx` | [OpenCV Zoo, pinned revision](https://huggingface.co/opencv/face_detection_yunet/tree/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310) | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` | MIT; see [licenses/YUNET-MIT.txt](./licenses/YUNET-MIT.txt) |
| `face_recognition_sface_2021dec.onnx` | [OpenCV Zoo, pinned revision](https://huggingface.co/opencv/face_recognition_sface/tree/3d7082438a6e4551e840c9b2bb60b71e8da4b524) | `0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79` | Apache-2.0; see [licenses/SFACE-APACHE-2.0.txt](./licenses/SFACE-APACHE-2.0.txt) |

The model files are loaded locally in the browser through ONNX Runtime Web. The phone detector uses COCO class 67 (`cell phone`); face detection uses YuNet's five landmarks to align inputs for SFace.
