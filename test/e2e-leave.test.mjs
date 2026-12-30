//流程: 使用者離開編輯器時送出內容(規則帳本 R06、R08)
//層級: e2e(真瀏覽器、真 Quill、真 Vue 2.7; 元件自現行 src 編譯, 不依賴 dist 已重建)
//使用者操作: 真滑鼠與真鍵盤; 頁面以程式移動焦點、視窗失焦、分頁隱藏、父層移除元件非使用者於頁面內之操作, 於頁面內執行並於各案註明
//每案: ①新瀏覽器開宿主頁 ②操作 ③驗父層收到之 input 次數與內容、畫面上編輯器之內容與焦點 ④驗沒有 console 之錯誤與警告、對外請求
//副作用: 無(頁面內之資料隨瀏覽器關閉消失; 編譯之暫存夾於 after 刪除)
import assert from 'assert/strict'
import { createE2e, settle } from './tools/e2e-setup.mjs'


let ED = '#qa .ql-editor'

//HOST, 父層; mode 為 'ignore' 者收到 input 而不更新 value
let HOST = () => ({
    data: { a: '<p>abc</p>', b: '<p>xyz</p>', id: 'k1', drafts: { k1: '<p>one</p>', k2: '<p>two</p>' }, show: true, mode: '', height: 250, evs: [] },
    methods: {
        inA(v) {
            this.evs.push(v)
            if (this.mode === 'close') {
                this.show = false
            }
            if (this.mode !== 'ignore') {
                this.a = v
            }
        },
    },
})

let QA = '<w-quill-vue id="qa" v-if="show" :value="a" :height="height" @input="inA"></w-quill-vue>'
let ONE = `<div><input id="before">${QA}<div style="height:60px"></div><button id="after">after</button><button id="keep" @mousedown.prevent>keep</button><div id="blank" style="height:80px">blank</div></div>`
let TWO = `<div>${QA}<w-quill-vue id="qb" v-model="b"></w-quill-vue><div id="blank" style="height:80px">blank</div></div>`


