# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

本套件定位:以Vue2封裝Quill之富文本編輯器元件套件(`CLAUDE.md`).需求出處:套件維護者之升級建議(2026-11-09,quill升至2.0.3,移除vue-quill-editor);維護者對外審發現之裁定(2026-12-30,R03、R06、R08、R09).

## 測試與盤點之共同入口

- 全套: `npm test`.
- 單元測試(node,不載入瀏覽器): `test/unit-quill2.test.mjs`(R01~R07、R09)、`test/unit-lifecycle.test.mjs`(R03、R06、R08).以替身驅動元件之真實程式碼與編譯後之模板,輔助工具為`test/tools/loadWQuillVue.mjs`.
- 真瀏覽器測試(無頭,真Quill、真Vue 2.7,元件自現行`src`編譯,不依賴`dist`): `test/e2e-leave.test.mjs`(離開與銷毀)、`test/e2e-value.test.mjs`(父層改變prop)、`test/e2e-load.test.mjs`(載入方式、工具列、重複初始化、監聽數).輔助工具為`test/tools/e2e-setup.mjs`:以`setContent`載入本機檔案,不起伺服器故不占埠,一切網路請求攔下並斷言為0;不產標準圖.`E2E_SRC_DIR`可改指他版`src`(確認測試於修正前會失敗).
- 變異檢查只以兩個單元測試檔執行(e2e每案須重新編譯元件).
- 改動範圍與須跑之測試檔(單元測試一律全跑):

  | 改動 | 真瀏覽器測試檔 |
  |---|---|
  | 離開之判定、送出、監聽之登錄與解除、銷毀 | `e2e-leave`、`e2e-load` |
  | `pasteHtml`、`updateToolbar`、watch、計算屬性、唯讀 | `e2e-value`、`e2e-leave` |
  | `getQuill`、`initQuill`、預設選項與工具列、模板與樣式 | `e2e-load`、`e2e-value` |
  | `test/tools/e2e-setup.mjs`、quill 或 Vue 升版 | 全部 |

- 盤點指令(皆在套件根目錄):
  - `git grep -n "vue-quill-editor" -- src package.json package-lock.json examples` 應無結果(R02).
  - `git grep -n -e "\.pasteHTML(" -e "getSemanticHTML(" -e "dangerouslyPasteHTML(" -- src` 應無結果;`git grep -n "setContents(" -- src` 應只有1處,在`pasteHtml`(R03,R05).
  - `git grep -n "quill@" -- README.md examples` 應皆為`quill@2.0.3`(R07).
  - `git grep -n -e "addEventListener" -e "removeEventListener" -e "quill\.on(" -e "quill\.off(" -- src` 除註解外為登錄2處、解除2處,成對(R08).
  - `git grep -n -e "setTimeout" -e "setInterval" -- src` 應只有註解(R06).
  - `git grep -n "\.enable(" -- src` 應只有2處,皆為`enable(vo.isEditable())`;`git grep -n "setSelection(" -- src` 應只有1處,在`pasteHtml`且以原有焦點為前提(R06).
  - `git grep -n -e "vo\.value\b" -e "vo\.height\b" -e "vo\.editable\b" -e "vo\.settings\b" -- src` 除註解外應只在`useValue`、`useHeight`、`useEditable`、`useSettings`四個計算屬性內(R09).

## 規則

### R01 quill版本
- 規則: `dependencies.quill`為`^2.0.3`;已安裝版為2.x;README與範例頁之CDN路徑為`quill@2.0.3/dist/quill.snow.css`與`quill@2.0.3/dist/quill.js`.
- 判準: 已套(`package.json`,`README.md`,`examples/ex-default.html`).
- 測試: `unit-quill2` R01,R07.
- 已知限制: npm audit對2.0.3列GHSA-v3m3-f69x-jf25(LOW,HTML export),見R05.

### R02 直接使用quill,不經第三方封裝
- 規則: 依賴僅`quill`與`wsemi`;`vue-quill-editor`及其他封裝套件不得出現於`package.json`,`package-lock.json`與`src/`.
- 判準: 已套.
- 測試: `unit-quill2` R02(依賴,鎖檔).

