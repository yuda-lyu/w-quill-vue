# 狀態

本檔記載當前已開發功能之最新狀態(現況,不寫過程;過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.過長時依功能類型拆為`state_<類型>.md`,本檔只留索引.

## 最近一次驗證與版本

- 2026-12-30,晚於2.0.92(版號未動): 外審發現之修正(R03、R06、R08、R09).
- `npm test`: 94 passing(單元49案,真瀏覽器45案);修正前之`src`於真瀏覽器案30紅.
- 變異檢查(兩個單元測試檔): 160/160 被殺;逐項改回舊寫法21/21轉紅.
- 有效輸入新舊對拍(真瀏覽器,38種輸入,3198格: 內容、整體HTML、版面數字、字型、截圖、父層收到之值): 0處不同.
- 打包器匯入以webpack 5與rollup實測.
- quill 2.0.3升級輪(2026-11-09)之驗證紀錄見`sgud/exp/experience.md`.

## 功能現況

| 功能 | 狀態 | 規則 | 驗證 |
|---|---|---|---|
| quill 2.0.3,元件直接建立/銷毀Quill實例;匯入者優先於全域 | 完成 | R01,R02,R03 | 單元,真瀏覽器 |
| `v-model`(HTML字串,焦點離開元件且內容改變時送出`input`一次) | 完成 | R05,R06 | 單元,真瀏覽器 |
| 父層改變`value`(不搶焦點,不影響其他編輯器,不自行送出) | 完成 | R06 | 單元,真瀏覽器 |
| 復原只及於載入後之編輯 | 完成 | R06-5 | 真瀏覽器 |
| 唯讀(`settings.readOnly`或`editable`) | 完成 | R06 | 單元,真瀏覽器 |
| 無效之prop取預設值 | 完成 | R09 | 單元,真瀏覽器 |
| 預設工具列(bold,italic,underline,strike,color,background,indent,script,align) | 完成 | R04 | 單元,真瀏覽器(逐鈕) |
| README與範例頁 | 完成 | R07 | 單元 |
| 銷毀時解除全部監聽;反覆掛載與銷毀不累積 | 完成 | R08 | 單元,真瀏覽器 |

## 使用端可見之變化(quill 1.3.7 → 2.0.3)

與README〈Breaking changes (since quill 2)〉一致;晚於2.0.92之變化見README〈Breaking changes (晚於 2.0.92)〉.元件不提供舊版相容之墊片.

1. 資源: 須改載quill 2(`quill/dist/quill.snow.css`或CDN `quill@2.0.3/dist/quill.snow.css`與`quill.js`);quill 1之CDN檔不得再用.
2. `v-model`值之HTML: 預設工具列之格式(段落,粗斜底線刪除線,顏色,背景,縮排,上下標,對齊,連結)輸出與修前相同;清單改為`<ol><li data-list="bullet|ordered"><span class="ql-ui" contenteditable="false"></span>...`(原`<ul>`/`<ol>`),程式碼區塊改為`<div class="ql-code-block-container"><div class="ql-code-block">`(原`<pre class="ql-syntax">`);混合標題貼入時不再於標題前多一個空段落.
3. `getEditor()`回quill 2實例:`pasteHTML`已移除(改`clipboard.dangerouslyPasteHTML`),`clipboard.convert`改收`{ html, text }`,選項`strict`,`scrollingContainer`,`matchVisual`已移除.
4. 貼入/外部設值之HTML不再執行腳本(quill 1.3.7會執行`<img onerror>`;GHSA-4943-9vgg-gr5r).
5. 打包: quill 2之npm檔為ESM並含新語法,舊工具鏈(如webpack 4)可能需轉譯(推測,未驗);不再支援IE.
6. 套件依賴: 不再安裝`vue-quill-editor`;UMD之`dist`不再內含其程式碼(由發布流程產製).
7. 畫面: 預設工具列之版面數字,字型,截圖與修前相同(實測,見上〈最近一次驗證〉).

## 公告之判斷

quill主版本升級,且清單/程式碼區塊之HTML形態改變,使用端若保存或另處顯示含此類格式之內容須自查;CDN使用端須同步改為quill 2.0.3之檔案.預設工具列之內容與畫面不受影響.維護者裁定(2026-11-09): 以README之〈Breaking changes (since quill 2)〉為升級說明即可,不另發公告.

## 已知缺口與待辦

1. GHSA-v3m3-f69x-jf25(CVE-2025-15056,LOW,2.0.3之`getSemanticHTML`等HTML export缺資料驗證):本元件不使用該API(R05),待上游修補版;npm audit仍會對quill 2.0.3報1個low.
2. 父層於`input`處理中改寫內容,而結果與寫回前之`value`完全相同時,仍顯示編輯器之內容(Vue不通知元件,R06-5);README已寫明,不處理.
3. 工具列被註解之list,header,blockquote,code-block,link註解稱「同步文本會出現額外換行問題」為quill 1現象;quill 2下混合標題樣本已無此現象(實測),但清單/程式碼區塊之HTML形態已變,是否開放待使用端評估(維護者裁定: 不動).
4. 真瀏覽器測試所需之`w-playwright`與`vue`(2.7)列於`devDependencies`(2026-12-30 主控裁定),`test/tools/e2e-setup.mjs`只由本套件之`node_modules`解析.
