# 丸子頭分身辦公室

會動的 3D 辦公室：九位分身（同一個公仔、不同顏色外套）上工、開會、休息，還有兩隻貓。以 claude.ai artifact 執行，交辦的工作由 Claude 處理。

- `index.html`、`style.css` — 頁面
- `app.js` — 員工設定（最上面的 `STAFF`）、交辦、開會、新聞、行事曆、儲存
- `office.js` — three.js 場景、走位、貓
- `tools/cut_sprites.py` — 把白底公仔圖去背並做出走路影格，輸出到 `assets/`

`assets/` 的公仔圖沒有放進這個公開 repo（見 `.gitignore`），圖檔在 artifact 裡。重新產生：從 Canva 匯出全身、指向、比讚、攤手、表情稿，命名為 `full/point/thumb/present/face.png`，再執行
`python3 tools/cut_sprites.py 圖檔資料夾 assets`（需要 numpy、scipy、Pillow）。

Artifact 需要的能力：`sample`（含 webSearch）、`mcp`（Google Calendar 的 `create_event`）、`db`、`user`、`ui`。工作清單存在每個人自己的私人空間 `data/users/<id>`。
