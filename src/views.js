import { amountText, breakdown, cashFlow, categories, categoryOf, displayDate, displayMonth, money, monthName, pad, sum } from './ledger.js'

export const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
export const icon = (name, size = 20) => `<i data-lucide="${name.replace(/[A-Z]/g, (letter, index) => `${index ? '-' : ''}${letter.toLowerCase()}`)}" width="${size}" height="${size}" aria-hidden="true"></i>`
export const action = (text, operation, { symbol, style = 'secondary', attrs = '' } = {}) =>
  `<button type="button" class="button ${style}" data-action="${operation}" ${attrs}>${symbol ? icon(symbol, 17) : ''}${esc(text)}</button>`
const option = (value, text, current) => `<option value="${esc(value)}" ${current === value ? 'selected' : ''}>${esc(text)}</option>`
export const categoryOptions = (kind, current) => categories.filter((item) => !kind || item.kind === kind)
  .map(({ id, label }) => option(id, label, current)).join('')
const categoryIcon = (category) => `<span class="category-icon" style="--category:${category.color}">${icon(category.icon, 17)}</span>`
const empty = (text, name = 'Inbox') => `<div class="empty">${icon(name, 24)}<p>${esc(text)}</p></div>`

const nav = [
  ['overview', 'Overview', 'LayoutDashboard'], ['planner', 'Monthly plan', 'CalendarDays'],
  ['history', 'Transactions', 'List'],
]
const navButtons = (page) => nav.map(([id, label, symbol]) => `<button type="button" data-action="navigate" data-page="${id}" class="nav-item ${id === page ? 'active' : ''}" ${id === page ? 'aria-current="page"' : ''}>${icon(symbol, 19)}<span>${label}</span></button>`).join('')
const brand = () => `<div class="brand"><span class="brand-mark">${icon('Wallet', 22)}</span><span>TorJot</span></div>`

export function shell(state, content) {
  const heading = {
    overview: ['Overview', 'Track your income, spending, and cash flow in one place.'],
    planner: ['Monthly plan', 'Organize upcoming expenses and tick them off when paid.'],
    history: ['Transactions', 'Review your recorded income and expenses.'],
  }[state.page]
  return `<div class="shell">
    <aside class="sidebar" aria-label="Sidebar">
      ${brand()}
      <nav class="desktop-nav" aria-label="Main navigation">${navButtons(state.page)}</nav>
      <div class="sidebar-account"><span class="avatar">${state.demo ? 'D' : esc(state.email?.slice(0, 1).toUpperCase() || 'T')}</span><div><strong>${state.demo ? 'Sample workspace' : 'Personal ledger'}</strong><small>${state.demo ? 'Demo data' : esc(state.email)}</small></div>${state.demo ? '' : `<button class="icon-button" data-action="sign-out" aria-label="Sign out" title="Sign out">${icon('LogOut', 17)}</button>`}</div>
    </aside>
    <div class="main-area">
      <header class="mobile-header">${brand()}${state.demo ? '<span class="demo-label">Demo data</span>' : `<button class="icon-button" data-action="sign-out" aria-label="Sign out" title="Sign out">${icon('LogOut', 20)}</button>`}</header>
      <main class="workspace" id="workspace">
        <header class="page-heading"><div><h1 tabindex="-1">${heading[0]}</h1><p>${heading[1]}</p></div>
        ${state.page === 'planner' ? action('Add planned expense', 'new-plan', { symbol: 'Plus', style: 'primary' }) : action('Add transaction', 'new-transaction', { symbol: 'Plus', style: 'primary' })}</header>
        ${state.loadError ? `<div class="inline-alert" role="alert"><span>${esc(state.loadError)}</span>${action('Retry', 'reload')}</div>` : ''}
        ${content}
      </main>
      <nav class="mobile-nav" aria-label="Main navigation">${navButtons(state.page)}</nav>
    </div>
  </div>`
}

function picker(month, target, today, canAdvance = true) {
  return `<div class="month-picker" aria-label="${target === 'planMonth' ? 'Plan' : 'Report'} month">
    <button class="icon-button" data-action="shift-month" data-target="${target}" data-step="-1" aria-label="Previous month">${icon('ChevronLeft', 17)}</button>
    <label class="month-label">${icon('CalendarDays', 17)}<span>${displayMonth(month)}</span><input type="month" aria-label="Select month" data-control="${target}" value="${month}" ${canAdvance ? '' : `max="${today.slice(0, 7)}"`}></label>
    <button class="icon-button" data-action="shift-month" data-target="${target}" data-step="1" aria-label="Next month" ${canAdvance || month < today.slice(0, 7) ? '' : 'disabled'}>${icon('ChevronRight', 17)}</button>
  </div>`
}

