import fs from 'fs'
import assert from 'assert/strict'
import { fileURLToPath } from 'url'
import { StubQuill, FakeNode, makeTarget, setGlobals, loadComponent, cleanup, makeVm } from './tools/loadWQuillVue.mjs'


//unit-quill2, 依賴、對外介面、選項、內容之貼入與輸出、文件(規則帳本 R01～R07、R09)
//以替身驅動元件之真實程式碼(test/tools/loadWQuillVue.mjs); 真瀏覽器之行為見 e2e-value、e2e-load
let NAME = 'unit-quill2'


let rd = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')


describe('unit-quill2:依賴、介面與內容', function() {

    let loaded = null
    let win = null
    let restore = null

    before(async function() {
        loaded = await loadComponent(NAME, StubQuill)
    })

    after(function() {
        cleanup(NAME)
    })

    beforeEach(function() {
        win = makeTarget()
        restore = setGlobals({ window: win, document: makeTarget(), Node: FakeNode })
    })

    afterEach(function() {
        restore()
    })

    let mount = (props = {}, ld = loaded) => makeVm(ld, props).mount()


    describe('依賴', function() {

        let pkg = JSON.parse(rd('../package.json'))

        it('R01 quill 宣告為 ^2.0.3, 已安裝者為 2.x 且含供使用端引用之檔', function() {
            assert.equal(pkg.dependencies.quill, '^2.0.3')
            assert.match(JSON.parse(rd('../node_modules/quill/package.json')).version, /^2\./)
            assert.ok(rd('../node_modules/quill/dist/quill.snow.css').length > 0)
            assert.ok(rd('../node_modules/quill/dist/quill.js').length > 0)
        })

        it('R02 依賴僅 quill 與 wsemi, 鎖檔不含 vue-quill-editor', function() {
            assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['quill', 'wsemi'])
            assert.equal(rd('../package-lock.json').includes('vue-quill-editor'), false)
        })

    })


    describe('所用之 Quill', function() {

        class Other extends StubQuill {}

        it('R03 匯入所得為 Quill 者用之, 即使另有全域 Quill', function() {
            win.Quill = Other
            assert.equal(mount().quill.constructor.name, 'StubQuill')
        })

        it('R03 匯入所得非 Quill(UMD 無從匯入, 或取得頁面之同名物件)者用全域 Quill', async function() {
            win.Quill = Other
            for (let v of [undefined, null, {}]) {
                let ld = await loadComponent(NAME, v)
                assert.equal(mount({}, ld).quill.constructor.name, 'Other')
            }
        })

    })


    describe('對外介面', function() {

        it('R06 props 為 value、settings、height、editable 及其型別與預設值', function() {
            let { props } = loaded.comp
            assert.deepEqual(Object.entries(props).map(([k, v]) => [k, v.type.name]), [['value', 'String'], ['settings', 'Object'], ['height', 'Number'], ['editable', 'Boolean']])
            let vm = makeVm(loaded)
            assert.deepEqual([vm.value, vm.settings, vm.height, vm.editable], ['', {}, 250, true])
            let vm2 = makeVm(loaded)
            assert.ok(vm.settings !== vm2.settings, '各實例之預設物件不共用')
        })

        it('R06 DOM 結構: 根 > .quill-editor(高度) > 編輯器之掛載點', function() {
            let root = mount({ height: 300 }).renderTree()
            assert.equal(root.data.staticStyle.display, 'inline-block')
            assert.equal(root.children.length, 1)
            let box = root.children[0]
            assert.equal(box.data.staticClass, 'quill-editor')
            assert.equal(box.data.style, 'height:300px;')
            assert.deepEqual(box.children.map((v) => [v.tag, v.data.ref]), [['div', 'editor']])
        })

        it('R09 height 非大於 0 之有限數字者取 250', function() {
            let rows = [[300, 300], [120.5, 120.5], [0.5, 0.5], ['300', 300], [0, 250], [-5, 250], [NaN, 250], [Infinity, 250], [null, 250], ['', 250], ['abc', 250], [{}, 250]]
            for (let [height, expected] of rows) {
                assert.equal(makeVm(loaded, { height }).useHeight, expected, String(height))
            }
        })

        it('R09 value 非字串者取空字串, 掛載時與執行期皆然', function() {
            for (let value of [null, 123, {}, ['a'], true]) {
                let vm = mount({ value })
                assert.equal(vm.valueTrans, '')
                assert.equal(vm.quill.root.innerHTML, '<p><br></p>')
                vm.set({ value: 'abc' })
                assert.equal(vm.quill.root.innerHTML, '<p>abc</p>')
                vm.set({ value })
                assert.equal(vm.quill.root.innerHTML, '<p><br></p>')
            }
        })

    })


    describe('選項', function() {

        let toolbar = (vm) => vm.quill.opts.modules.toolbar.flat().map((v) => (typeof v === 'string' ? v : Object.entries(v).flat().map(String).join('=')))

        it('R04 預設選項與預設工具列', function() {
            let vm = mount()
            let { theme, placeholder, readOnly } = vm.quill.opts
            assert.deepEqual({ theme, placeholder, readOnly }, { theme: 'snow', placeholder: 'Insert text here ...', readOnly: false })
            assert.deepEqual(toolbar(vm), ['bold', 'italic', 'underline', 'strike', 'color=', 'background=', 'indent=-1', 'indent=+1', 'script=sub', 'script=super', 'align='])
        })

        it('R03 settings 淺層覆蓋預設選項, 未給之鍵沿用預設; 其後改變者不重建', function() {
            let vm = mount({ settings: { placeholder: 'P', modules: { toolbar: ['bold'] } } })
            let q = vm.quill
            assert.deepEqual([q.opts.theme, q.opts.placeholder, toolbar(vm)], ['snow', 'P', ['bold']])
            vm.set({ settings: { placeholder: 'Q' } })
            assert.ok(vm.quill === q, '須沿用既有實例')
            vm = mount({ settings: { theme: 'bubble' } })
            assert.equal(vm.quill.opts.theme, 'bubble')
            assert.equal(toolbar(vm).length, 11)
        })

        it('R09 settings 非一般物件者視同未給', function() {
            for (let settings of [null, [1], 'abc', 123, new Map()]) {
                assert.deepEqual(Object.keys(mount({ settings }).quill.opts).sort(), ['modules', 'placeholder', 'readOnly', 'theme'])
            }
        })

    })


    describe('可否編輯', function() {

        it('R06 settings.readOnly 為 true 或 editable 為 false 者唯讀, 掛載時與執行期皆然; editable 非布林者取 true', function() {
            let rows = [
                [undefined, undefined, true],
                [undefined, true, true],
                [undefined, false, false],
                [undefined, null, true],
                [undefined, 0, true],
                [undefined, 'false', true],
                [false, true, true],
                [false, false, false],
                ['true', true, true],
                [true, undefined, false],
                [true, true, false],
                [true, false, false],
            ]
            for (let [readOnly, editable, expected] of rows) {
                let msg = `readOnly=${readOnly}, editable=${editable}`
                let settings = { readOnly }
                assert.equal(mount({ settings, editable }).quill.enabled, expected, `掛載時 ${msg}`)
                let vm = mount({ settings, editable: !expected })
                vm.set({ editable })
                assert.equal(vm.quill.enabled, expected, `執行期 ${msg}`)
            }
        })

        it('R06 掛載後改變 settings.readOnly 不影響可否編輯', function() {
            let vm = mount({ settings: {} })
            vm.set({ settings: { readOnly: true }, editable: false })
            vm.set({ editable: true })
            assert.equal(vm.quill.enabled, true)
        })

    })


    describe('內容', function() {

        it('R05 輸出為編輯器之 HTML, 空內容為空字串', function() {
            let vm = mount({ value: 'abc' })
            vm.quill.edit('<p>a<strong>b</strong></p>')
            assert.equal(vm.valueTrans, '<p>a<strong>b</strong></p>')
            vm.quill.edit('<p><br></p>')
            assert.equal(vm.valueTrans, '')
        })

        it('R03 內容經 clipboard.convert 轉換後設入(不傳 text, 使 HTML 一律依 HTML 解析)', function() {
            let vm = mount({ value: 'a' })
            vm.set({ value: '<p>b</p>' })
            assert.deepEqual(vm.quill.converted, [{ html: 'a', text: '' }, { html: '<p>b</p>', text: '' }])
        })

        it('R06 由父層設入者不算使用者之變更: 掛載時與執行期皆保留父層之原值', function() {
            let vm = mount({ value: 'abc' })
            assert.equal(vm.valueTrans, 'abc')
            vm.set({ value: 'new' })
            assert.equal(vm.quill.root.innerHTML, '<p>new</p>')
            assert.equal(vm.valueTrans, 'new')
        })

        it('R06 與編輯器現有內容相同者不重設: 使用者輸入之回灌, 父層給予正規化後之同一內容', function() {
            let vm = mount({ value: 'abc' })
            let n = () => vm.quill.converted.length
            assert.equal(n(), 1, '掛載時只設入一次')
            vm.set({ value: '<p>abc</p>' })
            assert.equal(n(), 1, '掛載時之內容')
            vm.set({ value: 'de' })
            assert.equal(n(), 2)
            vm.set({ value: '<p>de</p>' })
            assert.equal(n(), 2, '執行期之內容')
            vm.quill.edit('<p>def</p>')
            vm.flush()
            assert.equal(n(), 2, '使用者輸入')
            vm.set({ value: '<p>def</p>' })
            assert.equal(n(), 2, '父層收下使用者之輸入')
            vm.set({ value: '' })
            assert.equal(vm.quill.root.innerHTML, '<p><br></p>')
            vm.set({ value: '<p>def</p>' })
            assert.equal(vm.quill.root.innerHTML, '<p>def</p>', '清空後設回')
            assert.equal(n(), 4)
        })

        it('R06 與 value 無關之重繪不影響編輯中之內容', function() {
            let vm = mount({ value: 'abc' })
            vm.quill.edit('<p>abcX</p>')
            vm.set({ height: 100, settings: {} })
            assert.equal(vm.quill.root.innerHTML, '<p>abcX</p>')
            assert.equal(vm.valueTrans, '<p>abcX</p>')
        })

        it('R06 設入內容時, 焦點不在編輯器者不設定選取(不搶焦點), 焦點在編輯器者游標移至開頭', function() {
            let vm = mount({ value: 'abc' })
            vm.set({ value: 'b' })
            assert.deepEqual(vm.quill.selections, [])
            let bar = [{ index: 0, length: 0 }, 'picker']
            assert.deepEqual(vm.quill.toolbarUpdates, [...bar, ...bar], '掛載時與執行期各更新工具列一次, 先按鈕後下拉選單')
            vm.quill.focused = true
            vm.set({ value: 'c' })
            assert.deepEqual(vm.quill.selections, [[0, 'silent']])
            assert.equal(vm.quill.toolbarUpdates.length, 4, '設定選取者由 quill 更新工具列')
        })

        it('R06 沒有工具列、工具列之容器不存在、主題沒有下拉選單者, 設入內容不拋錯', function() {
            let vm = mount({ value: 'abc' })
            vm.quill.toolbarUpdates = []
            let { toolbar } = vm.quill
            vm.quill.toolbar = undefined
            vm.set({ value: 'b' })
            vm.quill.toolbar = { ...toolbar, controls: undefined }
            vm.set({ value: 'c' })
            assert.deepEqual(vm.quill.toolbarUpdates, [])
            vm.quill.toolbar = toolbar
            vm.quill.theme = {}
            vm.set({ value: 'd' })
            assert.deepEqual(vm.quill.toolbarUpdates, [{ index: 0, length: 0 }])
            assert.equal(vm.quill.root.innerHTML, '<p>d</p>')
        })

        it('R06 設入內容時拋錯者, 其後使用者之變更仍計入', function() {
            let vm = mount({ value: 'abc' })
            vm.quill.failNext = true
            assert.throws(() => vm.set({ value: 'b' }), /setContents failed/)
            vm.quill.edit('<p>c</p>')
            assert.equal(vm.valueTrans, '<p>c</p>')
        })

    })


    describe('README 與範例', function() {

        it('R07 樣式與腳本指向 quill 2.0.3, 無 1.x', function() {
            for (let rel of ['../README.md', '../examples/ex-default.html']) {
                let s = rd(rel)
                assert.ok(s.includes('quill@2.0.3/dist/quill.snow.css'), rel)
                assert.ok(s.includes('quill@2.0.3/dist/quill.js'), rel)
                assert.equal(/quill@1\./.test(s), false, rel)
            }
        })

        it('R07 README 之範例皆綁定 content, 且列有使用端可見之變化', function() {
            let s = rd('../README.md')
            let binds = [...s.matchAll(/v-model="([^"]*)"/g)].map((v) => v[1])
            assert.deepEqual([...new Set(binds)], ['content'])
            assert.ok(binds.length >= 3, `範例數 ${binds.length}`)
            assert.match(s, /^## Breaking changes/m)
        })

    })

})
