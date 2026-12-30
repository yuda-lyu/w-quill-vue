//流程: 父層改變 value、settings、editable、height(規則帳本 R03、R05、R06、R09)
//層級: e2e(真瀏覽器、真 Quill、真 Vue 2.7; 元件自現行 src 編譯, 不依賴 dist 已重建)
//使用者操作: 真滑鼠與真鍵盤; 改變 prop 為父層程式所為, 於頁面內執行
//每案: ①新瀏覽器開宿主頁 ②操作 ③驗畫面上編輯器之內容、焦點與游標(以其後輸入文字之落點)、父層收到之 input ④驗沒有 console 之錯誤與警告、對外請求
//副作用: 無(頁面內之資料隨瀏覽器關閉消失; 編譯之暫存夾於 after 刪除)
import assert from 'assert/strict'
import { createE2e, settle } from './tools/e2e-setup.mjs'


let ED = '#qa .ql-editor'
let EB = '#qb .ql-editor'

let HOST = () => ({
    data: { a: 'abc', b: '<p>xyz</p>', n: 0, trim: false, editable: true, evs: [] },
    methods: {
        inA(v) {
            this.evs.push(v)
            this.a = this.trim ? v.replace(/ /g, '') : v
        },
    },
})

let OUT = '<input id="before"><button id="after">after</button><div id="blank" style="height:40px">blank</div>'
let ONE = `<div>${OUT}<w-quill-vue id="qa" :value="a" :editable="editable" @input="inA"></w-quill-vue></div>`
let TWO = `<div>${OUT}<w-quill-vue id="qa" :value="a" @input="inA"></w-quill-vue><w-quill-vue id="qb" v-model="b"></w-quill-vue></div>`


