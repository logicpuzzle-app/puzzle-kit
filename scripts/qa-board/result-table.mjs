/** Local API QA report. Cells contain the return values from the tested build. */
export async function showTable(page, title, source, columns, rows) {
  await page.evaluate(({ title, source, columns, rows }) => {
    const main = document.createElement('main')
    main.style.cssText = 'width:88%;margin:44px auto;color:#142638;font:18px system-ui;'
    const put = (parent, tag, value) => {
      const el = document.createElement(tag)
      el.textContent = value
      parent.append(el)
      return el
    }
    put(main, 'h1', title).style.cssText = 'font-size:28px;margin:12px 0;'
    put(main, 'p', 'Puzzle Kit  /  API 検証用画面  /  ' + source).style.cssText = 'color:#495f70;font:16px monospace'
    const table = put(main, 'table', '')
    table.style.cssText = 'width:100%;border-collapse:collapse;margin-top:26px;'
    for (const [index, row] of [columns, ...rows].entries()) {
      const tr = put(table, 'tr', '')
      for (const value of row) {
        const cell = put(tr, index ? 'td' : 'th', String(value))
        cell.style.cssText = 'padding:15px;text-align:left;border-bottom:1px solid #bdcbd5;'
        if (!index) cell.style.background = '#edf3f7'
        if (typeof value === 'boolean') cell.style.cssText += 'font:600 20px monospace;color:#005a81;'
      }
    }
    document.body.replaceChildren(main)
  }, { title, source, columns, rows })
}
