//流程: 三種載入方式所用之 Quill、重複初始化、反覆掛載與銷毀(規則帳本 R01、R03、R08)
//層級: e2e(真瀏覽器、真 Quill、真 Vue 2.7; 元件自現行 src 編譯, 不依賴 dist 已重建)
//使用者操作: 真滑鼠與真鍵盤; 掛載、銷毀與重複初始化為父層程式所為, 於頁面內執行
//副作用: 無(頁面內之資料隨瀏覽器關閉消失; 編譯之暫存夾於 after 刪除)
import assert from 'assert/strict'
import { createE2e, settle } from './tools/e2e-setup.mjs'


let ED = '#qa .ql-editor'
let HOST = () => ({ data: { a: 'abc', show: true } })
let ONE = '<div><w-quill-vue id="qa" v-if="show" v-model="a"></w-quill-vue><div id="blank" style="height:80px">blank</div></div>'


describe('e2e-load:載入、重複初始化與銷毀', function() {

    let e2e = createE2e('e2e-load')
    let ctx = null

    before(async function() {
        this.timeout(e2e.timeout)
        await e2e.setup(['umd', 'bundle'])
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

    let open = async (opt) => {
        ctx = await e2e.open({ template: ONE, host: HOST, ...opt })
        return ctx.page
    }

    //canEdit, 編輯器可用: 顯示初值, 打字後離開父層收到新值
    let canEdit = async (page) => {
        assert.equal(await page.innerHTML(ED), '<p>abc</p>')
        await page.click(ED)
        await page.keyboard.press('Control+End')
        await page.keyboard.type('X')
        await page.click('#blank')
        await page.waitForFunction(() => window.vm.a !== 'abc')
        assert.equal(await page.evaluate(() => window.vm.a), '<p>abcX</p>')
        assert.deepEqual(ctx.errors, [])
        assert.deepEqual(ctx.requests, [])
    }

    //oldQuill, 頁面另以 script 載入之舊版全域, 一經使用即拋錯
    let oldQuill = () => {
        window.Quill = class {
            constructor() {
                throw new Error('old global Quill is used')
            }
        }
        window.__old = window.Quill
    }

    it('打包器匯入, 頁面沒有全域 Quill: 可用', async function() {
        let page = await open({ kind: 'bundle' })
        assert.equal(await page.evaluate(() => typeof window.Quill), 'undefined', '前提')
        await canEdit(page)
    })

    it('打包器匯入, 頁面另有舊版之全域 Quill: 用匯入者, 不動該全域', async function() {
        let page = await open({ kind: 'bundle', before: oldQuill })
        await canEdit(page)
        assert.equal(await page.evaluate(() => window.Quill === window.__old), true)
    })

    it('UMD 配合全域 Quill: 可用', async function() {
        let page = await open({ kind: 'umd' })
        assert.equal(await page.evaluate(() => window.vm.$children[0].getEditor() instanceof window.Quill), true)
        await canEdit(page)
    })

    it('UMD 配合全域 Quill, 頁面另有名為 quill 之變數(如 id 為 quill 之元素): 可用', async function() {
        let page = await open({
            kind: 'umd',
            before: () => {
                let el = document.createElement('div')
                el.id = 'quill'
                document.body.appendChild(el)
            }
        })
        assert.equal(await page.evaluate(() => window.quill instanceof HTMLElement), true, '前提')
        await canEdit(page)
    })

    it('預設工具列之各格式皆可套用, 版面高度為 height', async function() {
        let page = await open({})
        let html = () => page.innerHTML(ED)
        await page.click(ED)
        await page.keyboard.press('Control+A')
        //[按鈕, 套用後之內容], 再按一次即取消
        let rows = [
            ['.ql-bold', '<p><strong>abc</strong></p>'],
            ['.ql-italic', '<p><em>abc</em></p>'],
            ['.ql-underline', '<p><u>abc</u></p>'],
            ['.ql-strike', '<p><s>abc</s></p>'],
            ['.ql-script[value="sub"]', '<p><sub>abc</sub></p>'],
            ['.ql-script[value="super"]', '<p><sup>abc</sup></p>'],
        ]
        for (let [sel, expected] of rows) {
            await page.click(`#qa button${sel}`)
            assert.equal(await html(), expected, sel)
            await page.click(`#qa button${sel}`)
            assert.equal(await html(), '<p>abc</p>', `取消 ${sel}`)
        }
        await page.click('#qa button.ql-indent[value="+1"]')
        assert.equal(await html(), '<p class="ql-indent-1">abc</p>')
        await page.click('#qa button.ql-indent[value="-1"]')
        assert.equal(await html(), '<p>abc</p>')
        for (let [name, value, expected] of [
            ['align', 'center', '<p class="ql-align-center">abc</p>'],
            ['color', '#e60000', '<p class="ql-align-center"><span style="color: rgb(230, 0, 0);">abc</span></p>'],
            ['background', '#ffff00', '<p class="ql-align-center"><span style="color: rgb(230, 0, 0); background-color: rgb(255, 255, 0);">abc</span></p>'],
        ]) {
            await page.click(`#qa .ql-${name} .ql-picker-label`)
            await page.click(`#qa .ql-${name} .ql-picker-item[data-value="${value}"]`)
            assert.equal(await html(), expected, name)
        }
        assert.equal(await page.evaluate(() => document.querySelector('#qa .quill-editor').getBoundingClientRect().height), 250)
        assert.deepEqual(ctx.errors, [])
    })

    it('重複呼叫 initQuill: 沿用既有實例, 不重複建立工具列與監聽', async function() {
        let page = await open({})
        let r = await page.evaluate(() => {
            let c = window.vm.$children[0]
            let q = c.getEditor()
            c.initQuill()
            return [q === c.getEditor(), document.querySelectorAll('#qa .ql-toolbar').length, document.querySelectorAll('#qa .ql-editor').length]
        })
        assert.deepEqual(r, [true, 1, 1])
        await canEdit(page)
    })

    it('掛載、銷毀 200 次: window、document、body 之監聽淨增 0, 強制回收後之節點與監聽總數不隨次數成長', async function() {
        let page = await open({
            before: () => {
                window.__ls = {}
                for (let [name, target] of [['window', window], ['document', document], ['body', document.body]]) {
                    let set = []
                    window.__ls[name] = set
                    let { addEventListener, removeEventListener } = target
                    target.addEventListener = function(...args) {
                        set.push(args)
                        return addEventListener.apply(this, args)
                    }
                    target.removeEventListener = function(...args) {
                        let i = set.findIndex((v) => v[0] === args[0] && v[1] === args[1] && v[2] === args[2])
                        if (i >= 0) {
                            set.splice(i, 1)
                        }
                        return removeEventListener.apply(this, args)
                    }
                }
            }
        })
        let cycle = (n) => page.evaluate(async (n) => {
            let { vm } = window
            for (let i = 0; i < n; i++) {
                vm.show = false
                await vm.$nextTick()
                vm.show = true
                await vm.$nextTick()
            }
        }, n)
        let count = () => page.evaluate(() => Object.values(window.__ls).map((v) => v.length))
        let cdp = await page.context().newCDPSession(page)
        let dom = async () => {
            await settle(page)
            for (let i = 0; i < 4; i++) {
                await cdp.send('HeapProfiler.collectGarbage')
            }
            let { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
            return { nodes, jsEventListeners }
        }
        let c0 = await count()
        assert.ok(c0[0] > 0, '前提: 元件確有登錄監聽')
        await cycle(50)
        let d1 = await dom()
        await cycle(150)
        assert.deepEqual(await count(), c0)
        //回收之時點不完全固定, 容許差一個實例(約 550 個節點); 若每次銷毀皆殘留, 此處將多出 150 個實例
        let d2 = await dom()
        assert.ok(d2.nodes - d1.nodes < 1200, `節點 ${d1.nodes} -> ${d2.nodes}`)
        assert.ok(d2.jsEventListeners - d1.jsEventListeners < 500, `監聽 ${d1.jsEventListeners} -> ${d2.jsEventListeners}`)
        await page.evaluate(() => (window.vm.show = false))
        await settle(page)
        assert.deepEqual(await count(), [0, 0, 0], '全部銷毀後')
        assert.deepEqual(ctx.errors, [])
    })

})
