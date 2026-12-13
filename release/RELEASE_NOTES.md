**RehabPredict v2.2.0** では、症例の入力から照合結果の確認、原著への移動までの画面を見直しました。

### 主な変更点

- アウトカム、症例ID、年齢、性別、評価日、評価時点を画面上部にまとめました。「照合して履歴に保存」「保存せず照合」「リセット」も上部から操作できます。
- 照合サマリーのバーに件数を表示し、文献を判定区分ごとに整理しました。タイトルと要点の1行から詳細を開けます。FIMの予測結果は文献ごとの点数を見やすく表示します。
- 結果の詳細と文献ルール管理で原著リンクを見つけやすくしました。不足項目の案内からは、追加文献に固有の入力欄も開けます。

### ダウンロード

| PC | Assetsから選ぶファイル |
| --- | --- |
| Windows（64bit・Intel／AMD） | `RehabPredict-2.2.0-Windows-x64-Setup.exe` |
| Apple Silicon Mac | `RehabPredict-2.2.0-macOS-arm64.dmg` |
| Intel Mac | `RehabPredict-2.2.0-macOS-x64.dmg` |

Windowsではインストーラーを実行します。MacではDMGを開き、`RehabPredict.app` をApplicationsへコピーします。Node.jsやMySQLの個別インストールは不要です。[インストール・更新ガイド](https://github.com/machamu-24/rehab-prediction-tool/blob/v2.2.0/docs/RELEASE_GUIDE.md)

### 初回起動と既存データ

- 新規利用は **7アウトカム・30文献ルール、照合履歴0件** から始まります。文献の時間軸、適用条件、URL、有効／無効の設定も同梱しています。配布ファイルには利用者の履歴や症例データを含みません。
- 既存のアプリを更新する場合は、各PCに保存している文献や照合履歴を引き続き使用します。更新前にバックアップを作成できます。
- `INSTALLER_TESTS.json` にインストール後の検証結果、`SHA256SUMS.txt` に配布ファイルのチェックサムを掲載しています。
