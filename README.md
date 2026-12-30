# w-quill-vue
A wrapper for [quill](https://github.com/slab/quill) 2.x in Vue 2.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![language](https://img.shields.io/badge/vue-2.x-brightgreen.svg)](https://github.com/vuejs/vue) 
[![npm version](http://img.shields.io/npm/v/w-quill-vue.svg?style=flat)](https://npmjs.org/package/w-quill-vue) 
[![npm download](https://img.shields.io/npm/dt/w-quill-vue.svg)](https://npmjs.org/package/w-quill-vue) 
[![npm download](https://img.shields.io/npm/dm/w-quill-vue.svg)](https://npmjs.org/package/w-quill-vue) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-quill-vue.svg)](https://www.jsdelivr.com/package/npm/w-quill-vue)

## 定位

以Vue2封裝Quill之富文本編輯器元件套件

## 何時用 / 不適用

- 適用:在 Vue2 表單以 `v-model` 綁定 HTML 富文本,內容於編輯器失去焦點時送出
- 適用:需要 Quill 2 工具列,以 `settings` 調整、以 `editable` 切換唯讀
- 不適用:要用 CKEditor 5 者請用 w-ckeditor-vue
- 不適用:Markdown 編輯請用 w-vditor-vue
- 不適用:伺服端渲染;quill 2 載入時即需要瀏覽器之 `document`,於伺服端匯入本套件會拋錯,須只在用戶端載入(如於 `mounted` 內以 `import()` 載入)

## API 一覽

<!-- wpt:api:start files=WQuillVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WQuillVue | [value], [settings], [height], [editable] |  |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:
> **default:** [ex-default.html](https://yuda-lyu.github.io/w-quill-vue/examples/ex-default.html) [[source code](https://github.com/yuda-lyu/w-quill-vue/blob/master/docs/examples/ex-default.html)]

## Installation

### Using npm(ES6 module):
```alias
npm i w-quill-vue
```
By import:
```alias
<w-quill-vue 
    v-model="content"
></w-quill-vue>

import 'quill/dist/quill.snow.css'
import WQuillVue from 'w-quill-vue'

Vue.component('w-quill-vue', WQuillVue)
```

### In a browser(UMD module):

Add script for quill.
```alias
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.snow.css" />
<script src="https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.js"></script>
```

Add script for vue.
```alias
<script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>
```

Add script for w-quill-vue.
```alias
<script src="https://yuda-lyu.github.io/w-quill-vue/dist/w-quill-vue.umd.js"></script>
```

Directly use:
```alias
<w-quill-vue 
    v-model="content"
></w-quill-vue>

Vue.component('w-quill-vue', window['w-quill-vue'])

new Vue({
    el: '#app',
    data: {
        content: 'abc中文123'
    }
})
```

## 用法

以 `v-model` 綁定 HTML 字串(取自 `docs/examples/ex-default.html`)。以打包器匯入時,所用之 quill 隨本套件安裝並一併打包,不需另以 `<script>` 載入;頁面另有全域 `window.Quill`(如他處載入之舊版)亦不受其影響。直接於瀏覽器使用 UMD 檔時,須先載入 quill 2 之 `dist/quill.js`(見上節):

```vue
<template>
    <w-quill-vue v-model="content"></w-quill-vue>
</template>

<script>
import 'quill/dist/quill.snow.css'
import WQuillVue from 'w-quill-vue'

export default {
    components: { WQuillVue },
    data: function() {
        return {
            content: 'abc中文123',
        }
    },
}
</script>
```

### 送出時機

- 焦點離開元件時,內容與 `value` 不同即以 `input` 送出一次。焦點如何離開皆同:按下元件外、以鍵盤移走、以程式呼叫他處之 `focus()` 或編輯區之 `blur()`,以及視窗失焦、分頁隱藏。
- 於元件內操作(工具列之按鈕、空白處、選色面板)不算離開;編輯區因此失去焦點者,於其後離開元件時送出。
- 元件被移除(`v-if`、改變 `:key`、切換路由)時不送出編輯中之內容。需要者於移除前先使焦點離開(如 `getEditor().blur()`)並等候 `$nextTick`,或以 `getEditor().root.innerHTML` 讀取。

### 父層改變 `value`

- 編輯器顯示新內容,不取得焦點,不影響使用者正在操作之其他欄位或編輯器,亦不因此送出 `input`。給予之值與編輯器現有內容相同者不重設,游標不變。復原(Ctrl+Z)只及於其後使用者之編輯,不回到先前之內容。
- 於 `input` 處理中改寫內容(如去除空白)再寫回 `value` 者,顯示改寫後之內容;但改寫之結果與寫回前之 `value` 完全相同時,Vue 不通知元件,編輯器仍顯示使用者輸入之內容。需要還原者改用 `getEditor()` 設定內容,或改變 `:key` 重建。

### `settings`、`editable`、`height`

- `settings` 僅於掛載時讀取,以模板內之物件字面值給予亦可。
- `settings.readOnly` 為 `true` 或 `editable` 為 `false` 者唯讀。
- 無效值視同未給:`value` 非字串取 `''`,`height` 非大於 0 之有限數字取 250(數字字串可用),`editable` 非布林取 `true`,`settings` 非一般物件取 `{}`。

## Breaking changes (晚於 2.0.92)

| 項目 | 2.0.92 以前 | 之後 | 使用端須做 |
| --- | --- | --- | --- |
| 送出時機 | 滑鼠停在元件內時,以鍵盤或程式移走焦點不送出;按下元件外之按鈕、先按工具列空白處再離開者亦不送出 | 依焦點判定,皆送出一次(見〈送出時機〉) | 曾以他法補取未送出之內容者可移除;`input` 之處理函數須能接受較以往多之次數 |
| `settings.readOnly` | 被 `editable` 之預設值蓋過而可編輯 | 為 `true` 即唯讀 | 誤給 `readOnly: true` 而仍須編輯者移除之;須動態切換者改用 `editable` |
| 父層改變 `value` | 編輯器取得焦點,並於未操作時自行送出一次正規化後之 HTML(如 `abc` 變為 `<p>abc</p>`) | 不取得焦點,不送出 | 依賴此次送出以取得正規化結果者,改以 `getEditor().root.innerHTML` 讀取;需要聚焦者呼叫 `getEditor().focus()` |
| 復原(Ctrl+Z) | 可越過載入之內容:剛開啟即按會清空,`value` 換成另一筆後按會換回前一筆,離開時一併送出 | 只及於載入後之編輯 | 無 |
| 頁面有多個編輯器 | 任一個送出時,全部編輯器停止編輯 50 毫秒,直接點入另一編輯器者失去焦點 | 互不影響 | 無 |
| 匯入本套件而頁面另有全域 `Quill` | 使用全域者 | 使用匯入者;UMD 仍使用全域者 | 於全域 `Quill` 註冊自訂格式或模組者,改於 `import Quill from 'quill'` 所得者註冊 |
| 無效之 props | `height` 為 0、負數或非數字時無高度;`editable` 為 `null` 或 `0` 時唯讀;`value` 為物件時拋錯 | 取預設值 | 欲唯讀者明給 `editable` 為 `false` |
| 實例之內部屬性 | `fMousemove`、`bInElement` 等 | 移除 | 改用 props、`input` 與 `getEditor()` |

## Breaking changes (since quill 2)
This package now creates the editor with quill 2.0.3 directly; `vue-quill-editor` (quill 1 only) is no longer used or installed. The props (`value`, `settings`, `height`, `editable`), the `input` event and the `v-model` behavior (the value is the HTML of the editor and is emitted when the editor loses focus) are unchanged. What you may notice:

- **Assets:** load the quill 2 files: `quill/dist/quill.snow.css` (bundler) or the `quill@2.0.3` CDN files shown above. The quill 1 CDN files (`quill.min.js`, `quill.snow.min.css`) must no longer be used.
- **HTML of lists and code blocks:** quill 2 writes lists as `<ol><li data-list="bullet|ordered"><span class="ql-ui" contenteditable="false"></span>...</li></ol>` (quill 1: `<ul>`/`<ol>`) and code blocks as `<div class="ql-code-block-container"><div class="ql-code-block">` (quill 1: `<pre class="ql-syntax">`). Such HTML renders correctly inside the editor (with the quill css); if you show the value elsewhere, check it. Paragraphs, bold/italic/underline/strike, color/background, indent, sub/superscript, alignment and links (the default toolbar and its formats) produce the same HTML as before. A heading pasted between paragraphs no longer gets an extra empty paragraph in front of it.
- **`getEditor()`** returns a quill 2 instance. Quill 1 APIs are gone or changed (for example `pasteHTML` was removed, use `clipboard.dangerouslyPasteHTML`; `clipboard.convert` now takes `{ html, text }`), see [Upgrading to 2.0](https://quilljs.com/docs/upgrading-to-2-0). The options `strict` and `scrollingContainer`, and the clipboard option `matchVisual`, no longer exist in quill 2.
- **Bundlers:** quill 2 is published as ES modules written with modern syntax; older toolchains (for example webpack 4) may need to transpile `quill` (not verified here). Internet Explorer is not supported by quill 2.
- **Security:** pasted or bound HTML such as `<img src="x" onerror="...">` was executed by quill 1.3.7 and is not executed by quill 2.0.3. This package reads the value from `quill.root.innerHTML` and does not use `getSemanticHTML()` (GHSA-v3m3-f69x-jf25, HTML export, no patched release yet). The value is HTML: sanitize it before showing it to other users with `v-html`.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-quill-vue/module-WQuillVue.html).