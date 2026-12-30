import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import compiler from 'vue-template-compiler'


//輔助工具(非測試檔): 於 node 下載入 src/WQuillVue.vue 之 <template> 與 <script>, 以替身取代 quill、Vue 實例與瀏覽器, 驅動並觀察元件
//- 真實: 元件之全部程式碼(props、data、computed、watch、methods、生命週期)、模板(由 vue-template-compiler 編譯)與 wsemi
//- 替身: quill(StubQuill)、Vue 實例(makeVm)、window 與 document(makeTarget)、DOM 節點(FakeNode); 與真實環境不同之處見各函數之註解, 該等部分由 e2e 測試涵蓋
//- 臨時檔寫於 test/_tmp/<案名>/, 由 cleanup 刪除


let fdTmpRoot = fileURLToPath(new URL('../_tmp/', import.meta.url))
let fpVue = fileURLToPath(new URL('../../src/WQuillVue.vue', import.meta.url))
let nLoad = 0


//StubQuill, quill 2 之替身: 記錄呼叫; 內容只保存 HTML 字串, 以 normalize 模擬 quill 之正規化(無標籤之文字包為段落, 空內容為 <p><br></p>)
//setContents 同真實 quill 於內容改變時同步觸發 text-change; 未提供 quill 2 已移除之 pasteHTML 與本元件不得使用之 getSemanticHTML, 呼叫即拋錯
export class StubQuill {

    constructor(el, opts) {
        this.el = el
        this.opts = opts
        this.handlers = {}
        this.enabled = !opts.readOnly
        this.focused = false
        this.converted = []
        this.selections = []
        this.failNext = false
        this.toolbarUpdates = []
        this.toolbar = { controls: [], update: (range) => this.toolbarUpdates.push(range) }
        this.history = { clear: () => {} } //復原之行為由 e2e-value 以真 quill 驗證
        this.theme = { pickers: [{ update: () => this.toolbarUpdates.push('picker') }] }
        this.root = { innerHTML: '<p><br></p>' }
        this.clipboard = {
            convert: (v) => {
                this.converted.push(v)
                return { delta: v.html }
            },
        }
    }

    static normalize(html) {
        if (html === '') {
            return '<p><br></p>'
        }
        return html.startsWith('<') ? html : `<p>${html}</p>`
    }

    setContents({ delta }) {
        if (this.failNext) {
            this.failNext = false
            throw new Error('setContents failed')
        }
        this.edit(StubQuill.normalize(delta))
    }

    //edit, 內容改變並觸發 text-change, 測試以之模擬使用者輸入
    edit(html) {
        if (this.root.innerHTML !== html) {
            this.root.innerHTML = html
            this.emit('text-change')
        }
    }

    setSelection(...args) {
        this.selections.push(args)
        this.focused = true //真實 quill 設定選取時編輯器即取得焦點
    }

    hasFocus() {
        return this.focused
    }

    getModule(name) {
        return { toolbar: this.toolbar, history: this.history }[name]
    }

    enable(b = true) {
        this.enabled = b
    }

    on(name, fn) {
        this.handlers[name] = [...(this.handlers[name] || []), fn]
    }

    //off, 同 eventemitter3: 未給函數時清除該事件之全部監聽
    off(name, fn) {
        this.handlers[name] = fn ? (this.handlers[name] || []).filter((v) => v !== fn) : []
    }

    emit(name) {
        for (let fn of this.handlers[name] || []) {
            fn()
        }
    }

    count() {
        return Object.values(this.handlers).flat().length
    }

}


//FakeNode, DOM 節點之替身, 只有從屬關係
export class FakeNode {

    constructor(parent = null) {
        this.parent = parent
        this.isConnected = true
    }

    contains(node) {
        for (let n = node; n; n = n.parent) {
            if (n === this) {
                return true
            }
        }
        return false
    }

}


//makeTarget, window 與 document 之替身: 登錄與解除監聽同瀏覽器以(事件名, 函數, 是否捕獲)識別; fire 不模擬冒泡, 直接呼叫全部監聽
export function makeTarget(props = {}) {
    let target = {
        listeners: [],
        addEventListener: (type, fn, capture = false) => {
            target.listeners.push({ type, fn, capture })
        },
        removeEventListener: (type, fn, capture = false) => {
            let i = target.listeners.findIndex((v) => v.type === type && v.fn === fn && v.capture === capture)
            if (i >= 0) {
                target.listeners.splice(i, 1)
            }
        },
        fire: (type, e = {}) => {
            for (let v of target.listeners.filter((v) => v.type === type)) {
                v.fn(e)
            }
        },
        ...props,
    }
    return target
}


//setGlobals, 於全域安裝瀏覽器替身, 回傳還原函數
export function setGlobals(globals) {
    let olds = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    for (let [k, value] of Object.entries(globals)) {
        Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
    }
    return () => {
        for (let [k, d] of olds) {
            delete globalThis[k]
            if (d) {
                Object.defineProperty(globalThis, k, d)
            }
        }
    }
}


