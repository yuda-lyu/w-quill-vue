<template>
    <div style="display:inline-block;" :changeValue="changeValue">

        <div
            class="quill-editor"
            :style="`height:${useHeight}px;`"
        >
            <div ref="editor"></div>
        </div>

    </div>
</template>

<script>
import isstr from 'wsemi/src/isstr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import cdbl from 'wsemi/src/cdbl.mjs'
import _Quill from 'quill'


//以打包器匯入者一律用import進來之quill, 不受頁面另以script載入之他版全域Quill影響; UMD無從匯入時才取window.Quill(quill 2之dist/quill.js所掛)
//須判斷為函數: UMD之匯入取自全域變數quill, 頁面可能另有同名之實例或id為quill之元素
function getQuill() {
    if (typeof _Quill === 'function') {
        return _Quill
    }
    return window.Quill
}


//元件預設quill選項, 僅於未由settings覆蓋時使用
let def_options = {
    theme: 'snow',
    placeholder: 'Insert text here ...',
    readOnly: false,
}


let def_settings = {
    modules: {
        toolbar: [
            //{ size: ['small', false, 'large', 'huge'] }, //同步文本會出現額外換行問題
            ['bold', 'italic', 'underline', 'strike'],
            [{ 'color': [] }, { 'background': [] }],
            // [{ 'list': 'ordered' }, { 'list': 'bullet' }], //同步文本會出現額外換行問題
            [{ 'indent': '-1' }, { 'indent': '+1' }],
            [{ 'script': 'sub' }, { 'script': 'super' }],
            // [{ 'header': [1, 2, 3, false] }], //同步文本會出現額外換行問題
            [{ 'align': [] }],
            // ['blockquote', 'code-block'], //同步文本會出現額外換行問題
            // ['link', 'image', 'video'], //同步文本會出現額外換行問題
            // ['clean'], //暫不使用
        ],
    },
}


/**
 * @vue-prop {String} [value=''] 輸入富文本字串(HTML)，非字串視為未給，預設為''
 * @vue-prop {Object} [settings={}] 輸入quill設定物件，僅於掛載時讀取，非一般物件視為未給，readOnly為true時一律唯讀，預設值詳見原始碼
 * @vue-prop {Number} [height=250] 輸入高度數字，單位為px，非大於0之有限數字視為未給，預設為250
 * @vue-prop {Boolean} [editable=true] 輸入是否允許編輯，非布林值視為未給，預設true
 */
