**RehabPredict v2.2.1** は、全画面の操作と照合履歴の管理を改善した修正版です。

### 主な変更点

- 全画面表示中に、画面左下から「全画面を解除」と「アプリを終了」を選べるようにしました。
- 照合履歴の詳細に「この履歴を削除」を追加しました。確認画面で確定すると、その1件の入力値・文献ごとの照合結果・実績・メモを削除します。

### ダウンロード

| PC | Assetsから選ぶファイル |
| --- | --- |
| Windows（64bit・Intel／AMD） | `RehabPredict-2.2.1-Windows-x64-Setup.exe` |
| Apple Silicon Mac | `RehabPredict-2.2.1-macOS-arm64.dmg` |
| Intel Mac | `RehabPredict-2.2.1-macOS-x64.dmg` |

Windowsではインストーラーを実行します。MacではDMGを開き、`RehabPredict.app` をApplicationsへコピーします。Node.jsやMySQLの個別インストールは不要です。[インストール・更新ガイド](https://github.com/machamu-24/rehab-prediction-tool/blob/v2.2.1/docs/RELEASE_GUIDE.md)

### 初回起動と既存データ

- 新規利用は **7アウトカム・30文献ルール、照合履歴0件** から始まります。文献の時間軸、適用条件、URL、有効／無効の設定も同梱しています。配布ファイルには利用者の履歴や症例データを含みません。
- 既存のアプリを更新する場合は、各PCに保存している文献や照合履歴を引き続き使用します。更新前にバックアップを作成できます。
- `INSTALLER_TESTS.json` にインストール後の検証結果、`SHA256SUMS.txt` に配布ファイルのチェックサムを掲載しています。
