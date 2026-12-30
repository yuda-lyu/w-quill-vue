# 回饋

本檔記錄任務中發現之自有套件、全域技能、全域設定之調整與抽提提案(只增不改,處置結果另記一列),供主控核實、盤點與整合.欄位: 日期、類別、對象、內容、依據.

| 日期 | 類別 | 對象 | 內容 | 依據 |
|---|---|---|---|---|
| 2026-11-09 | 自有套件 | w-package-tools(`rollupFiles`之`globals`用法)與各UI元件套件之`toolg/gDistRollup.mjs` | UMD以`globals: { quill: 'quill' }`輸出,瀏覽器端讀`global.quill`(undefined);CDN之quill實際全域名為`Quill`.元件只能自備`window.Quill`備援.建議在w-package-tools說明`globals`須用實際全域名,或對常見套件(quill等)提供對照提示;各套件之`toolg/`不自行改(標準寫法). | `toolg/gDistRollup.mjs:13-16`;暫存建置之UMD表頭`n(e.quill)`;`src/WQuillVue.vue`之`getQuill()` |
| 2026-11-09 | 全域技能 | role-coder-for-test(§4目錄配置) | 規範寫明測試程式禁用`./tmp/`,但「一次性之瀏覽器實跑證據腳本」(非測試檔,不入倉庫,需借用他套件已裝之playwright,頁面改為本機檔)該放哪、如何借用無明文;本次放`./tmp/<任務>/`.建議補一小節: 一次性實跑腳本之位置(`./tmp/`)、借用playwright之動態import寫法、`file://`頁面與雜湊比對截圖之作法. | `sgud/exp/experience.md`〈quill升級之瀏覽器實跑〉 |
| 2026-11-09 | 全域技能(兼自有套件抽提候選) | role-coder-for-test(§3 `unit-` 層)、各 `w-*-vue` 元件套件 | 規範之 `unit-` 層寫「元件掛載(jsdom)」,但本類套件無 jsdom/Vue 依賴;本次以「抽出 SFC 之 `<script>`、只替換外部接縫(quill、window)、每測試全新模組實例、假 vm、`mock.timers`」於 node 下驅動 `mounted`/`beforeDestroy` 並驗證監聽解除,同形需求(全域監聽/計時器之銷毀清理)各元件套件皆可能有.建議:技能補此作法;或把 `test/tools/loadWQuillVue.mjs` 之通用部分抽提為自有套件(如併入既有測試工具套件)供各元件套件共用. | `test/tools/loadWQuillVue.mjs`;`test/unit-lifecycle.test.mjs`;`sgud/exp/experience.md`〈元件生命週期(監聽解除)之要點〉 |
| 2026-11-09 | 自有套件 | wsemi(`evem` 之 JSDoc) | `evem()` 之 JSDoc 詳列 eventemitter3 行為之注意事項,但未提「`off(event)` 未給函式時清空該事件全部監聽」;元件於 `beforeDestroy` 於未掛載或重複呼叫時以 `undefined` 呼叫 `ev.off` 即誤清其他實例之監聽(測試案對未守護之寫法為紅).建議於 `evem` 之說明補一句. | `node_modules/wsemi/src/evem.mjs:4-25`;`sgud/rule/rulebook.md` R08;`test/unit-lifecycle.test.mjs`「未掛載即銷毀或重複銷毀…」案 |
| 2026-12-30 | 自有套件 | w-package-tools-e2e(抽提候選)與各 `w-*-vue` 元件套件 | #5 元件套件之真瀏覽器測試作法相同而各自手寫: 由現行 `src` 以 rollup 編譯至 `test/_tmp/`、`setContent` 加 `addScriptTag` 載入本機檔案(不起伺服器、不占埠)、攔下並記錄全部請求與 console 錯誤、以父層元件掛載、解析 `w-playwright` 與 `vue`.建議抽為共用函數(輸入 `.vue` 檔、全域對照、父層模板與選項,回傳 page、errors、requests、close). | `test/tools/e2e-setup.mjs`;同工作區另有元件套件有同名而各自撰寫之檔 |
| 2026-12-30 | 全域技能 | role-coder-for-vue-ui(§6) | #6 建議補[離開元件即送出]之作法: ①以 `focusout`、`focusin` 判定,不看滑鼠位置;②按在元件內不可聚焦處所致之失焦,以 `mousedown` 之旗標判別,於 `mouseup` 與焦點回到元件內時清除,不用 `setTimeout(0)`(主執行緒忙碌時會漏);③送出延後至 `$nextTick` 並檢查是否已銷毀或已移出頁面,因移除元件時瀏覽器先使其失焦才執行 `beforeDestroy`,當下送出會寫入 `:key` 切換後之另一筆. | `src/WQuillVue.vue` 之 `onFocusout`、`leave`;`test/e2e-leave.test.mjs` |
| 2026-12-30 | 全域技能 | role-coder-for-validate(references/對拍工具.md) | #7 建議補: 植入差異之驗證須看[差異落在哪一格]而非[差異數不為0];工具本身有雜訊(如依內容計算之雜湊)時,差異數恆不為0,會掩蓋某種植入其實驗不出. | `sgud/exp/experience.md`〈離開判定與父層改值之改寫〉 |
| 2026-12-30 | 處置 | 本套件之回饋 #5～#7 | #8 主控核實:#5 列入主控排程(元件套件之真瀏覽器測試作法抽為 w-package-tools-e2e 之共用函數,另行評估);#6、#7 屬實,由主控併入全域技能;`vue` 與 `w-playwright` 已列入 devDependencies;驗收時另補[載入內容後清除復原紀錄](R06-5). | `src/WQuillVue.vue` `pasteHtml`;`test/e2e-value.test.mjs`〈復原只及於使用者之編輯〉 |
