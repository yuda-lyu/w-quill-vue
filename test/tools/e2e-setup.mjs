import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import wpw from 'w-playwright'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'


//e2e-setup, 真瀏覽器(無頭)測試之編譯、啟動與開頁
//- 元件由現行 src/WQuillVue.vue 以 rollup 編譯至 test/_tmp/<代號>/, 不依賴 ./dist; 環境變數 E2E_SRC_DIR 可改指他版 src, 供確認測試於修正前會失敗
//- 頁面以 setContent 載入本機檔案, 不起伺服器故不占埠; 頁面之一切網路請求皆攔下並記錄, 測試不連網
//- w-playwright 與 vue(2.7) 列於本套件之 devDependencies, 只由本套件之 node_modules 解析


export let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')


//buildComponent, 編譯元件, 回傳 umd 檔之路徑; bundleQuill 為 true 者將 quill 一併編入(同使用端以打包器匯入), 否則取全域(同 toolg/gDistRollup.mjs 之設定)
async function buildComponent(fdTar, bundleQuill) {
    fs.mkdirSync(fdTar, { recursive: true })
    await rollupFiles({
        fns: 'WQuillVue.vue',
        fdSrc: path.resolve(process.env.E2E_SRC_DIR || path.join(root, 'src')),
        fdTar,
        nameDistType: 'kebabCase',
        globals: bundleQuill ? {} : { 'quill': 'quill' },
        external: bundleQuill ? [] : ['quill'],
        targets: 'new',
        bMinify: false,
        bSourcemap: false,
        bLog: false,
    })
    let fp = path.join(fdTar, 'w-quill-vue.umd.js')
    if (!fs.existsSync(fp)) {
        throw new Error('build failed, can not find w-quill-vue.umd.js')
    }
    return fp
}


/**
 * 建立 e2e 測試之執行環境
 *
 * @param {String} name 輸入代號字串，中介資料置於test/_tmp/<代號>/
 * @returns {Object} 回傳物件{timeout,setup,teardown,launch,open}，setup(kinds)編譯元件，teardown刪除中介資料，launch啟動瀏覽器，
 * open(opt)以新瀏覽器開啟宿主頁並掛載父層元件，回傳{page,errors,requests,close}；opt.template為父層模板，opt.host為於頁面內執行並回傳父層選項之函數，
 * opt.kind為'umd'(預設，quill取自全域)或'bundle'(quill編入元件)，opt.before為載入元件前於頁面內執行之函數，opt.browser給予時沿用該瀏覽器而只開新分頁
 */
export function createE2e(name) {
    let fd = path.join(root, 'test', '_tmp', name)
    let fpVue = createRequire(import.meta.url).resolve('vue/dist/vue.js')
    let fdQuill = path.join(root, 'node_modules', 'quill', 'dist')
    let fps = {}

    let launch = () => wpw.launchChromium({ headless: true })

    let setup = async (kinds = ['umd']) => {
        for (let kind of kinds) {
            fps[kind] = await buildComponent(path.join(fd, kind), kind === 'bundle')
        }
    }

    let teardown = () => {
        fs.rmSync(fd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
        try {
            fs.rmdirSync(path.dirname(fd))
        }
        catch (err) {} //尚有其他測試檔之中介資料時保留
    }

    let open = async ({ template, host, kind = 'umd', before = null, browser = null }) => {
        let own = browser ? null : await launch()
        try {
            return await openIn(browser || own, { template, host, kind, before, own })
        }
        catch (err) {
            if (own) {
                await own.close()
            }
            throw err
        }
    }

    let openIn = async (browser, { template, host, kind, before, own }) => {
        let page = await browser.newPage({ viewport: { width: 1000, height: 900 } })
        let errors = []
        let requests = []
        let close = () => (own ? own.close() : page.close())
        await page.route('**/*', (route) => {
            requests.push(route.request().url())
            return route.abort()
        })
        page.on('pageerror', (err) => {
            errors.push(`pageerror: ${err.message}`)
        })
        page.on('console', (m) => {
            if (m.type() === 'error' || m.type() === 'warning') {
                errors.push(`${m.type()}: ${m.text().split('\n')[0]}`)
            }
        })
        await page.setContent('<!doctype html><html><body style="margin:0"><div id="app"></div></body></html>')
        await page.addStyleTag({ path: path.join(fdQuill, 'quill.snow.css') })
        await page.addScriptTag({ path: fpVue })
        if (kind === 'umd') {
            await page.addScriptTag({ path: path.join(fdQuill, 'quill.js') })
        }
        if (before) {
            await page.evaluate(before)
        }
        await page.addScriptTag({ path: fps[kind] })
        await page.evaluate(([template, host]) => {
            let Vue = window.Vue
            Vue.config.productionTip = false
            Vue.config.devtools = false
            Vue.component('w-quill-vue', window['w-quill-vue'])
            let opt = (0, eval)(`(${host})`)() // eslint-disable-line no-eval
            window.vm = new Vue({ el: '#app', template, ...opt })
        }, [template, host.toString()])
        return { page, errors, requests, close }
    }

    return { timeout: wpw.LAUNCH_HOOK_TIMEOUT_MS, setup, teardown, launch, open }
}


//settle, 等候編輯器之非同步處理(quill 於 selectionchange 後 1ms 更新選取, 改版前之元件於失焦後 50ms 恢復編輯)全部結束, 供「其後不再有」之否定斷言
export async function settle(page) {
    await page.evaluate(() => new Promise((resolve) => setTimeout(() => requestAnimationFrame(() => resolve()), 120)))
}
