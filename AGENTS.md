# AGENTS.md — このリポジトリを引き継ぐAIへ

手術教育シミュレーションの試作集です(公開リポジトリ)。サンプルごとにフォルダが独立しており、各フォルダの README が使い方・状態・制約の一次情報です。

- オーナー: GitHub `hm-cmed`(医学教育の研究者。プログラミングは専門ではない。説明は日本語で、手順は省略せず具体的に)
- 育ったサンプルは独立したリポジトリに移す方針。新しいサンプルは新しいフォルダとして足す
- 関連する非公開の本プロジェクト: `hm-cmed/first-assistant-sim`(第一助手の危機的出血シミュレーター。Unity版と研究背景。判断の記録 `docs/decisions.md` に、Unity とブラウザの使い分けの基準がある)

## サンプル

| フォルダ | 技術 | テスト |
|---|---|---|
| `camera-dissection-trainer/` | Three.js r128(CDN)、MediaPipe Tasks Vision 0.10.14 の Hand Landmarker(CDN)、Blender GLB 読み込み | `test/e2e.cjs`(Playwright。下記) |
| `clt-anastomosis-trainer/` | Three.js r128(CDN)、単一HTML | なし |
| `codemed-x/` | Unity 6(C#)、JSON Schema、Google Apps Script、Python ツール | `tools/validate_codemedx.py`(要 `CORECURRICULUM_DIR`)、Unity EditMode テスト。**フォルダ内の `codemed-x/CLAUDE.md` に独自の作業方針がある** |

## camera-dissection-trainer の要点

- 本体は `src/page.html`。`./build.sh` で単体の `dissection-trainer.html`(doctype・charset 付き)を作る。**両方をコミットする**(利用者はビルドしない)。
- 入力は `IN` オブジェクトに集約。マウスと手(`classifyHand`: 開く=器具、つまむ=剥離、握る=視野のクラッチ)が同じ値を書き、60 Hz 固定ステップの `tick()` がそれを読む。
- 剥離線と血管は、スプラインを組織表面に落として 3D 弧長で等間隔に取り直している(`surfaceResample`)。これをやめると、画面上で線をなぞっても判定がずれる(実際に起きた不具合)。
- 標準の血管は剥離線から 1.13 cm 離してある。許容幅 ±3.5 mm 内の剥離では血管損傷判定(5.5 mm)に触れない配置。変えたらテストの `vesselMin` で確かめる。
- テストはファイルを `file://` で開く実際の使い方を再現する。CDN へのリクエストを `VENDOR_DIR` の同じ版のファイルに差し替えるので、ネットワークなしで動く。用意するもの: `npm pack @mediapipe/tasks-vision@0.10.14 three@0.128.0` を展開したもの、`hand_landmarker.task`(storage.googleapis.com/mediapipe-models の float16/1)、MediaPipe のサンプル写真(storage.googleapis.com/mediapipe-assets の fist.jpg, pointing_up.jpg, victory.jpg, thumb_up.jpg)。
  ```
  VENDOR_DIR=/path/to/vendor OUT_DIR=/tmp/shots node camera-dissection-trainer/test/e2e.cjs
  ```
- テンプレート `template/dissection-template.glb` はテストが書き出す(メートル単位、`Path_##` / `Vessel_##` のエンプティ入り)。

## 守ってほしいこと

1. 判定・採点・ログを、乱数やフレームレートや生成AIに依存させない。
2. 数値は仮値として扱い、臨床側のレビューなしに「正しい値」として扱わない。
3. 公開リポジトリなので、実患者のデータ、論文PDF、ガイドラインの図表、秘密情報を入れない。
4. 外部ライブラリは CDN の版を固定して読み込む(three.js r128、MediaPipe 0.10.14)。上げるときはテストを通す。