function metric(label, amount, glyph, style, detail = '') {
  return `<article class="metric ${style}"><div class="metric-caption"><span class="metric-icon">${icon(glyph, 19)}</span><span>${label}</span></div><strong>${money(amount)}</strong><small>${detail}</small></article>`
}

function chartData(rows, state) {
  const year = state.month.slice(0, 4)
  if (state.chartMode === 'months') return Array.from({ length: 12 }, (_, index) => {
    const period = `${year}-${pad(index + 1)}`
    return { label: monthName(index + 1), ...cashFlow(rows.filter((row) => row.occurred_on.startsWith(period))) }
  })
  if (state.chartMode === 'years') {
    const current = Number(state.today.slice(0, 4))
    const first = rows.reduce((minimum, row) => Math.min(minimum, Number(row.occurred_on.slice(0, 4))), current)
    return Array.from({ length: current - first + 1 }, (_, index) => {
      const label = String(first + index)
      return { label, ...cashFlow(rows.filter((row) => row.occurred_on.startsWith(label))) }
    })
  }
  return Array.from({ length: 4 }, (_, index) => ({ label: ['1–7', '8–14', '15–21', '22–end'][index],
    ...cashFlow(rows.filter((row) => row.occurred_on.startsWith(state.month) && Math.min(3, Math.floor((Number(row.occurred_on.slice(8)) - 1) / 7)) === index)) }))
}

function flowChart(state) {
  const data = chartData(state.transactions, state)
  const peak = data.reduce((maximum, point) => Math.max(maximum, Number(point.income), Number(point.expense)), 0)
  const power = 10 ** Math.floor(Math.log10(Math.max(peak / 4, 100)))
  const step = [1, 2, 2.5, 5, 10].find((multiple) => multiple * power >= peak / 4) * power
  const shorthand = (value) => value >= 100000 ? `฿${(value / 100000).toLocaleString('en-GB', { maximumFractionDigits: 1 })}k` : `฿${value / 100}`
  const mode = state.chartMode
  const period = mode === 'years' ? 'All years' : mode === 'months' ? state.month.slice(0, 4) : displayMonth(state.month)
  return `<section class="panel chart-panel" aria-labelledby="flow-title">
    <div class="panel-heading"><div><h2 id="flow-title">Cash flow</h2><p>${period}</p></div><label class="compact-select"><span class="sr-only">Cash flow grouping</span><select data-control="chartMode">${option('weeks', 'By week', mode)}${option('months', 'By month', mode)}${option('years', 'By year', mode)}</select></label></div>
    <div class="legend"><span><i class="income-swatch"></i>Income</span><span><i class="expense-swatch"></i>Expenses</span></div>
    <div class="chart-scroll"><div class="chart ${data.length > 6 ? 'dense' : ''}" style="--groups:${data.length}" aria-hidden="true">
      <div class="axis">${[4, 3, 2, 1, 0].map((value) => `<span>${shorthand(value * step)}</span>`).join('')}</div>
      <div class="plot"><div class="grid-lines">${'<i></i>'.repeat(5)}</div>${data.map(({ label, income, expense }) => `<div class="bar-group"><div class="bars"><i style="--height:${Number(income) * 25 / step}%" title="${esc(label)} income ${money(income)}"></i><i style="--height:${Number(expense) * 25 / step}%" title="${esc(label)} expenses ${money(expense)}"></i></div><span>${esc(label)}</span></div>`).join('')}</div>
    </div></div>
    <details class="chart-values"><summary>View data table</summary><table><thead><tr><th scope="col">Period</th><th scope="col">Income</th><th scope="col">Expenses</th></tr></thead><tbody>${data.map(({ label, income, expense }) => `<tr><th scope="row">${esc(label)}</th><td>${money(income)}</td><td>${money(expense)}</td></tr>`).join('')}</tbody></table></details>
  </section>`
}