//loadComponent, 載入元件, 每次皆為全新之模組; quillImport 為 import 'quill' 所得之物(quill 2 於 node 無 document 而無法載入)
export async function loadComponent(name, quillImport) {

    let sfc = compiler.parseComponent(fs.readFileSync(fpVue, 'utf8').replace(/\r\n/g, '\n'))
    let code = sfc.script.content.replace(/^import _Quill from 'quill'$/m, 'const _Quill = globalThis.__quillImport')
    if (code === sfc.script.content) {
        throw new Error('can not find the import of quill in src/WQuillVue.vue')
    }
    let { render, errors } = compiler.compile(sfc.template.content)
    if (errors.length > 0) {
        throw new Error(errors.join('\n'))
    }

    //寫入 test/_tmp/<案名>/, 位於套件根目錄之下故裸引用可由 node_modules 解析
    let fd = path.join(fdTmpRoot, name)
    fs.mkdirSync(fd, { recursive: true })
    nLoad++
    let fp = path.join(fd, `WQuillVue-${process.pid}-${nLoad}.mjs`)
    fs.writeFileSync(fp, code, 'utf8')

    let restore = setGlobals({ __quillImport: quillImport })
    try {
        let mod = await import(pathToFileURL(fp).href)
        return { comp: mod.default, render: new Function(render) } // eslint-disable-line no-new-func
    }
    finally {
        restore()
        fs.rmSync(fp)
    }
}


//cleanup, 刪除該案名之暫存夾
export function cleanup(name) {
    fs.rmSync(path.join(fdTmpRoot, name), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    try {
        fs.rmdirSync(fdTmpRoot)
    }
    catch (err) {} //尚有其他測試檔之暫存夾時保留
}


//makeVm, Vue 實例之替身:
//- computed 同 Vue 快取, 所依賴之 prop 改變才重算(故與 value 無關之重繪不會重設編輯中之內容)
//- set(props) 為父層改變 prop: 重繪、依序執行 watch 至穩定、再執行 $nextTick 之佇列; 真實 Vue 為非同步, 此處同步完成
//- $emit('input') 記於 emitted, 並呼叫 vm.onInput(若有)
export function makeVm({ comp, render }, props = {}) {
    let vm = {}
    let data = { ...props }
    let vers = {}
    let tracking = null
    let ticks = []

    let track = (k) => {
        if (tracking) {
            tracking.set(k, vers[k] || 0)
        }
    }

    for (let [k, def] of Object.entries(comp.props)) {
        let dv = typeof def.default === 'function' ? def.default() : def.default
        Object.defineProperty(vm, k, {
            get: () => {
                track(k)
                return data[k] === undefined ? dv : data[k]
            }
        })
    }
    for (let [k, f] of Object.entries(comp.methods)) {
        vm[k] = f.bind(vm)
    }
    for (let [k, f] of Object.entries(comp.computed)) {
        let deps = null
        let value = null
        Object.defineProperty(vm, k, {
            get: () => {
                if (!deps || [...deps].some(([p, v]) => (vers[p] || 0) !== v)) {
                    let outer = tracking
                    tracking = new Map()
                    value = f.call(vm)
                    deps = tracking
                    tracking = outer
                }
                for (let p of deps.keys()) {
                    track(p)
                }
                return value
            }
        })
    }
    Object.assign(vm, comp.data.call(vm))

    vm.$el = new FakeNode()
    vm.$refs = { editor: new FakeNode(vm.$el) }
    vm.emitted = []
    vm.$emit = (name, v) => {
        vm.emitted.push([name, v])
        if (vm.onInput) {
            vm.onInput(v)
        }
    }
    vm.$nextTick = (f) => {
        ticks.push(f)
    }

    //render, 回傳{tag,data,children}之樹
    vm._c = (tag, a, b) => (Array.isArray(a) ? { tag, data: {}, children: a } : { tag, data: a || {}, children: b || [] })
    vm.renderTree = () => render.call(vm)

    let olds = {}
    let runWatch = () => {
        for (let n = 0; n < 100; n++) {
            let k = Object.keys(comp.watch).find((k) => vm[k] !== olds[k])
            if (!k) {
                return
            }
            let old = olds[k]
            olds[k] = vm[k]
            comp.watch[k].call(vm, olds[k], old)
        }
        throw new Error('watch does not settle')
    }
    let saveOlds = () => {
        for (let k of Object.keys(comp.watch)) {
            olds[k] = vm[k]
        }
    }

    vm.flush = () => {
        vm.renderTree()
        runWatch()
        while (ticks.length > 0) {
            ticks.shift()()
            vm.renderTree()
            runWatch()
        }
    }
    vm.set = (props) => {
        for (let [k, v] of Object.entries(props)) {
            data[k] = v
            vers[k] = (vers[k] || 0) + 1
        }
        vm.flush()
    }

    //mount, watch 於首次渲染之前即建立
    vm.mount = () => {
        saveOlds()
        vm.renderTree()
        comp.mounted.call(vm)
        vm.flush()
        return vm
    }
    vm.destroy = () => comp.beforeDestroy.call(vm)

    return vm
}