### R03 Quill實例之建立/內容貼入/銷毀
- 規則:
  - 所用之Quill: 匯入所得為函數者一律用之,否則(UMD無從匯入)取`window.Quill`;頁面另有之全域Quill不影響以打包器匯入者.須判斷為函數: UMD之匯入取自全域變數`quill`,頁面可能有同名之物件或`id`為`quill`之元素.
  - 建立: `mounted`時於`$refs.editor`以`new Quill(...)`建立;選項為`{ theme:'snow', placeholder:'Insert text here ...', readOnly:false }`加`def_settings`加使用端`settings`(淺層合併,後者覆蓋前者;`settings`僅於掛載時讀取,不隨後續變更重建).Quill實例不放`data`(非響應式).`initQuill()`於已有實例時直接返回.
  - 貼入: 一律經`pasteHtml`,以`clipboard.convert({ html, text:'' })`轉為delta後`setContents`(與`clipboard.dangerouslyPasteHTML`之轉換相同,而不設定選取);不得呼叫`dangerouslyPasteHTML`(必定設定選取而取得焦點)與quill 2已移除之`pasteHTML`.
  - 貼入後工具列顯示內容開頭處之格式(`updateToolbar`): quill 2無對應之公開方法,依賴`toolbar`模組之`update(range)`、`controls`與主題之`pickers`;升級quill時須重驗(`e2e-value`〈設入內容後工具列…〉).
  - 銷毀: `beforeDestroy`解除本元件掛載於實例之`text-change`並釋放實例參考(quill 2無`destroy()`).`getEditor()`於未掛載與銷毀後回`null`.
  - 伺服端: quill 2載入時即取用`document`,於node匯入`src`或`dist`會拋錯.刻意不改為動態匯入(維護者裁定2026-12-30),README〈何時用 / 不適用〉寫明只在用戶端載入.
- 判準: 已套.
- 測試: `unit-quill2` R03;`unit-lifecycle` R03;`e2e-load`(三種載入方式、頁面有同名變數、重複初始化).

### R04 預設工具列
- 規則: 預設工具列為bold/italic/underline/strike,color/background,indent(-1,+1),script(sub,super),align;其格式名皆須為已安裝quill之註冊格式.被註解掉之項目(size,list,header,blockquote,code-block,link,image,video,clean)為既有註解,未經使用端評估不啟用.
- 判準: 已套(未啟用項目為刻意不套).
- 測試: `unit-quill2` R04(項目);`e2e-load`〈預設工具列之各格式皆可套用〉(逐鈕按下後之HTML,且quill未提示不存在之格式).

### R05 v-model之值格式與HTML輸出之安全邊界
- 規則:
  - 值為編輯器內容之HTML字串,取自`quill.root.innerHTML`;內容為空(`<p><br></p>`)時為`''`.
  - 不使用`getSemanticHTML()`(GHSA-v3m3-f69x-jf25,HTML export缺資料驗證,2.0.3列為受影響,無修補版).若日後需改用,須先確認上游修補版並重驗.
  - 值為HTML,元件不做淨化;顯示給他人(`v-html`)前由使用端淨化.
- 判準: 已套.
- 測試: `unit-quill2` R05(替身不提供`getSemanticHTML`,呼叫即紅);`e2e-value`〈使用者清空內容後離開〉.

### R06 對外介面與事件語意
- 規則:
  - props: `value`(String,預設`''`),`settings`(Object,預設`{}`),`height`(Number,預設250,px,套於`.quill-editor`外層),`editable`(Boolean,預設true).
  - 事件: 僅`input`.`vue-quill-editor`之`ready`,`change`,`focus`事件本元件從未轉發,維持不轉發.
  - DOM結構: 根`div(inline-block)`>`.quill-editor(高度)`>`div[ref=editor]`;`.ql-container`之字型沿用外層.