function categoryChart(rows, state) {
  const data = breakdown(rows, state.categoryKind)
  const total = data.reduce((value, item) => value + item.total, 0n)
  let previous = 0
  const stops = data.map(({ total: amount, color }) => {
    const start = previous
    previous += Number(amount) * 100 / Number(total)
    return `${color} ${start}% ${previous}%`
  })
  return `<section class="panel categories-panel" aria-labelledby="category-title"><div class="panel-heading"><div><h2 id="category-title">By category</h2><p>${state.period === 'year' ? state.month.slice(0, 4) : displayMonth(state.month)}</p></div><label class="compact-select"><span class="sr-only">Category transaction type</span><select data-control="categoryKind">${option('expense', 'Expenses', state.categoryKind)}${option('income', 'Income', state.categoryKind)}</select></label></div>
    ${data.length ? `<div class="donut" aria-hidden="true" style="--segments:${stops.length === 1 ? `${data[0].color} 0% 100%` : stops.join(',')}"><div><span>${state.categoryKind === 'expense' ? 'Total expenses' : 'Total income'}</span><strong>${money(total)}</strong></div></div><ul class="category-breakdown">${data.map(({ label, color, total: amount }) => `<li><i style="--category:${color}"></i><span>${esc(label)}</span><strong>${money(amount)}</strong></li>`).join('')}</ul>` : empty('No transactions for this period.', 'ChartPie')}
  </section>`
}

export function sortedTransactions(rows) {
  return [...rows].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id.localeCompare(a.id))
}

function transactionRows(rows, editable) {
  if (!rows.length) return empty('No transactions to show.', 'List')
  return `<div class="transactions"><div class="transaction-columns" aria-hidden="true"><span>Transaction</span><span>Date</span><span>Type</span><span>Amount</span>${editable ? '<span></span>' : ''}</div><ul class="transaction-list">${rows.map((row) => {
    const category = categoryOf(row.category_id)
    const name = row.note.split(/\r?\n/, 1)[0].trim() || category.label
    return `<li class="transaction-row ${editable ? 'editable' : ''}"><div class="transaction-name">${categoryIcon(category)}<div><strong>${esc(name)}</strong><span>${esc(category.label)}<span class="mobile-date"> · ${displayDate(row.occurred_on)}</span></span></div></div><time class="transaction-date" datetime="${row.occurred_on}">${displayDate(row.occurred_on)}</time><span class="transaction-type ${row.kind}">${row.kind === 'income' ? 'Income' : 'Expense'}</span><strong class="transaction-amount ${row.kind}">${row.kind === 'income' ? '+' : '−'}${money(row.amount_minor)}</strong>${editable ? `<button type="button" class="icon-button row-edit" data-action="edit-transaction" data-id="${row.id}" aria-label="Edit ${esc(name)}">${icon('Pencil', 16)}</button>` : ''}</li>`
  }).join('')}</ul></div>`
}

export function overview(state) {
  const key = state.period === 'year' ? state.month.slice(0, 4) : state.month
  const rows = sortedTransactions(state.transactions.filter((row) => row.occurred_on.startsWith(key)))
  const totals = cashFlow(rows)
  return `<div class="period-tools">${picker(state.month, 'month', state.today, false)}<label class="compact-select"><span class="sr-only">Summary period</span><select data-control="period">${option('month', 'Monthly summary', state.period)}${option('year', 'Yearly summary', state.period)}</select></label></div>
    <section class="metrics" aria-label="Period totals">
      ${metric('Net cash flow', totals.net, 'Wallet', 'net', 'Income minus expenses')}
      ${metric('Total income', totals.income, 'ArrowDownLeft', 'incoming', `${rows.filter((row) => row.kind === 'income').length} income entries`)}
      ${metric('Total expenses', totals.expense, 'ArrowUpRight', 'outgoing', `${rows.filter((row) => row.kind === 'expense').length} expense entries`)}
    </section><div class="analytics">${flowChart(state)}${categoryChart(rows, state)}</div>
    <section class="panel recent"><div class="panel-heading"><div><h2>Recent transactions</h2></div>${action('View all', 'navigate', { attrs: 'data-page="history"', style: 'quiet' })}</div>${transactionRows(rows.slice(0, 5), false)}</section>`
}

export function filteredTransactions(state) {
  const { from, to, kind, category } = state.filters
  return sortedTransactions(state.transactions.filter((row) => (!from || row.occurred_on >= from) && (!to || row.occurred_on <= to)
    && (!kind || row.kind === kind) && (!category || row.category_id === category)))
}