describe('e2e-value:父層改變 value 與其他 prop', function() {

    let e2e = createE2e('e2e-value')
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

    let open = async (template = ONE) => {
        ctx = await e2e.open({ template, host: HOST })
        await settle(ctx.page)
        return ctx.page
    }

    let set = async (page, data) => {
        await page.evaluate((data) => Object.assign(window.vm, data), data)
        await settle(page)
    }

    let evs = async (page) => {
        await settle(page)
        return await page.evaluate(() => window.vm.evs.slice())
    }

    let html = (page, sel = ED) => page.innerHTML(sel)

    let clean = (expected = []) => {
        assert.deepEqual(ctx.errors, expected, 'console 之錯誤與警告')
        assert.deepEqual(ctx.requests, [], '對外請求')
    }

    it('父層改變 value: 顯示新內容, 焦點留在使用者正在輸入之欄位, 不自行送出', async function() {
        let page = await open()
        await page.click('#before')
        await page.keyboard.type('1')
        await set(page, { a: 'new' })
        await page.keyboard.type('2')
        assert.equal(await page.inputValue('#before'), '12')
        assert.equal(await html(page), '<p>new</p>')
        await page.click('#blank')
        assert.deepEqual(await evs(page), [])
        //點入再離開而未編輯者亦不送出正規化後之 HTML
        await page.click(ED)
        await page.click('#blank')
        assert.deepEqual(await evs(page), [])
        clean()
    })

    it('設入內容後工具列顯示開頭處之格式, 掛載時與執行期皆然, 且不取得焦點; 不啟用工具列或其容器不存在者可用', async function() {
        let page = await open(`<div>${OUT}<w-quill-vue id="qa" :value="a" @input="inA"></w-quill-vue><w-quill-vue id="qb" :value="a" :settings="{ modules: { toolbar: false } }"></w-quill-vue><w-quill-vue id="qc" :value="a" :settings="{ modules: { toolbar: '#none' } }"></w-quill-vue></div>`)
        let bar = () => page.evaluate(() => {
            let q = (s) => document.querySelector(`#qa .ql-toolbar ${s}`)
            return [q('.ql-bold').className, q('.ql-align .ql-picker-item.ql-selected').getAttribute('data-value')]
        })
        assert.deepEqual(await bar(), ['ql-bold', null])
        await page.click('#before')
        await set(page, { a: '<p class="ql-align-center"><strong>new</strong></p>' })
        assert.deepEqual(await bar(), ['ql-bold ql-active', 'center'])
        assert.equal(await page.evaluate(() => document.activeElement.id), 'before')
        for (let sel of [ED, EB, '#qc .ql-editor']) {
            assert.equal(await html(page, sel), '<p class="ql-align-center"><strong>new</strong></p>', sel)
        }
        assert.deepEqual(ctx.errors.map((s) => s.split(',')[0]), ['error: quill:toolbar Container required for toolbar {container: #none'], 'quill 對容器不存在之提示')
    })

    it('父層改變 B 之 value 時, 正在編輯之 A 不失焦, 續打之文字不遺失', async function() {
        let page = await open(TWO)
        await page.click(ED)
        await page.keyboard.press('Control+End')
        await page.keyboard.type('1')
        await set(page, { b: '<p>new</p>' })
        await page.keyboard.type('2')
        assert.equal(await html(page), '<p>abc12</p>')
        assert.equal(await html(page, EB), '<p>new</p>')
        assert.deepEqual(await evs(page), [], 'A 未離開')
        clean()
    })

    it('兩個元件綁同一值: 於 A 編輯後離開, B 同步顯示而不取得焦點', async function() {
        let page = await open(TWO.replace('v-model="b"', ':value="a"'))
        await page.click(ED)
        await page.keyboard.press('Control+End')
        await page.keyboard.type('1')
        await page.click('#before')
        await page.keyboard.type('2')
        assert.equal(await html(page, EB), '<p>abc1</p>')
        assert.equal(await page.inputValue('#before'), '2')
        assert.deepEqual(await evs(page), ['<p>abc1</p>'])
        clean()
    })

    it('焦點在編輯器內時父層改為不同內容: 保有焦點, 游標移至開頭', async function() {
        let page = await open()
        await page.click(ED)
        await page.keyboard.press('Control+End')
        await set(page, { a: '<p>new</p>' })
        await page.keyboard.type('1')
        assert.equal(await html(page), '<p>1new</p>')
        clean()
    })

    it('父層給與現有內容相同之值: 不重貼, 游標不動(掛載時之內容與執行期改變之內容皆然)', async function() {
        let page = await open()
        await page.evaluate((s) => {
            window.__n = 0
            new MutationObserver((ms) => (window.__n += ms.length)).observe(document.querySelector(s), { childList: true, subtree: true, characterData: true })
        }, ED)
        let mid = async () => {
            await page.click(ED)
            await page.keyboard.press('Control+Home')
            await page.keyboard.press('ArrowRight')
            await settle(page)
            await page.evaluate(() => (window.__n = 0))
        }
        await mid()
        await set(page, { a: '<p>abc</p>' })
        assert.equal(await page.evaluate(() => window.__n), 0, '掛載時之內容: 編輯區之節點未變動')
        await page.keyboard.type('1')
        assert.equal(await html(page), '<p>a1bc</p>')
        await set(page, { a: 'de<b>f</b>' })
        assert.equal(await html(page), '<p>de<strong>f</strong></p>')
        await mid()
        await set(page, { a: '<p>de<strong>f</strong></p>' })
        assert.equal(await page.evaluate(() => window.__n), 0, '執行期改變之內容: 編輯區之節點未變動')
        await page.keyboard.type('2')
        assert.equal(await html(page), '<p>d2e<strong>f</strong></p>')
        clean()
    })

    it('復原只及於使用者之編輯: 剛開啟時按復原不清空內容, 父層換成另一筆後按復原、重做不回到前一筆, 離開時皆不送出', async function() {
        let page = await open()
        //剛開啟, 未編輯
        await page.click(ED)
        await page.keyboard.press('Control+z')
        assert.equal(await html(page), '<p>abc</p>')
        await page.click('#blank')
        assert.deepEqual(await evs(page), [])
        //編輯後可復原至載入之內容, 不越過之
        await page.click(ED)
        await page.keyboard.press('Control+End')
        await page.keyboard.type('1')
        assert.equal(await html(page), '<p>abc1</p>')
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+z')
        assert.equal(await html(page), '<p>abc</p>')
        await page.keyboard.press('Control+y')
        assert.equal(await html(page), '<p>abc1</p>')
        await page.click('#blank')
        assert.deepEqual(await evs(page), ['<p>abc1</p>'])
        //父層換成另一筆
        await set(page, { a: '<p>second</p>' })
        await page.click(ED)
        await page.keyboard.press('Control+z')
        assert.equal(await html(page), '<p>second</p>')
        await page.keyboard.press('Control+y')
        assert.equal(await html(page), '<p>second</p>')
        await page.click('#blank')
        assert.deepEqual(await evs(page), ['<p>abc1</p>'])
        clean()
    })

    it('父層清空後再設回同一內容: 皆如實顯示, 不送出', async function() {
        let page = await open()
        await set(page, { a: '' })
        assert.equal(await html(page), '<p><br></p>')
        await set(page, { a: 'abc' })
        assert.equal(await html(page), '<p>abc</p>')
        await page.click('#blank')
        assert.deepEqual(await evs(page), [])
        clean()
    })

    it('使用者清空內容後離開: 送出空字串; 父層設回原內容時如實顯示', async function() {
        let page = await open()
        await page.click(ED)
        await page.keyboard.press('Control+A')
        await page.keyboard.press('Delete')
        await page.click('#blank')
        assert.deepEqual(await evs(page), [''])
        await set(page, { a: 'abc' })
        assert.equal(await html(page), '<p>abc</p>')
        clean()
    })

    it('父層把送出之值改寫(去除空白)後傳回: 顯示父層之值', async function() {
        let page = await open()
        await set(page, { trim: true })
        await page.click(ED)
        await page.keyboard.press('Control+End')
        await page.keyboard.type(' 1')
        await page.click('#blank')
        assert.deepEqual(await evs(page), ['<p>abc 1</p>'])
        assert.equal(await page.evaluate(() => window.vm.a), '<p>abc1</p>')
        assert.equal(await html(page), '<p>abc1</p>')
        clean()
    })

    it('settings 以模板內之物件字面值給予: 父層頻繁重繪時編輯器不重建, 編輯中之內容與游標不變', async function() {
        let page = await open(`<div>${OUT}<span id="n">{{ n }}</span><w-quill-vue id="qa" :value="a" :settings="{ placeholder: 'P' + n, modules: { toolbar: [['bold']] } }" @input="inA"></w-quill-vue></div>`)
        await page.evaluate(() => (window.__q = window.vm.$children[0].getEditor()))
        await page.click(ED)
        await page.keyboard.press('Control+End')
        for (let i = 1; i <= 5; i++) {
            await page.keyboard.type(String(i))
            await set(page, { n: i })
        }
        assert.equal(await page.textContent('#n'), '5', '前提: 父層確有重繪')
        assert.equal(await html(page), '<p>abc12345</p>')
        assert.equal(await page.getAttribute(ED, 'data-placeholder'), 'P0', 'settings 僅於掛載時讀取')
        assert.equal(await page.locator('#qa .ql-toolbar').count(), 1)
        assert.equal(await page.evaluate(() => window.__q === window.vm.$children[0].getEditor()), true)
        clean()
    })

    //R06-4: settings.readOnly 與 editable 任一指定唯讀即為唯讀
    it('settings.readOnly 為 true: 掛載後、editable 切換後、另一元件送出後皆唯讀; 未指定者依 editable', async function() {
        let page = await open(`<div>${OUT}<w-quill-vue id="qa" :value="a" @input="inA"></w-quill-vue><w-quill-vue id="qb" v-model="b" :editable="editable" :settings="{ readOnly: true }"></w-quill-vue><w-quill-vue id="qc" v-model="b" :editable="editable"></w-quill-vue></div>`)
        let ce = () => page.evaluate(() => ['#qb', '#qc'].map((s) => document.querySelector(`${s} .ql-editor`).getAttribute('contenteditable')).join())
        assert.equal(await ce(), 'false,true', '掛載後')
        await set(page, { editable: false })
        assert.equal(await ce(), 'false,false', 'editable 改為 false')
        await page.click(ED)
        await page.keyboard.type('1')
        await page.click('#blank')
        assert.equal((await evs(page)).length, 1, '前提: 另一元件已送出')
        assert.equal(await ce(), 'false,false', '另一元件送出後, editable 為 false')
        await set(page, { editable: true })
        assert.equal(await ce(), 'false,true', 'editable 改回 true')
        await page.click(ED)
        await page.keyboard.type('2')
        await page.click('#blank')
        assert.equal((await evs(page)).length, 2, '前提: 另一元件已送出')
        assert.equal(await ce(), 'false,true', '另一元件送出後, editable 為 true')
        await page.click(EB)
        await page.keyboard.type('Q')
        assert.equal(await html(page, EB), '<p>xyz</p>', '唯讀者打字無作用')
        clean()
    })

    //R09: 給了而無效者視同未給
    it('無效之 height、editable、value、settings 視同未給, 有效者照用', async function() {
        //[屬性, 高度, 可否編輯, 內容, 工具列按鈕數(預設工具列為 11 個群組項)]
        let rows = [
            ['', 250, 'true', '<p><br></p>'],
            [':height="null"', 250, 'true', '<p><br></p>'],
            [':height="NaN"', 250, 'true', '<p><br></p>'],
            [':height="Infinity"', 250, 'true', '<p><br></p>'],
            [':height="0"', 250, 'true', '<p><br></p>'],
            [':height="-5"', 250, 'true', '<p><br></p>'],
            [':height="\'\'"', 250, 'true', '<p><br></p>'],
            [':height="120.5"', 120.5, 'true', '<p><br></p>'],
            [':height="\'300\'"', 300, 'true', '<p><br></p>'],
            [':editable="null"', 250, 'true', '<p><br></p>'],
            [':editable="0"', 250, 'true', '<p><br></p>'],
            [':editable="false"', 250, 'false', '<p><br></p>'],
            [':value="null"', 250, 'true', '<p><br></p>'],
            [':value="123"', 250, 'true', '<p><br></p>'],
            [':value="{}"', 250, 'true', '<p><br></p>'],
            [':value="\'s\'"', 250, 'true', '<p>s</p>'],
            [':settings="null"', 250, 'true', '<p><br></p>'],
            [':settings="[1]"', 250, 'true', '<p><br></p>'],
            [':settings="\'s\'"', 250, 'true', '<p><br></p>'],
        ]
        let page = await open(`<div>${rows.map(([attr], i) => `<w-quill-vue id="r${i}" ${attr}></w-quill-vue>`).join('')}</div>`)
        let got = await page.evaluate((n) => Array.from({ length: n }, (v, i) => {
            let r = document.querySelector(`#r${i}`)
            let ed = r.querySelector('.ql-editor')
            return [r.querySelector('.quill-editor').getBoundingClientRect().height, ed.getAttribute('contenteditable'), ed.innerHTML, r.querySelectorAll('.ql-toolbar .ql-formats').length]
        }), rows.length)
        assert.deepEqual(got.map((v, i) => [rows[i][0], ...v]), rows.map((v) => [...v, 5]))
        //不因此新增警告: 只有 Vue 對型別不符之既有提示
        assert.deepEqual(ctx.errors.filter((s) => !s.includes('Invalid prop: type check failed')), [])
    })

})