- 離開之判定(維護者裁定2026-12-30): 以焦點判定,不看滑鼠位置.
  - R06-1 焦點移到元件外(鍵盤、他處之`focus()`、`blur()`、按下元件外)即送出.
  - R06-2 焦點移至元件內其他元素,或按在元件內不可聚焦處(工具列空白處、選色面板)而失焦者,不送出.以`mousedown`所記之`pressInside`判別,於`mouseup`與焦點回到元件內時清除;不以計時器清除(主執行緒忙碌時延後,其後之`blur()`會漏送).編輯區內之拖曳由quill阻止,不需處理`dragend`.
  - R06-3 R06-2之後,按下元件外、焦點到元件外、視窗失焦、分頁隱藏時送出.按下元件外而焦點仍在元件內者(捲軸、該處阻止預設行為)不送出.
  - 內容與`value`相同者不送出;同一次離開只送一次(`sent`),內容又改變或焦點回到元件內後另計.
  - 送出延後至`$nextTick`,屆時已銷毀或已移出頁面(keep-alive停用)者不送出: 移除元件時瀏覽器先使其失焦才銷毀,當下送出會以父層已切換之綁定寫入另一筆.銷毀不主動送出.
- R06-4 唯讀: `settings.readOnly === true`(掛載當下)或`useEditable`為false任一即唯讀;判斷只有`isEditable`一處,供掛載時與`editable`改變時使用.
- R06-5 父層改變`value`:
  - 不取得焦點,不影響其他元件;只有原本焦點即在本編輯器者將游標移至開頭.
  - 由父層貼入者不算變更(`pasting`),不因此送出;`valueTrans`初值取自`value`,否則掛載後會多貼入一次.
  - 貼入後清除quill之復原紀錄(`getModule('history').clear()`): 復原只及於使用者之編輯.quill把設入之內容記為可復原之一步,不清除者剛開啟即按復原會清空內容,父層換成另一筆後按復原會換回前一筆,離開時送出而寫入錯的一筆.測試: `e2e-value`〈復原只及於使用者之編輯〉.
  - 貼入後以編輯器實際之HTML記為`htmlLast`,其後給予之值與之相同者不重貼(游標、選取、焦點不變).
  - 已知限制: 父層於`input`處理中改寫內容,而結果與寫回前之`value`完全相同時,Vue不通知元件,仍顯示編輯器之內容;與「父層不收下」「稍後才更新」無從區分,故不處理,README〈父層改變value〉寫明.
- R06-6 不停用其他編輯器: 原有[送出前以模組層事件匯流排停用全部實例,50毫秒後還原]已移除.
  - 查明之用途: 提交`82ee399`(2020-08-09)所加,避免綁同一值之其他編輯器於貼入時因設定選取而搶走焦點.R06-5改為不設定選取後即無用途.
  - 實測其害: 直接點入另一編輯器者失焦而隨後之輸入遺失;某實例於50毫秒內銷毀時,其計時器仍提早使其他實例恢復.
- 判準: 已套.
- 測試: `unit-lifecycle`〈離開判定〉;`unit-quill2`〈對外介面〉〈可否編輯〉〈內容〉;`e2e-leave`全部;`e2e-value`.

### R07 說明文件
- 規則: README列各版之〈Breaking changes〉(使用端可見之變化與使用端須做),範例頁之CDN位址指向quill 2.0.3;README之範例皆綁定`content`.打包器匯入不需全域Quill(以webpack 5與rollup實測),UMD須先載入`quill.js`.
- 判準: 已套.
- 測試: `unit-quill2` R07.

### R08 元件銷毀時須解除其登錄之全部全域監聽
- 規則:
  - 站點全集(`mounted`登錄者): ①`window`之`mousedown`、`mouseup`、`focusout`、`focusin`、`blur`與`document`之`visibilitychange`,皆於捕獲階段,列於`vo.listeners`一表;②quill實例上之`text-change`(R03).
  - 登錄與解除讀同一張表,新增監聽只加一列;`beforeDestroy`以同一事件名、同一函式、同一捕獲旗標解除.未掛載或重複銷毀者不拋錯.
  - 只解除本元件者;使用端以`getEditor().on`登錄者與其他實例者不受影響.
