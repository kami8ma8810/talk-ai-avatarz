# 婚活会話の練習室

Chrome の別タブで ChatGPT Live を使い、正面の日本人女性アバターと会話を練習するローカルアプリです。初対面のお見合い、2回目のカフェ、価値観について話す場面のプロンプトを用意しています。

## セットアップ

Apple Silicon Mac、最新版の Google Chrome、Node.js 24 以上、Git、[uv](https://docs.astral.sh/uv/getting-started/installation/) を用意します。アプリの利用に API キー、従量課金 API、FaceNinja アカウントは不要です。ChatGPT Live を使える ChatGPT アカウントが必要です。

```sh
npm ci
npm run setup
npm run dev
```

Chrome で [http://127.0.0.1:5173](http://127.0.0.1:5173) を開きます。初回セットアップ時に、公式の Wav2ARKit 重みを約 400 MB ダウンロードし、Avatarz のスクリプトで約 101 MB に量子化します。量子化中は一時領域を含め 1 GB 以上の空きが必要です。生成した推論モデルと WASM は `public/runtime/` に置かれます。アプリ起動後は同じローカルサーバーから読み込みます。

## 練習する

1. 場面を選び、「プロンプトをコピー」を押します。
2. 別タブで ChatGPT を開き、プロンプトを送ります。
3. 練習室に戻って「タブ音声を共有」を押します。Chrome の「Chrome タブ」で ChatGPT のタブを選び、「タブの音声を共有」をオンにします。
4. 「Wav2ARKit が動作しています」と表示されたら、ChatGPT のタブで Live を開始し、練習室に戻ります。終了するときは「共有を終了」を押し、ChatGPT 側でも Live を終了します。

「自動」ではタブ音声を使って傾聴と発話を切り替えます。Chrome から受け取れるのは音声なので、ChatGPT が返答を考え始めた時刻は取得できません。「思考」を押すと次の発話まで思考の表情になります。「傾聴」「発話」も手動で選べます。手動選択中もリップシンクは実音声に合わせて動きます。

共有画面が開かない場合は、Chrome の練習室を前面に出し、「タブ音声を共有」をもう一度押してください。ChatGPT が応答していて口が動かない場合は、共有先が ChatGPT のタブで、音声共有が有効か確認してください。ChatGPT の音声は Chrome の共有設定で元の再生を抑え、Wav2ARKit の推論時間に合わせて練習室で少し遅らせて再生します。

## アバターとライセンス

「アバターを変更」から、利用許諾を確認した GLB を選べます。正面が +Z を向いた胸から上のモデルを使い、テクスチャとメッシュをファイルに埋め込みます。顎、口、目の動きを再現するには 52 個の ARKit ブレンドシェイプを備えたモデルが適しています。

| 対象                | 出典・扱い                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 既定の日本人女性    | このアプリのために生成した、実在しない成人の肖像です。肖像をテクスチャにした正面固定のメッシュを、Avatarz の表情制御と Wav2ARKit の出力で変形させます。画像はリポジトリに含まれ、実行中に画像生成サービスへの接続はありません。                                                                                                                                                               |
| 差し替え用 GLB の例 | [FaceNinja の Real-life detail サンプル](https://faceninja.net/samples) に女性モデル S-11 などがあります。配布元のサイトで無料アカウントを使い、GLB · ARKit を取得します。公式の[サンプルライセンス](https://faceninja.net/docs/#free-sample-heads)は個人・商用利用を認めています。生のファイルの再配布は禁止されているため、各自のブラウザで読み込みます。                                   |
| Avatarz             | [payner35/avatarz](https://github.com/payner35/avatarz/tree/54dcccf96f3d73aa58474c51c3417bae484e577c) の MIT ソースを固定リビジョンで取得し、表情制御、差し替え用 GLB レンダラー、Wav2ARKit 抽出器を使います。同梱の差分で自己完結型 int8 モデルを外部重みファイルの探索なしで読み込みます。Jane などのサンプルはモデルの配布条件が明記されておらず、セットアップの取得対象から外しています。 |
| Wav2ARKit           | [myned-ai/wav2arkit_cpu](https://huggingface.co/myned-ai/wav2arkit_cpu/tree/48b7d27a147d4dfcce4c8225b11209ce4cd76e05)、Apache-2.0。Avatarz の量子化スクリプトで int8 に変換して利用します。                                                                                                                                                                                                   |
| 実行ライブラリ      | [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) と [Three.js](https://github.com/mrdoob/three.js) は MIT。ライセンス原文は `public/licenses/` にあります。                                                                                                                                                                                               |

## 音声とプライバシー

[Chrome の画面共有 API](https://developer.chrome.com/docs/web-platform/screen-sharing-controls) は映像トラックを要求するため、タブを選んだ直後に映像トラックを無効にします。映像データを表示、処理、保存する経路はありません。音声トラックは Web Audio と Wav2ARKit でブラウザ内処理し、録音・保存・送信しません。カメラ・マイクへのアクセス、会話内容の入力欄、分析サービスはありません。差し替えたモデルもタブ内で扱います。ブラウザの Cache Storage に保存するのは推論モデルの重みです。

ChatGPT Live 側のマイク入力や会話履歴には [ChatGPT のデータ設定](https://help.openai.com/en/articles/20001274-chatgpt-voice)が適用されます。

## 検証

```sh
npm run format:check
npm run lint
npm test
npm run build
```

ビルドしたアプリを Apple Silicon Mac の Chrome で検証するには、2つのターミナルで次を実行します。Chrome と macOS の合成音声コマンド `say` の日本語音声 Kyoko を使います。別の日本語音声を使う場合は `TEST_SAY_VOICE` で指定できます。合成音声はテスト専用の一時ファイルに生成し、終了時に削除します。

```sh
npm run preview -- --port 4178 --strictPort
```

```sh
npm run test:chrome
```

テストは ChatGPT アカウントを使わず、別タブを Chrome の実際のタブ共有で取得します。Wav2ARKit の起動、合成音声による顎の変形、3 状態、共有終了、再接続を確認します。Apple M4 Pro と Chrome 158 では、一時チャットの日本語テキストを ChatGPT の「読み上げ」で再生し、Chrome の共有画面で音声付きのタブを選ぶと練習室が発話状態に切り替わることも確認しました。M2 実機の処理速度と、ChatGPT Live に接続した実会話は未検証です。