export function history(state) {
  const rows = filteredTransactions(state)
  return `<section class="panel history-panel"><div class="panel-heading"><div><h2>Transaction history</h2><p>${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}</p></div>${action('Export CSV', 'export-menu', { symbol: 'Download' })}</div>
    <div class="filters"><label>From<input type="date" data-filter="from" value="${esc(state.filters.from)}"></label><label>To<input type="date" data-filter="to" value="${esc(state.filters.to)}" min="${esc(state.filters.from)}"></label>
    <label>Type<select data-filter="kind">${option('', 'All types', state.filters.kind)}${option('expense', 'Expenses', state.filters.kind)}${option('income', 'Income', state.filters.kind)}</select></label>
    <label>Category<select data-filter="category">${option('', 'All categories', state.filters.category)}${categoryOptions(state.filters.kind, state.filters.category)}</select></label>
    ${action('Clear filters', 'clear-filters', { style: 'quiet' })}</div>${transactionRows(rows, true)}</section>`
}

export const paidMap = (state) => new Map(state.transactions.filter((row) => row.planned_expense_id).map((row) => [row.planned_expense_id, row]))
export const orderedCards = (state, category) => state.planned.filter((card) => card.category_id === category && card.plan_month === `${state.planMonth}-01`)
  .sort((a, b) => Number(a.position) - Number(b.position) || a.id.localeCompare(b.id))

function planCard(card, paid, pendingDate) {
  const mark = `<label class="paid-check" title="${paid ? 'Paid' : 'Mark as paid'}"><input type="checkbox" data-control="pay" data-id="${card.id}" aria-label="Mark ${esc(card.title)} as paid" ${paid ? 'checked disabled' : ''}><span aria-hidden="true">${icon('Check', 14)}</span></label>`
  const date = paid ? `Paid ${displayDate(paid.occurred_on)}` : pendingDate ? `Payment ${displayDate(pendingDate)}` : card.expected_on ? `Expected ${displayDate(card.expected_on)}` : 'No expected date'
  return `<li class="plan-card ${paid ? 'paid-card' : ''}" data-card="${card.id}" ${paid ? '' : `data-before="${card.id}"`}>
    ${mark}<div class="planned-name"><strong>${esc(card.title)}</strong><small>${date}</small></div><strong class="plan-amount">${money(card.amount_minor)}</strong>
    ${paid ? `<button class="icon-button" type="button" data-action="edit-transaction" data-id="${paid.id}" aria-label="View recorded payment">${icon('Pencil', 16)}</button>` :
    `<div class="card-actions"><button class="icon-button" type="button" data-action="card-menu" data-id="${card.id}" aria-label="Options for ${esc(card.title)}">${icon('Ellipsis', 18)}</button><span class="drag-handle" data-drag="${card.id}" aria-hidden="true">${icon('GripVertical', 19)}</span></div>`}
  </li>`
}

export function planner(state) {
  const paid = paidMap(state)
  const cards = state.planned.filter((card) => card.plan_month === `${state.planMonth}-01`)
  const paidCount = cards.filter((card) => paid.has(card.id)).length
  return `<div class="period-tools">${picker(state.planMonth, 'planMonth', state.today)}</div>
    <section class="metrics planner-metrics" aria-label="Monthly plan totals">${metric('Total planned', sum(cards), 'CalendarDays', 'net', `${cards.length} ${cards.length === 1 ? 'expense' : 'expenses'} planned`)}${metric('Remaining estimate', sum(cards.filter((card) => !paid.has(card.id))), 'Wallet', 'outgoing', `${cards.length - paidCount} pending`)}${metric('Paid card estimates', sum(cards.filter((card) => paid.has(card.id))), 'CircleCheck', 'incoming', `${paidCount} marked as paid`)}</section>
    <div class="folder-grid">${categories.filter((category) => category.kind === 'expense').map((category) => {
      const folder = orderedCards(state, category.id)
      const ordered = [...folder.filter((card) => !paid.has(card.id)), ...folder.filter((card) => paid.has(card.id))]
      const collapsed = state.closedFolders.has(category.id)
      return `<section class="folder panel" data-folder="${category.id}"><div class="folder-heading"><button type="button" class="folder-toggle" data-action="toggle-folder" data-id="${category.id}" aria-expanded="${!collapsed}" aria-controls="folder-${category.id}">${categoryIcon(category)}<span><strong>${esc(category.label)}</strong><small>${money(sum(folder))} planned</small></span>${icon(collapsed ? 'ChevronDown' : 'ChevronUp', 16)}</button><button type="button" class="icon-button" data-action="new-plan" data-id="${category.id}" aria-label="Add planned expense to ${esc(category.label)}">${icon('Plus', 19)}</button></div>
      <div id="folder-${category.id}" ${collapsed ? 'hidden' : ''}><ul class="plan-list">${ordered.map((card) => planCard(card, paid.get(card.id), state.paymentDates.get(card.id))).join('')}</ul>${ordered.length ? '' : '<p class="folder-empty">Drop an expense here or add a card.</p>'}</div></section>`
    }).join('')}</div>`
}