export default {
    props: {
        value: {
            type: String,
            default: '',
        },
        settings: {
            type: Object,
            default: () => ({}),
        },
        height: {
            type: Number,
            default: 250,
        },
        editable: {
            type: Boolean,
            default: true,
        },
    },
    data: function() {
        return {
            valueTrans: this.value, //初值直接取value, 避免首次render才由changeValue設值而使valueTrans之watch於掛載後多貼入一次
        }
    },
    mounted: function() {
        //console.log('mounted')

        let vo = this

        //是否離開元件以焦點判定, 於window與document之捕獲階段監聽, 不受頁面其他元件停止冒泡影響
        //監聽清單存於實例屬性, 供beforeDestroy以同一函數解除
        vo.listeners = [
            [window, 'mousedown', vo.onMousedown],
            [window, 'mouseup', vo.onMouseup],
            [window, 'focusout', vo.onFocusout],
            [window, 'focusin', vo.onFocusin],
            [window, 'blur', vo.onWindowBlur],
            [document, 'visibilitychange', vo.onVisibilitychange],
        ]
        vo.listeners.forEach(([target, name, f]) => {
            target.addEventListener(name, f, true)
        })

        //initQuill
        vo.initQuill()

    },
    beforeDestroy: function() {
        //console.log('beforeDestroy')

        let vo = this

        //removeEventListener, 未掛載即銷毀者無清單
        let listeners = vo.listeners || []
        listeners.forEach(([target, name, f]) => {
            target.removeEventListener(name, f, true)
        })
        vo.listeners = null

        //destroyQuill
        vo.destroyQuill()

    },
    watch: {

        valueTrans: function(newVal) {
            //console.log('watch valueTrans', newVal)

            let vo = this

            //check
            if (!vo.quill) {
                return
            }

            //check, 與編輯器現有內容相同者不重貼(含編輯器自身變更後之回灌), 不動游標與焦點
            if (newVal === vo.htmlLast) {
                return
            }

            //pasteHtml
            vo.pasteHtml(newVal)

        },

        useEditable: function() {
            //console.log('watch useEditable')

            let vo = this

            if (vo.quill) {
                vo.quill.enable(vo.isEditable())
            }

        },

    },
    computed: {

        useValue: function() {
            //console.log('computed useValue')

            let vo = this

            return isstr(vo.value) ? vo.value : ''
        },

        useHeight: function() {
            //console.log('computed useHeight')

            let vo = this

            return isenum(vo.height, { gt: 0 }) ? cdbl(vo.height) : 250
        },

        useEditable: function() {
            //console.log('computed useEditable')

            let vo = this

            return isbol(vo.editable) ? vo.editable : true
        },

        useSettings: function() {
            //console.log('computed useSettings')

            let vo = this

            return {
                ...def_settings,
                ...(isPlainObj(vo.settings) ? vo.settings : {}),
            }
        },

        changeValue: function() {
            //console.log('computed changeValue')

            let vo = this

            //save
            vo.valueTrans = vo.useValue

            //quill有問題, 解析例如有h1文本時(<p>abc中文123</p><p>a</p><p>b</p><h1>c</h1><p>d</p>)，會多解析出換行符號, 可只開放純文本編輯, 待後續quill修復
            // setTimeout(() => {
            //     if (vo.getEditor()) {
            //         console.log('vo.value', vo.value)
            //         console.log('vo.getEditor().getContents()', o2j(vo.getEditor().getContents()))
            //         console.log('')
            //     }
            // }, 100)

            return ''
        },

    },
    methods: {

        initQuill: function() {
            //console.log('methods initQuill')

            let vo = this

            //check, 重複呼叫者不重建
            if (vo.quill) {
                return
            }

            //settings, 僅於掛載時讀取, 故readOnly亦取當下之值
            let settings = vo.useSettings
            vo.settingsReadOnly = settings.readOnly === true

            //Quill, 非響應式(不放data), 避免Vue對Quill實例做深層代理
            let Quill = getQuill()

            //quill
            vo.quill = new Quill(vo.$refs.editor, {
                ...def_options,
                ...settings,
            })

            //set content, 貼入時尚未掛載事件, 故不觸發text-change
            vo.pasteHtml(vo.valueTrans)

            //enable
            vo.quill.enable(vo.isEditable())

            //text-change, 以編輯器內容更新valueTrans; 由父層之value貼入者不算變更, 否則未編輯過也會送出正規化後之HTML
            vo.fTextChange = () => {
                if (vo.pasting) {
                    return
                }
                vo.htmlLast = vo.getHtml()
                vo.valueTrans = vo.htmlLast
                vo.sent = false
            }
            vo.quill.on('text-change', vo.fTextChange)

        },

        destroyQuill: function() {
            //console.log('methods destroyQuill')

            let vo = this

            //check
            if (!vo.quill) {
                return
            }

            //quill 2無destroy, 故解除本元件掛載之事件並釋放實例參考
            vo.quill.off('text-change', vo.fTextChange)
            vo.fTextChange = null
            vo.quill = null

        },

        isEditable: function() {
            //console.log('methods isEditable')

            let vo = this

            //settings.readOnly與editable任一指定唯讀即為唯讀
            return !vo.settingsReadOnly && vo.useEditable
        },

        getHtml: function() {
            //console.log('methods getHtml')

            let vo = this

            //空內容(<p><br></p>)視為''
            let html = vo.quill.root.innerHTML
            return html === '<p><br></p>' ? '' : html
        },

        pasteHtml: function(html) {
            //console.log('methods pasteHtml')

            let vo = this

            //內容經DOMParser解析並轉為delta, 不直接寫入DOM; 不用clipboard.dangerouslyPasteHTML: 其必定設定選取, 會把焦點自使用者正在操作之元素搶來
            let focused = vo.quill.hasFocus()
            vo.pasting = true
            try {
                vo.quill.setContents(vo.quill.clipboard.convert({ html, text: '' }))
            }
            finally {
                vo.pasting = false
            }

            //clear, quill把設入內容記為可復原之一步; 不清除者, 使用者按復原會清空內容或換回前一筆, 離開時即以之送出
            vo.quill.getModule('history').clear()

            //焦點原在本編輯器者, 游標移至開頭(quill隨之更新工具列); 否則只更新工具列
            if (focused) {
                vo.quill.setSelection(0, 'silent')
            }
            else {
                vo.updateToolbar()
            }

            //save, 編輯器實際之HTML, 供判斷其後給予之值是否與現有內容相同
            vo.htmlLast = vo.getHtml()

        },

        updateToolbar: function() {
            //console.log('methods updateToolbar')

            let vo = this

            //check, 未啟用工具列, 或settings所給之工具列容器不存在(此時quill不建立controls)
            let toolbar = vo.quill.getModule('toolbar')
            if (!toolbar || !toolbar.controls) {
                return
            }

            //顯示內容開頭處之格式, 與設定選取於開頭者相同而不取得焦點; quill 2無對應之公開方法, 按鈕由toolbar模組更新, 下拉選單由主題之pickers更新
            toolbar.update({ index: 0, length: 0 })
            let pickers = vo.quill.theme.pickers || []
            pickers.forEach((picker) => {
                picker.update()
            })

        },

        getEditor: function() {
            //console.log('methods getEditor')

            let vo = this

            if (vo.quill) {
                return vo.quill
            }
            return null
        },

        isInside: function(target) {
            //console.log('methods isInside')

            let vo = this

            return target instanceof Node && vo.$el.contains(target)
        },

        onMousedown: function(e) {
            //console.log('methods onMousedown')

            let vo = this

            //按下元件內者, 供onFocusout判別隨後之失焦為此次按下所致
            vo.pressInside = vo.isInside(e.target)

            //按下元件外, 焦點仍在元件內者(如按捲軸, 或該處阻止了預設行為)不算離開; 將失焦者由onFocusout處理
            if (!vo.pressInside && !vo.isInside(document.activeElement)) {
                vo.leave()
            }

        },

        onMouseup: function() {
            //console.log('methods onMouseup')

            let vo = this

            vo.pressInside = false

        },

        onFocusout: function(e) {
            //console.log('methods onFocusout')

            let vo = this

            //check
            if (!vo.isInside(e.target)) {
                return
            }

            //check, 焦點移至元件內其他元素, 或按下元件內不可聚焦處而失焦者, 不算離開
            if (e.relatedTarget ? vo.isInside(e.relatedTarget) : vo.pressInside) {
                return
            }

            //leave
            vo.leave()

        },

        onFocusin: function(e) {
            //console.log('methods onFocusin')

            let vo = this

            //check
            if (!vo.isInside(e.target)) {
                vo.leave()
                return
            }

            //回到元件內, 其後之離開另計; 右鍵選單開啟時可能收不到mouseup, 故一併清除按下狀態
            vo.sent = false
            vo.pressInside = false

        },

        onWindowBlur: function(e) {
            //console.log('methods onWindowBlur')

            let vo = this

            //捕獲階段亦會收到各元素之blur, 只處理視窗者
            if (e.target === window) {
                vo.leave()
            }

        },

        onVisibilitychange: function() {
            //console.log('methods onVisibilitychange')

            let vo = this

            if (document.visibilityState === 'hidden') {
                vo.leave()
            }

        },

        leave: function() {
            //console.log('methods leave')

            let vo = this

            //延後至微任務: 移除元件時瀏覽器先使其失焦才銷毀, 當下送出會以父層已切換後之綁定寫入
            vo.$nextTick(() => {
                vo.onLostFocus()
            })

        },

        onLostFocus: function() {
            //console.log('methods onLostFocus')

            let vo = this

            //check, 已銷毀或已移出頁面(如keep-alive停用)者不送出
            if (!vo.quill || !vo.$el.isConnected) {
                return
            }

            //check, 同一次離開只送一次
            if (vo.sent) {
                return
            }

            //check, 同值就不觸發事件
            if (vo.valueTrans === vo.useValue) {
                return
            }

            //$emit
            vo.sent = true
            vo.$emit('input', vo.valueTrans)

        },

    },
}
</script>

<style scoped>
::v-deep .ql-container {
    font-size: inherit;
    font-family: inherit;
}
</style>
