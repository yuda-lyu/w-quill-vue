import assert from 'assert/strict'
import { StubQuill, FakeNode, makeTarget, setGlobals, loadComponent, cleanup, makeVm } from './tools/loadWQuillVue.mjs'


//unit-lifecycle, 掛載、離開編輯器之判定、銷毀(規則帳本 R03、R06、R08)
//以替身驅動元件之真實程式碼(test/tools/loadWQuillVue.mjs); 真瀏覽器之行為見 e2e-leave、e2e-load
let NAME = 'unit-lifecycle'


describe('unit-lifecycle:掛載、離開與銷毀', function() {

    let loaded = null
    let win = null
    let doc = null
    let restore = null
    let outside = null

    before(async function() {
        loaded = await loadComponent(NAME, StubQuill)
    })

    after(function() {
        cleanup(NAME)
    })

    beforeEach(function() {
        win = makeTarget()
        doc = makeTarget({ activeElement: null, visibilityState: 'visible' })
        outside = new FakeNode()
        restore = setGlobals({ window: win, document: doc, Node: FakeNode })
    })

    afterEach(function() {
        restore()
    })

    let mount = (props = { value: 'abc' }) => makeVm(loaded, props).mount()

    let inputs = (vm) => {
        vm.flush()
        return vm.emitted
    }

    //focus, 焦點自 from 移至 to(null 為不在任何元素), 事件次序同瀏覽器
    let focus = (vm, from, to) => {
        doc.activeElement = to
        if (from) {
            win.fire('focusout', { target: from, relatedTarget: to })
        }
        if (to) {
            win.fire('focusin', { target: to, relatedTarget: from })
        }
        vm.flush()
    }

    //press, 按下 target; to 為因此取得焦點之元素, 未給者焦點不變
    let press = (vm, target, to) => {
        win.fire('mousedown', { target })
        if (to !== undefined) {
            focus(vm, doc.activeElement, to)
        }
        vm.flush()
    }

    //edit, 點入編輯區並輸入
    let edit = (vm, html = '<p>abcX</p>') => {
        press(vm, vm.$refs.editor, vm.$refs.editor)
        win.fire('mouseup', { target: vm.$refs.editor })
        vm.quill.edit(html)
        vm.flush()
    }

    let SENT = [['input', '<p>abcX</p>']]


    describe('掛載', function() {

        it('R03 於 $refs.editor 建立一個 Quill 實例, getEditor 回傳之; 未掛載者回傳 null', function() {
            let vm = makeVm(loaded, {})
            assert.equal(vm.getEditor(), null)
            vm.mount()
            assert.ok(vm.quill instanceof StubQuill)
            assert.ok(vm.getEditor() === vm.quill, 'getEditor 須為該實例')
            assert.ok(vm.quill.el === vm.$refs.editor, '須建立於 $refs.editor')
        })

        it('R03 重複呼叫 initQuill 不重建', function() {
            let vm = mount()
            let q = vm.quill
            vm.initQuill()
            assert.ok(vm.quill === q, '須沿用既有實例')
            assert.equal(q.count(), 1)
            assert.equal(q.converted.length, 1)
        })

        it('R08 監聽登錄於 window 與 document 之捕獲階段', function() {
            mount()
            let list = (t) => t.listeners.map((v) => `${v.type}:${v.capture}`).sort()
            assert.deepEqual(list(win), ['blur:true', 'focusin:true', 'focusout:true', 'mousedown:true', 'mouseup:true'])
            assert.deepEqual(list(doc), ['visibilitychange:true'])
        })

    })


    describe('離開判定', function() {

        //[說明, 編輯後之操作, 是否送出]
        let cases = [
            ['焦點移到元件外之元素', (vm) => focus(vm, vm.$refs.editor, outside), true],
            ['焦點移走而不在任何元素(程式呼叫 blur)', (vm) => focus(vm, vm.$refs.editor, null), true],
            ['焦點移到元件內之其他元素', (vm) => focus(vm, vm.$refs.editor, new FakeNode(vm.$el)), false],
            ['按下元件外可聚焦處', (vm) => press(vm, outside, outside), true],
            ['按下元件外不可聚焦處', (vm) => press(vm, outside, null), true],
            ['按下元件外而焦點仍在編輯區', (vm) => press(vm, outside), false],
            ['按下元件內不可聚焦處而失焦', (vm) => press(vm, vm.$el, null), false],
            ['按下 window 本身(非節點)而焦點仍在編輯區', (vm) => press(vm, win), false],
            ['視窗失焦', (vm) => win.fire('blur', { target: win }), true],
            ['頁面內元素之 blur(捕獲階段亦會收到)', (vm) => win.fire('blur', { target: vm.$refs.editor }), false],
            ['分頁隱藏', (vm) => {
                doc.visibilityState = 'hidden'
                doc.fire('visibilitychange', {})
            }, true],
            ['分頁恢復顯示', (vm) => doc.fire('visibilitychange', {}), false],
            ['元件外之元素失焦', (vm) => win.fire('focusout', { target: outside, relatedTarget: null }), false],
        ]
        for (let [name, act, sent] of cases) {
            it(`R06 ${name}: ${sent ? '送出一次' : '不送出'}`, function() {
                let vm = mount()
                edit(vm)
                assert.deepEqual(inputs(vm), [], '編輯中')
                act(vm)
                assert.deepEqual(inputs(vm), sent ? SENT : [])
            })
        }

        it('R06 按下元件內不可聚焦處而失焦後, 下列各者送出: 按下元件外、焦點到元件外、視窗失焦', function() {
            let acts = [
                (vm) => press(vm, outside),
                (vm) => focus(vm, null, outside),
                () => win.fire('blur', { target: win }),
            ]
            for (let act of acts) {
                let vm = mount()
                edit(vm)
                press(vm, vm.$el, null)
                assert.deepEqual(inputs(vm), [])
                act(vm)
                assert.deepEqual(inputs(vm), SENT)
                vm.destroy()
            }
        })

        it('R06 按下元件內而放開後, 或焦點曾回到元件內(未收到放開), 其後之失焦視為離開', function() {
            for (let end of [
                (vm) => win.fire('mouseup', { target: vm.$el }),
                (vm) => focus(vm, null, vm.$refs.editor),
            ]) {
                let vm = mount()
                edit(vm)
                press(vm, vm.$el)
                end(vm)
                focus(vm, vm.$refs.editor, null)
                assert.deepEqual(inputs(vm), SENT)
                vm.destroy()
            }
        })

        it('R06 內容與 value 相同者不送出: 未編輯, 改後改回, 父層已更新為所送之值', function() {
            let vm = mount({ value: '<p>abc</p>' })
            press(vm, vm.$refs.editor, vm.$refs.editor)
            focus(vm, vm.$refs.editor, outside)
            assert.deepEqual(inputs(vm), [], '未編輯')
            edit(vm)
            vm.quill.edit('<p>abc</p>')
            focus(vm, vm.$refs.editor, outside)
            assert.deepEqual(inputs(vm), [], '改後改回')
            vm.onInput = (v) => vm.set({ value: v })
            edit(vm)
            focus(vm, vm.$refs.editor, outside)
            press(vm, vm.$refs.editor, vm.$refs.editor)
            focus(vm, vm.$refs.editor, outside)
            assert.deepEqual(inputs(vm), SENT, '父層已更新')
        })

        it('R06 父層不更新 value 者, 同一次離開只送一次; 回到元件內再離開, 或離開後內容又改變者, 另計', function() {
            let vm = mount()
            edit(vm)
            focus(vm, vm.$refs.editor, outside)
            press(vm, outside, outside)
            win.fire('blur', { target: win })
            assert.deepEqual(inputs(vm), SENT)
            focus(vm, outside, vm.$refs.editor)
            focus(vm, vm.$refs.editor, outside)
            assert.deepEqual(inputs(vm), [...SENT, ...SENT], '回到元件內再離開')
            vm.quill.edit('<p>new</p>')
            press(vm, outside)
            assert.deepEqual(inputs(vm), [...SENT, ...SENT, ['input', '<p>new</p>']], '離開後以 getEditor() 改變內容')
        })

        it('R08 送出延後至目前之更新之後: 失焦當下即被銷毀或移出頁面者不送出, 移回後可送出', function() {
            let vm = mount()
            edit(vm)
            doc.activeElement = null
            win.fire('focusout', { target: vm.$refs.editor, relatedTarget: null })
            assert.deepEqual(vm.emitted, [], '失焦當下未送出')
            vm.$el.isConnected = false
            assert.deepEqual(inputs(vm), [], '移出頁面')
            vm.$el.isConnected = true
            press(vm, outside)
            assert.deepEqual(inputs(vm), SENT, '移回後')

            vm = mount()
            edit(vm)
            win.fire('focusout', { target: vm.$refs.editor, relatedTarget: null })
            vm.destroy()
            assert.deepEqual(inputs(vm), [], '已銷毀')
        })

        it('R06 兩個實例: 一者送出時, 另一者之可否編輯、內容、焦點皆不受影響', function() {
            let a = mount()
            let b = mount({ value: '<p>b</p>', editable: false })
            edit(a)
            let calls = 0
            for (let vm of [a, b]) {
                vm.quill.enable = () => {
                    calls++
                }
            }
            press(a, b.$refs.editor, b.$refs.editor)
            assert.deepEqual(inputs(a), SENT)
            assert.deepEqual(inputs(b), [])
            assert.equal(calls, 0, '送出過程不切換任何實例之可否編輯')
            assert.equal(b.quill.selections.length, 0)
        })

    })


    describe('銷毀', function() {

        it('R08 解除全部監聽並釋放實例; 不送出編輯中之內容; 不影響其他實例', function() {
            let a = mount()
            let b = mount()
            let q = a.quill
            edit(a)
            a.destroy()
            assert.equal(a.getEditor(), null)
            assert.equal(q.count(), 0, 'Quill 實例上之監聽')
            assert.deepEqual([win.listeners.length, doc.listeners.length], [5, 1], '只留另一實例之監聽')
            press(b, outside, outside)
            assert.deepEqual(inputs(a), [])
            edit(b)
            focus(b, b.$refs.editor, outside)
            assert.deepEqual(inputs(b), SENT)
            b.destroy()
            assert.deepEqual([win.listeners.length, doc.listeners.length], [0, 0])
        })

        it('R08 只解除本元件於 Quill 實例之監聽, 使用端以 getEditor().on 登錄者保留', function() {
            let vm = mount()
            let q = vm.quill
            let n = 0
            q.on('text-change', () => {
                n++
            })
            vm.destroy()
            q.edit('<p>new</p>')
            assert.equal(n, 1)
            assert.equal(q.count(), 1)
        })

        it('R08 未掛載即銷毀, 或重複銷毀, 不拋錯且不影響其他實例', function() {
            let live = mount()
            makeVm(loaded, {}).destroy()
            let twice = mount()
            twice.destroy()
            twice.destroy()
            assert.deepEqual([win.listeners.length, doc.listeners.length], [5, 1])
            assert.equal(live.quill.count(), 1)
        })

        it('R08 銷毀後父層改變 value、editable 不拋錯', function() {
            let vm = mount()
            let q = vm.quill
            vm.destroy()
            vm.set({ value: 'new', editable: false })
            assert.equal(q.root.innerHTML, '<p>abc</p>')
            assert.equal(q.enabled, true)
        })

    })

})
