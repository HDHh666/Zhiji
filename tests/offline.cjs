const { chromium } = require('playwright-core')
const { pathToFileURL } = require('url')
const { resolve } = require('path')
const assert = require('node:assert/strict')
const fs = require('fs')
const url = pathToFileURL(resolve(process.argv[2] || 'output/枝记.html')).href
;(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER || 'chrome', headless: true })
  try {
    for (const w of [1360, 375, 320, 812]) {
      const ctx = await b.newContext({
        viewport: { width: w, height: 860 },
        hasTouch: w <= 412,
        offline: true,
        acceptDownloads: true,
      })
      const p = await ctx.newPage()
      p.setDefaultTimeout(6000)
      const errors = []
      p.on('pageerror', (e) => {
        console.log('exception', e.message)
        errors.push(e.message)
      })
      const $ = (s) => p.locator(s).first()
      const click = async (s) => $(s).click()
      const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
      const text = async (s) => $(s).innerText()
      const shot = async (n) => {
        await p.waitForTimeout(150)
        const overflow = await p.evaluate(() => [
          document.documentElement.scrollWidth,
          window.innerWidth,
          [
            ...document.querySelectorAll(
              'button,.card,.ef-root,.rv-page,.skill-node,.garden,.intro,.side,.start-card,.dialog[open],.dialog[open] form,.entry',
            ),
          ]
            .filter((el) => el.scrollWidth > el.clientWidth + 3)
            .map((el) => el.className),
        ])
        assert.equal(overflow[0], overflow[1])
        assert.deepEqual(overflow[2], [])
        fs.mkdirSync('tmp', { recursive: true })
        await p.screenshot({ path: 'tmp/' + n + w + '.png', fullPage: true })
      }
      await p.goto(url)
      await $('.intro').waitFor()
      await shot('welcome')
      await btn('体验示例')
      await shot('example')
      await btn('今天')
      await shot('daily')
      await btn('回顾')
      await shot('review')
      await btn('退出示例')
      await p.locator('.intro input').nth(0).fill('摄影、写作')
      await p.locator('.intro input').nth(1).fill('Python、视频剪辑')
      await p.locator('.intro input').nth(2).fill('这个月剪一支短片')
      await btn('生成技能树')
      await $('.tree-layout').waitFor()
      await click('button[aria-label^="视频剪辑，"]')
      await btn('记录这项技能')
      await $('.ef-body').fill('学会在时间线上剪掉废镜头')
      await $('input[name=minutes]').fill('25')
      await btn('更多')
      await $('input[name=next]').fill('为素材加入一首钢琴曲')
      await click('.ef-related button')
      await shot('log')
      await btn('保存记录')
      await $('dialog').waitFor({ state: 'detached' })
      assert.match(await text('.metrics'), /25/)
      await p.reload()
      await $('.entry').waitFor()
      assert.match(await text('.entry'), /废镜头/)
      await btn('技能树')
      assert.match(await text('.side'), /学习中/)
      await btn('标为能独立做')
      await btn('设为代表作')
      await $('.gold').waitFor()
      await btn('删除记录')
      await btn('撤销')
      await $('.gold').waitFor()
      await btn('单独练这个')
      await $('.dialog input').fill('素材粗剪')
      await click('.dialog .btn.solid')
      await $('dialog').waitFor({ state: 'detached' })
      assert.match(await text('.side'), /素材粗剪/)
      await btn('撤销')
      await btn('回顾')
      assert.match(await text('.rv-total'), /25/)
      await btn('数据与备份')
      const [download] = await Promise.all([p.waitForEvent('download'), btn('导出 JSON 备份')])
      const bak = await download.path()
      const meta = JSON.parse(fs.readFileSync(bak, 'utf8'))
      assert.equal(meta.data.entries.length, 1)
      assert.equal(meta.data.skills.length, 4)
      await $('input[type=file]').setInputFiles({
        name: 'bad.json',
        mimeType: 'application/json',
        buffer: Buffer.from('abc'),
      })
      await $('.dialog .error').waitFor()
      await btn('关闭')
      await btn('今天')
      await $('.ef-body').fill('未完成的新记录')
      await btn('技能树')
      await btn('今天')
      assert.equal(await $('.ef-body').inputValue(), '未完成的新记录')
      await btn('删除记录')
      await $('.log-list').waitFor({ state: 'detached' })
      await btn('数据与备份')
      await $('input[type=file]').setInputFiles(bak)
      await btn('备份并替换')
      await $('dialog').waitFor({ state: 'detached' })
      await p.reload()
      await $('.entry').waitFor()
      assert.match(await text('.entry'), /废镜头/)
      await btn('数据与备份')
      await btn('恢复到上次导入前')
      await btn('备份并替换')
      await $('dialog').waitFor({ state: 'detached' })
      await btn('今天')
      assert.equal(await p.locator('.entry').count(), 0)
      assert.deepEqual(errors, [])
      console.log('PASS', w)
      await ctx.close()
    }
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
