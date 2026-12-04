# 旅図帳：GA4計測イベントと確認

固定のイベント名とsource/action/resultだけを送信し、旅行メモ、写真、自由入力の検索語、共有URL全文、位置情報はイベント値にしない。

- app_tab_view: アプリ内の画面切り替え（画面識別子だけ）
- demo_opened: お試しモードへの入口
- visit_goal_changed: 目標の変更（目標値そのものは送信しない）
- achievement_card_saved: 達成カードのPNG画像保存
- achievement_card_shared: 達成状況の共有
- prefecture_search_used: 検索欄の利用（検索語は送信しない）
- memory_saved: 思い出の保存
- data_backup_exported / data_backup_restored: データ管理操作
- home_plan_cta / home_quick_check_start: 初回利用の導線

GA4の管理画面でイベント件数と、計画開始までの離脱を追う。お試し→実登録の完全なCV測定には専用の導線イベント追加が必要。
注：Google Analyticsの受信結果と実利用者数はこの調査では未検証。収集前にプライバシー対応を確認する。