describe('e2e-leave:離開編輯器時送出內容', function() {

    let e2e = createE2e('e2e-leave')
    let ctx = null

    before(async function() {
        this.timeout(e2e.timeout)
        await e2e.setup()
    })

    after(function() {
        e2e.teardown()
    })

    afterEach(async function() {
        if (ctx) {
            await ctx.close()
        }
        ctx = null
    })

    let open = async (template = ONE, data = {}) => {
        ctx = await e2e.open({ template, host: HOST })
        await ctx.page.evaluate((data) => Object.assign(window.vm, data), data)
        return ctx.page
    }

    //evs, 父層至今收到之 input; 先等候全部非同步處理結束, 故亦可證明其後不再有
    let evs = async (page) => {
        await settle(page)
        return await page.evaluate(() => window.vm.evs.slice())
    }

    //edit, 點入編輯區並於文末輸入, 滑鼠停在元件內
    let edit = async (page, text = 'X', sel = ED) => {
        await page.click(sel)
        await page.keyboard.press('Control+End')
        await page.keyboard.type(text)
    }

    //pressToolbarBlank, 按下工具列之空白處(不可聚焦), 編輯區因而失焦
    let pressToolbarBlank = async (page) => {
        let b = await page.locator('#qa .ql-toolbar').boundingBox()
        await page.mouse.click(b.x + b.width - 4, b.y + 4)
        assert.equal(await page.evaluate(() => document.activeElement === document.body), true, '前提: 編輯區已失焦而焦點不在任何元素')
    }

    let clean = () => {
        assert.deepEqual(ctx.errors, [], 'console 之錯誤與警告')
        assert.deepEqual(ctx.requests, [], '對外請求')
    }

    //R06-1: 焦點移到元件外, 不論滑鼠停在何處, 皆送出一次
    let ways = [
        ['按下元件外之按鈕', (page) => page.click('#after')],
        ['按下元件外不可聚焦處', (page) => page.click('#blank')],
        ['滑鼠停在元件內, 程式呼叫元件外元素之 focus()', (page) => page.evaluate(() => document.querySelector('#before').focus())],
        ['滑鼠停在元件內, 程式呼叫編輯區之 blur()', (page) => page.evaluate(() => document.activeElement.blur())],
        ['滑鼠停在元件內, 程式呼叫 getEditor().blur()', (page) => page.evaluate(() => window.vm.$children[0].getEditor().blur())],
    ]
    for (let [name, leave] of ways) {
        it(`${name}: 送出一次`, async function() {
            let page = await open()
            await edit(page)
            assert.deepEqual(await evs(page), [], '離開前不送出')
            await leave(page)
            assert.deepEqual(await evs(page), ['<p>abcX</p>'])
            clean()
        })
    }

    it('滑鼠停在元件內, 以 Shift+Tab 經工具列離開: 於工具列內不送出, 離開元件時送出一次', async function() {
        let page = await open()
        await edit(page)
        let nInside = 0
        for (let i = 0; i < 60; i++) {
            await page.keyboard.press('Shift+Tab')
            if (await page.evaluate(() => document.activeElement.id === 'before')) {
                break
            }
            nInside += await page.evaluate(() => (document.querySelector('#qa .ql-toolbar').contains(document.activeElement) ? 1 : 0))
            assert.deepEqual(await page.evaluate(() => window.vm.evs.slice()), [], '焦點仍在工具列內')
        }
        assert.ok(nInside >= 5, `前提: 焦點經過工具列之各按鈕(${nInside})`)
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        clean()
    })

    it('滑鼠停在元件內, 編輯區未攔下 Tab 時以 Tab 離開: 送出一次', async function() {
        let page = await open(ONE.replace('@input', ':settings="{ modules: { toolbar: [[\'bold\']], keyboard: { bindings: { tab: null } } } }" @input'))
        await edit(page)
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement.id), 'after')
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        clean()
    })

    //R06-2、R06-3: 按在工具列而失焦者不送出, 其後離開才送出
    let later = [
        ['按下元件外', (page) => page.click('#blank')],
        ['焦點移到元件外', (page) => page.evaluate(() => document.querySelector('#before').focus())],
        ['視窗失焦', (page) => page.evaluate(() => window.dispatchEvent(new Event('blur')))], //無頭瀏覽器之分頁恆模擬為有焦點, 以事件代之
        ['分頁隱藏', (page) => page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
            document.dispatchEvent(new Event('visibilitychange'))
        })],
    ]
    for (let [name, signal] of later) {
        it(`按在工具列空白處而失焦不送出, 其後${name}時送出一次`, async function() {
            let page = await open()
            await edit(page)
            await pressToolbarBlank(page)
            assert.deepEqual(await evs(page), [], '按在工具列不送出')
            await signal(page)
            assert.deepEqual(await evs(page), ['<p>abcX</p>'])
            clean()
        })
    }

    it('按工具列之粗體鈕後續打字不送出, 離開時送出含格式之內容一次', async function() {
        let page = await open()
        await edit(page, '')
        await page.click('#qa .ql-bold')
        await page.keyboard.type('X')
        assert.deepEqual(await evs(page), [])
        await page.click('#after')
        assert.deepEqual(await evs(page), ['<p>abc<strong>X</strong></p>'])
        clean()
    })

    it('高度 100 時點選超出元件下緣之色票: 按下與套用皆不送出, 離開時送出套用後之內容', async function() {
        let page = await open(ONE, { height: 100 })
        await edit(page)
        await page.keyboard.press('Control+A')
        await page.click('#qa .ql-color .ql-picker-label')
        let item = page.locator('#qa .ql-color .ql-picker-item').last()
        let bRoot = await page.locator('#qa').boundingBox()
        let bItem = await item.boundingBox()
        assert.ok(bItem.y + bItem.height / 2 > bRoot.y + bRoot.height, '前提: 色票中心在元件下緣之外')
        await item.hover()
        await page.mouse.down()
        assert.deepEqual(await evs(page), [], '按下時')
        await page.mouse.up()
        assert.deepEqual(await evs(page), [], '套用後')
        await page.click('#after')
        assert.deepEqual(await evs(page), ['<p><span style="color: rgb(61, 20, 102);">abcX</span></p>'])
        clean()
    })

    it('內容與 value 相同者離開時不送出: 未編輯, 或改後改回', async function() {
        let page = await open()
        await page.click(ED)
        await page.click('#after')
        assert.deepEqual(await evs(page), [], '未編輯')
        await edit(page)
        await page.keyboard.press('Backspace')
        await page.click('#after')
        assert.deepEqual(await evs(page), [], '改後改回')
        await edit(page, 'Y')
        await page.click('#after')
        assert.deepEqual(await evs(page), ['<p>abcY</p>'], '對照: 有變更即送出')
        clean()
    })

    it('同一次離開只送一次: 父層不更新 value 時, 其後於元件外之操作不再送出; 回到元件內再離開者另計', async function() {
        let page = await open(ONE, { mode: 'ignore' })
        await edit(page)
        await page.click('#after')
        await page.click('#blank')
        await page.click('#before')
        await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        await page.click(ED)
        await page.click('#after')
        assert.deepEqual(await evs(page), ['<p>abcX</p>', '<p>abcX</p>'])
        clean()
    })

    it('按下元件外而焦點仍在編輯區者(該處阻止了預設行為)不送出', async function() {
        let page = await open()
        await edit(page)
        await page.click('#keep')
        assert.equal(await page.evaluate(() => document.activeElement.className), 'ql-editor')
        assert.deepEqual(await evs(page), [])
        clean()
    })

    it('編輯區已有焦點時再次點選編輯區, 其後以程式失焦: 送出一次', async function() {
        let page = await open()
        await edit(page)
        await page.click(ED)
        await page.evaluate(() => document.activeElement.blur())
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        clean()
    })

    it('以右鍵按在工具列空白處而未收到放開(選單開啟中), 其後程式聚焦再失焦: 送出一次', async function() {
        let page = await open()
        await edit(page)
        let b = await page.locator('#qa .ql-toolbar').boundingBox()
        await page.mouse.move(b.x + b.width - 4, b.y + 4)
        await page.mouse.down({ button: 'right' })
        assert.deepEqual(await evs(page), [], '按在工具列不送出')
        await page.evaluate(() => window.vm.$children[0].getEditor().focus())
        await settle(page)
        await page.evaluate(() => document.activeElement.blur())
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        clean()
    })

    it('以輸入法組字中失焦: 送出之內容含組字中之文字', async function() {
        let page = await open()
        await edit(page, '')
        let cdp = await page.context().newCDPSession(page)
        await cdp.send('Input.imeSetComposition', { text: '測試', selectionStart: 2, selectionEnd: 2 })
        await page.click('#after')
        assert.deepEqual(await evs(page), ['<p>abc測試</p>'])
        clean()
    })

    //R08: 銷毀不主動送出
    it('編輯中由父層移除元件: 不送出', async function() {
        let page = await open()
        await edit(page)
        await page.evaluate(() => (window.vm.show = false))
        await page.click('#blank')
        assert.deepEqual(await evs(page), [])
        clean()
    })

    it('父層於移除前先呼叫 getEditor().blur() 並等候 $nextTick: 送出後才移除', async function() {
        let page = await open()
        await edit(page)
        await page.evaluate(async () => {
            let { vm } = window
            vm.$children[0].getEditor().blur()
            await vm.$nextTick()
            vm.show = false
        })
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        assert.equal(await page.locator('#qa').count(), 0)
        clean()
    })

    it('編輯中由父層以 :key 換成另一筆: 舊內容不寫入另一筆', async function() {
        let page = await open('<div><w-quill-vue id="qa" :key="id" v-model="drafts[id]"></w-quill-vue><div id="blank" style="height:80px">blank</div></div>')
        await edit(page)
        await page.evaluate(() => (window.vm.id = 'k2'))
        await page.click('#blank')
        await settle(page)
        assert.deepEqual(await page.evaluate(() => ({ ...window.vm.drafts })), { k1: '<p>one</p>', k2: '<p>two</p>' })
        clean()
    })

    it('keep-alive 停用時不送出, 不寫入另一筆; 恢復顯示後離開時送出', async function() {
        let page = await open('<div><keep-alive><w-quill-vue id="qa" :key="id" v-model="drafts[id]"></w-quill-vue></keep-alive><div id="blank" style="height:80px">blank</div></div>')
        let drafts = async () => {
            await settle(page)
            return await page.evaluate(() => ({ ...window.vm.drafts }))
        }
        await edit(page)
        await page.evaluate(() => (window.vm.id = 'k2'))
        await page.click('#blank')
        assert.deepEqual(await drafts(), { k1: '<p>one</p>', k2: '<p>two</p>' }, '停用中')
        await page.evaluate(() => (window.vm.id = 'k1'))
        await page.click('#blank')
        assert.deepEqual(await drafts(), { k1: '<p>oneX</p>', k2: '<p>two</p>' }, '恢復顯示後')
        clean()
    })

    //R06-5: 多個實例
    it('兩個元件: 由 A 直接點入 B, A 送出, B 保有焦點且隨即輸入之文字不遺失', async function() {
        let page = await open(TWO)
        await edit(page)
        await edit(page, 'Y', '#qb .ql-editor')
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        await page.keyboard.type('Z')
        await page.click('#blank')
        await settle(page)
        assert.equal(await page.evaluate(() => window.vm.b), '<p>xyzYZ</p>')
        clean()
    })

    it('兩個元件: A 送出後隨即由父層移除, B 始終可編輯', async function() {
        let page = await open(TWO, { mode: 'close' })
        await page.evaluate(() => {
            window.__ce = []
            let el = document.querySelector('#qb .ql-editor')
            new MutationObserver(() => window.__ce.push(el.getAttribute('contenteditable'))).observe(el, { attributes: true, attributeFilter: ['contenteditable'] })
        })
        await edit(page)
        await edit(page, 'Y', '#qb .ql-editor')
        assert.deepEqual(await evs(page), ['<p>abcX</p>'])
        assert.equal(await page.locator('#qa').count(), 0, '前提: A 已移除')
        assert.deepEqual(await page.evaluate(() => window.__ce), [], 'B 之 contenteditable 未曾改變')
        await page.click('#blank')
        await settle(page)
        assert.equal(await page.evaluate(() => window.vm.b), '<p>xyzY</p>')
        clean()
    })

})