- 反覆掛載與銷毀(量測2026-12-30,Chromium無頭,頁面上恆有一個存活實例,強制回收後): 監聽與DOM節點不隨次數成長,故不另作清理.quill 2之`document`監聽為模組層共用,實例存於WeakMap.document、window、body三欄為登錄後未解除之監聽數(改前與現行之`src`其差為0).

  | 累計次數 | document | window | body | DOM節點 | 監聽總數 | 堆積(MB) |
  |---|---|---|---|---|---|---|
  | 0 | 1 | 5 | 0 | 575 | 211 | 2.43 |
  | 20 | 1 | 5 | 0 | 1117 | 394 | 3.10 |
  | 100 | 1 | 5 | 0 | 1117 | 394 | 3.38 |
  | 200 | 1 | 5 | 0 | 1117 | 394 | 3.57 |
  | 400 | 1 | 5 | 0 | 1117 | 394 | 3.70 |

  節點與監聽總數於首次銷毀後多出者為第一個實例(以WeakRef逐一確認),數量恆為1,頁面上最後一個元件移除後即釋放.改前之`src`無此現象(恆為575與206);起因為R09之`settings`預設值改為`{}`,只見於開發版之Vue 2(`vue.js`),正式版(`vue.min.js`)不留,故不處理.堆積之增幅遞減,改前之`src`亦同(2.45、3.10、3.36、3.59、3.73).

- 判準: 已套.
- 測試: `unit-lifecycle` R08;`e2e-load`〈掛載、銷毀 200 次〉.

### R09 無效之prop視同未給
- 規則: `value`非字串取`''`;`height`非大於0之有限數字取250(數字字串可用);`editable`非布林取`true`;`settings`非一般物件取`{}`.各prop只由其計算屬性(`useValue`、`useHeight`、`useEditable`、`useSettings`)讀取,他處一律用計算屬性;`data`之`valueTrans`初值取原值,首次渲染時即由`changeValue`改為`useValue`(早於掛載).不另發警告,型別不符由Vue提示.
- 判準: 已套(四個prop).
- 測試: `unit-quill2` R09;`e2e-value`〈無效之 height、editable、value、settings 視同未給〉.

## 破壞性變更紀錄(quill 1.3.7 → 2.0.3)

查證依據: 官方〈Upgrading to 2.0〉,已安裝2.0.3之原始碼,及新舊並排之瀏覽器實跑(證據: 任務報告).

| 項目 | quill 1 | quill 2 | 對本元件之影響 |
|---|---|---|---|
| `pasteHTML` | 為`dangerouslyPasteHTML`之別名 | 已移除 | 元件改以`clipboard.convert`加`setContents`貼入(R03) |
| 貼入HTML之解析 | 寫入容器`innerHTML`後再轉delta,`<img onerror>`會執行 | `DOMParser`解析,不執行 | 貼入(外部設值)不再執行腳本 |
| 清單 | `<ul>`/`<ol>` | 一律`<ol><li data-list="...">`並含`<span class="ql-ui">` | `v-model`值之HTML形態改變(預設工具列未開放清單) |
| 程式碼區塊 | `<pre class="ql-syntax">` | `<div class="ql-code-block-container">` | 同上 |
| 混合標題貼入 | `<h1>`前多一個空段落 | 無 | 既有註解所述之額外換行問題於此樣本消失 |
| `clipboard.convert` | 字串 | `{ html, text }` | 元件以`{ html, text:'' }`呼叫(R03) |
| 選項 | `strict`,`scrollingContainer`,clipboard之`matchVisual` | 已移除 | 使用端`settings`若有設定則失效 |
| CDN檔 | `quill.min.js`,`quill.snow.min.css` | `quill.js`,`quill.snow.css`(無`.min`) | README與範例已改 |
| 模組格式 | CJS/UMD | npm為ESM(含ES2022語法),`dist/quill.js`為UMD | 打包時舊工具鏈可能需轉譯(未驗) |
| IE | 支援 | 不支援 | — |
| 工具列/格式HTML | — | — | 預設工具列各格式之HTML,版面數字,截圖與修前一致(實測) |