export function authScreen(mode, message = '') {
  const headings = { configuration: 'Connect Supabase', signin: 'Sign in', reset: 'Reset your password', invite: 'Accept your invitation', recovery: 'Choose a new password', password: 'Set your password', loading: 'Loading TorJot…' }
  return `<main class="auth-page">${brand()}<section class="auth-card panel"><h1>${headings[mode]}</h1>${mode === 'signin' ? '<p>Sign in with your invited email address.</p>' : ''}
    ${message ? `<p class="auth-message" role="status">${esc(message)}</p>` : ''}
    ${mode === 'configuration' ? '<p>Set the Supabase project URL and publishable key in the build environment, then rebuild the app.</p>' : ''}
    ${mode === 'invite' || mode === 'recovery' ? action(mode === 'invite' ? 'Accept invitation' : 'Continue to password reset', 'verify-link', { style: 'primary' }) : ''}
    ${['signin', 'reset', 'password'].includes(mode) ? `<form data-form="auth" class="form-stack">
    ${mode !== 'password' ? '<label>Email<input type="email" name="email" autocomplete="username" required></label>' : ''}
    ${mode !== 'reset' ? `<label>${mode === 'password' ? 'New password' : 'Password'}<input type="password" name="password" autocomplete="${mode === 'password' ? 'new-password' : 'current-password'}" ${mode === 'password' ? 'minlength="12"' : ''} required></label>` : ''}
    <p class="form-error" role="alert" hidden></p><button class="button primary" type="submit">${mode === 'reset' ? 'Send reset link' : mode === 'password' ? 'Save password' : 'Sign in'}</button></form>` : ''}
    ${mode === 'signin' ? action('Forgot password?', 'auth-reset', { style: 'quiet' }) : mode === 'reset' ? action('Back to sign in', 'auth-signin', { style: 'quiet' }) : ''}</section></main>`
}

export function editor(type, row, state, category) {
  const plan = type === 'plan'
  const kind = plan ? 'expense' : row?.kind ?? 'expense'
  const id = row?.id ?? crypto.randomUUID()
  const categoryId = row?.category_id ?? category ?? ''
  return `<form data-form="${type}" data-id="${id}" data-editing="${Boolean(row)}" class="form-stack">
    ${plan ? `<label>Title<input name="title" maxlength="100" value="${esc(row?.title)}" placeholder="Electricity" required></label>` : `<label>Type<select name="kind" data-control="editor-kind">${option('expense', 'Expense', kind)}${option('income', 'Income', kind)}</select></label>`}
    <label>${plan ? 'Estimated amount (THB)' : 'Amount (THB)'}<input name="amount" inputmode="decimal" value="${row ? amountText(row.amount_minor, false) : ''}" placeholder="0.00" required></label>
    <label>Category<select name="category" required>${option('', 'Select a category', categoryId)}${categoryOptions(kind, categoryId)}</select></label>
    <label>Note <span class="optional">optional</span><textarea name="note" maxlength="${plan ? 1000 : 1101}" rows="3">${esc(row?.note)}</textarea></label>
    <label>${plan ? 'Expected date <span class="optional">optional</span>' : 'Transaction date'}<input name="date" type="date" value="${esc(plan ? row?.expected_on : row?.occurred_on ?? state.today)}" ${plan ? `min="${state.planMonth}-01" max="${state.monthEnd}"` : `required max="${state.today}"`}></label>
    <p class="form-error" role="alert" hidden></p><div class="dialog-actions">${row ? action('Delete', 'confirm-delete', { style: 'danger', attrs: `data-id="${id}" data-table="${plan ? 'planned_expenses' : 'transactions'}"` }) : ''}<button class="button primary" type="submit">${row ? 'Save changes' : plan ? 'Add expense card' : 'Save transaction'}</button></div></form>`
}
