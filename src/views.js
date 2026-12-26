import { amountInputLimit, amountText, breakdown, cashFlow, categoryOf, displayDate, displayMonth, displayWeekday, localDate, money, monthEnd, monthName, pad, sum } from './ledger.js'

export const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
export const icon = (name, size = 20) => `<i data-lucide="${name.replace(/[A-Z]/g, (letter, index) => `${index ? '-' : ''}${letter.toLowerCase()}`)}" width="${size}" height="${size}" aria-hidden="true"></i>`
export const action = (text, operation, { symbol, style = 'secondary', attrs = '' } = {}) =>
  `<button type="button" class="button ${style}" data-action="${operation}" ${attrs}>${symbol ? icon(symbol, 17) : ''}${esc(text)}</button>`
export function choices(label, name, options, current, { attribute = '', compact = false, required = false } = {}) {
  return `<fieldset class="choices ${compact ? 'choices-compact' : ''}">
    <legend class="${compact ? 'sr-only' : ''}">${esc(label)}</legend>
    <div class="choice-list">${options.map(([value, text, category]) => `<label class="choice">
      <input type="radio" name="${name}" value="${esc(value)}" ${attribute} ${current === value ? 'checked' : ''} ${required ? 'required' : ''}>
      <span>${category ? `<i style="--category:${category.color}" aria-hidden="true"></i>` : ''}${esc(text)}</span>
    </label>`).join('')}</div>
    ${options.length ? '' : '<p class="choice-empty">No categories available. Add one in Categories.</p>'}
  </fieldset>`
}
export function categoryOptions(available, kind = '', exclude = '') {
  const entries = available.filter((item) => item.id !== exclude && (!kind || item.kind === kind))
  const counts = new Map()
  for (const item of entries) {
    const name = item.label.toLowerCase()
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return entries.map((item) => {
    const type = item.kind === 'income' ? 'Income' : 'Expense'
    const label = counts.get(item.label.toLowerCase()) > 1 ? `${item.label} · ${type}` : item.label
    return [item.id, label, item]
  })
}
const periods = (label, name, values, current) => choices(label, name, values, current, { attribute: `data-control="${name}"`, compact: true })
export const typeChoices = [['expense', 'Expense'], ['income', 'Income']]
const categoryIcon = (category) => `<span class="category-icon" style="--category:${category.color}">${icon(category.icon, 17)}</span>`
const empty = (text, name = 'Inbox') => `<div class="empty">${icon(name, 24)}<p>${esc(text)}</p></div>`

const nav = [
  ['overview', 'Overview', 'LayoutDashboard'], ['planner', 'Monthly plan', 'CalendarDays'],
  ['history', 'Transactions', 'List'], ['categories', 'Categories', 'Tags'],
]
const navButtons = (page) => nav.map(([id, label, symbol]) => `<button type="button" data-action="navigate" data-page="${id}" class="nav-item ${id === page ? 'active' : ''}" ${id === page ? 'aria-current="page"' : ''}>${icon(symbol, 19)}<span>${label}</span></button>`).join('')
const brand = () => `<div class="brand"><span class="brand-mark">${icon('Wallet', 22)}</span><span>TorJot</span></div>`

export function shell(state, content) {
  const heading = {
    overview: ['Overview', 'Track your income, spending, and cash flow in one place.'],
    planner: ['Monthly plan', 'Organize upcoming expenses and tick them off when paid.'],
    history: ['Transactions', 'Review your recorded income and expenses.'],
    categories: ['Categories', 'Manage the categories used in your ledger and monthly plan.'],
  }[state.page]
  const canAddTransaction = state.page === 'overview' || state.page === 'history'
  return `<div class="shell">
    <aside class="sidebar" aria-label="Sidebar">
      ${brand()}
      <nav class="desktop-nav" aria-label="Main navigation">${navButtons(state.page)}</nav>
      <div class="sidebar-account"><span class="avatar">${state.demo ? 'D' : esc(state.email?.slice(0, 1).toUpperCase() || 'T')}</span><div><strong>${state.demo ? 'Sample workspace' : 'Personal ledger'}</strong><small>${state.demo ? 'Demo data' : esc(state.email)}</small></div>${state.demo ? '' : `<button class="icon-button" data-action="sign-out" aria-label="Sign out" title="Sign out">${icon('LogOut', 17)}</button>`}</div>
    </aside>
    <div class="main-area">
      <header class="mobile-header">${brand()}${state.demo ? '<span class="demo-label">Demo data</span>' : `<button class="icon-button" data-action="sign-out" aria-label="Sign out" title="Sign out">${icon('LogOut', 20)}</button>`}</header>
      <main class="workspace${canAddTransaction ? ' with-add-transaction' : ''}" id="workspace">
        <header class="page-heading"><div><h1 tabindex="-1">${heading[0]}</h1><p>${heading[1]}</p></div>
        ${state.page === 'planner' ? action('Add planned expense', 'new-plan', { symbol: 'Plus', style: 'primary' })
          : state.page === 'categories' ? action('Add category', 'new-category', { symbol: 'Plus', style: 'primary' }) : ''}</header>
        ${canAddTransaction ? action('Add transaction', 'new-transaction', { symbol: 'Plus', style: 'primary add-transaction' }) : ''}
        ${state.loadError ? `<div class="inline-alert" role="alert"><span>${esc(state.loadError)}</span>${action('Retry', 'reload')}</div>` : ''}
        ${content}
      </main>
      <nav class="mobile-nav" aria-label="Main navigation">${navButtons(state.page)}</nav>
    </div>
  </div>`
}

function picker(month, target, today, canAdvance = true) {
  const label = { planMonth: 'Plan month', month: 'Report month', historyMonth: 'Transaction month' }[target]
  return `<div class="month-picker" role="group" aria-label="${label}">
    <button class="icon-button" data-action="shift-month" data-target="${target}" data-step="-1" aria-label="Previous month">${icon('ChevronLeft', 17)}</button>
    <label class="month-label">${icon('CalendarDays', 17)}<span>${displayMonth(month)}</span><input type="month" aria-label="Select month" data-control="${target}" value="${month}" ${canAdvance ? '' : `max="${today.slice(0, 7)}"`}></label>
    <button class="icon-button" data-action="shift-month" data-target="${target}" data-step="1" aria-label="Next month" ${canAdvance || month < today.slice(0, 7) ? '' : 'disabled'}>${icon('ChevronRight', 17)}</button>
  </div>`
}

function metric(label, amount, glyph, style, detail = '', breakdown = []) {
  return `<article class="metric ${style}">
    <div class="metric-caption"><span class="metric-icon">${icon(glyph, 19)}</span><span>${label}</span></div>
    <strong>${money(amount)}</strong>${detail ? `<small>${detail}</small>` : ''}
    ${breakdown.length ? `<dl class="metric-breakdown">${breakdown.map(([caption, value]) => `<div><dt>${caption}</dt><dd>${money(value)}</dd></div>`).join('')}</dl>` : ''}
  </article>`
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
    <div class="panel-heading chart-heading"><div><h2 id="flow-title">Cash flow</h2><p>${period}</p></div>${periods('Cash flow grouping', 'chartMode', [['weeks', 'Week'], ['months', 'Month'], ['years', 'Year']], mode)}</div>
    <div class="legend"><span><i class="income-swatch"></i>Income</span><span><i class="expense-swatch"></i>Expenses</span></div>
    <div class="chart-scroll"><div class="chart ${data.length > 6 ? 'dense' : ''}" style="--groups:${data.length}" aria-hidden="true">
      <div class="axis">${[4, 3, 2, 1, 0].map((value) => `<span>${shorthand(value * step)}</span>`).join('')}</div>
      <div class="plot"><div class="grid-lines">${'<i></i>'.repeat(5)}</div>${data.map(({ label, income, expense }) => `<div class="bar-group"><div class="bars"><i style="--height:${Number(income) * 25 / step}%" title="${esc(label)} income ${money(income)}"></i><i style="--height:${Number(expense) * 25 / step}%" title="${esc(label)} expenses ${money(expense)}"></i></div><span>${esc(label)}</span></div>`).join('')}</div>
    </div></div>
    <details class="chart-values"><summary>View data table</summary><table><thead><tr><th scope="col">Period</th><th scope="col">Income</th><th scope="col">Expenses</th></tr></thead><tbody>${data.map(({ label, income, expense }) => `<tr><th scope="row">${esc(label)}</th><td>${money(income)}</td><td>${money(expense)}</td></tr>`).join('')}</tbody></table></details>
  </section>`
}

function categoryChart(rows, state) {
  const data = breakdown(rows, state.categoryKind, state.categories)
  const total = data.reduce((value, item) => value + item.total, 0n)
  let previous = 0
  const stops = data.map(({ total: amount, color }) => {
    const start = previous
    previous += Number(amount) * 100 / Number(total)
    return `${color} ${start}% ${previous}%`
  })
  return `<section class="panel categories-panel" aria-labelledby="category-title"><div class="panel-heading chart-heading"><div><h2 id="category-title">By category</h2><p>${state.period === 'year' ? state.month.slice(0, 4) : displayMonth(state.month)}</p></div>${periods('Category transaction type', 'categoryKind', [['expense', 'Expenses'], ['income', 'Income']], state.categoryKind)}</div>
    ${data.length ? `<div class="donut" aria-hidden="true" style="--segments:${stops.length === 1 ? `${data[0].color} 0% 100%` : stops.join(',')}"><div><span>${state.categoryKind === 'expense' ? 'Total expenses' : 'Total income'}</span><strong>${money(total)}</strong></div></div><ul class="category-breakdown">${data.map(({ label, color, total: amount }) => `<li><i style="--category:${color}"></i><span>${esc(label)}</span><strong>${money(amount)}</strong></li>`).join('')}</ul>` : empty('No transactions for this period.', 'ChartPie')}
  </section>`
}

export function sortedTransactions(rows) {
  return [...rows].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id.localeCompare(a.id))
}

function transactionRows(rows, available, grouped = false) {
  if (!rows.length) return empty('No transactions to show.', 'List')
  return `<ul class="transaction-list">${rows.map((row) => {
    const category = categoryOf(row.category_id, available) ?? { label: 'Category unavailable', icon: 'Tags', color: '#77839e' }
    const name = row.note.split(/\r?\n/, 1)[0].trim() || category.label
    const date = displayDate(row.occurred_on)
    return `<li class="transaction-row ${grouped ? 'editable' : ''}"><div class="transaction-name">${categoryIcon(category)}<div><strong>${esc(name)}</strong><span>${esc(category.label)}${grouped ? '' : `<span class="mobile-date"> · ${date}</span>`}</span></div></div>
      ${grouped ? '' : `<time class="transaction-date" datetime="${row.occurred_on}">${date}</time>`}<span class="transaction-type ${row.kind}">${row.kind === 'income' ? 'Income' : 'Expense'}</span><strong class="transaction-amount ${row.kind}">${row.kind === 'income' ? '+' : '−'}${money(row.amount_minor)}</strong>${grouped ? `<button type="button" class="icon-button row-edit" data-action="edit-transaction" data-id="${row.id}" aria-label="Edit ${esc(name)}">${icon('Pencil', 16)}</button>` : ''}</li>`
  }).join('')}</ul>`
}

export function overview(state) {
  const key = state.period === 'year' ? state.month.slice(0, 4) : state.month
  const rows = sortedTransactions(state.transactions.filter((row) => row.occurred_on.startsWith(key)))
  return `<div class="period-tools">${picker(state.month, 'month', state.today, false)}${periods('Summary period', 'period', [['month', 'Monthly'], ['year', 'Yearly']], state.period)}</div>
    ${cashFlowMetrics(rows, pendingPlanTotal(state, key), 'Period totals')}<div class="analytics">${flowChart(state)}${categoryChart(rows, state)}</div>
    <section class="panel recent"><div class="panel-heading"><div><h2>Recent transactions</h2></div>${action('View all', 'navigate', { attrs: 'data-page="history"', style: 'quiet' })}</div><div class="transactions">${transactionRows(rows.slice(0, 5), state.categories)}</div></section>`
}

function cashFlowMetrics(rows, pendingTotal, label, { totalPlanned } = {}) {
  const totals = cashFlow(rows)
  const projectedExpenses = totals.expense + pendingTotal
  const expenseBreakdown = [['Projected expenses', projectedExpenses]]
  if (totalPlanned !== undefined) expenseBreakdown.push(['All planned expenses', totalPlanned])
  return `<section class="metrics" aria-label="${label}">
      ${metric('Net cash flow', totals.net, 'Wallet', 'net', 'Income minus expenses', [['Projected net cash flow', totals.income - projectedExpenses]])}
      ${metric('Total income', totals.income, 'ArrowDownLeft', 'incoming', `${rows.filter((row) => row.kind === 'income').length} income entries`, [['Projected income', totals.income]])}
      ${metric('Total expenses', totals.expense, 'ArrowUpRight', 'outgoing', `${rows.filter((row) => row.kind === 'expense').length} expense entries`, expenseBreakdown)}
    </section>`
}

export function filterTransactions(rows, { from, to, kind, category }) {
  return sortedTransactions(rows.filter((row) => (!from || row.occurred_on >= from) && (!to || row.occurred_on <= to)
    && (!kind || row.kind === kind) && (!category || row.category_id === category)))
}

export function transactionExportForm(state) {
  const hasFilters = state.filters.kind || state.filters.category
  return `<form class="form-stack" data-form="export-transactions">
    <p>Leave both dates blank to export all dates.</p>
    <div class="date-filters"><label>From<input type="date" name="from"></label><label>To<input type="date" name="to"></label></div>
    <div>${action('Use selected month', 'export-use-month', { symbol: 'CalendarDays', style: 'quiet' })}</div>
    ${hasFilters ? '<label class="export-option"><input type="checkbox" name="applyFilters"> Apply current type and category filters</label>' : ''}
    <p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions"><button class="button primary" type="submit">${icon('Download', 17)}Download CSV</button></div>
  </form>`
}

export function history(state) {
  const rows = filterTransactions(state.transactions, {
    ...state.filters, from: `${state.historyMonth}-01`, to: monthEnd(state.historyMonth),
  })
  const categoryFilters = [['', 'All categories'], ...categoryOptions(state.categories, state.filters.kind)]
  const days = new Map()
  for (const row of rows) {
    if (!days.has(row.occurred_on)) days.set(row.occurred_on, [])
    days.get(row.occurred_on).push(row)
  }
  return `<div class="period-tools">${picker(state.historyMonth, 'historyMonth', state.today, false)}</div>
    ${cashFlowMetrics(rows, pendingPlanTotal(state, state.historyMonth, state.filters), 'Monthly transaction totals')}
    <section class="panel history-panel"><div class="panel-heading"><div><h2>Transaction history</h2><p>${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}</p></div>${action('Export CSV', 'export-menu', { symbol: 'Download' })}</div>
    <div class="filters">
    ${choices('Type', 'filter-kind', [['', 'All types'], ...typeChoices], state.filters.kind, { attribute: 'data-filter="kind"' })}
    <label class="category-filter">Category<span class="category-filter-control">
      <select data-filter="category">${categoryFilters.map(([id, label]) => `<option value="${esc(id)}" ${id === state.filters.category ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>
      ${icon('ChevronDown', 16)}
    </span></label>
    ${action('Clear filters', 'clear-filters', { style: 'quiet' })}</div>
    <div class="daily-history">${[...days].map(([date, entries]) => {
      const totals = cashFlow(entries)
      const weekday = displayWeekday(date)
      return `<section class="transaction-day" aria-labelledby="day-${date}">
        <header class="day-heading" data-weekday="${weekday.toLowerCase()}"><h3 id="day-${date}"><time datetime="${date}">${weekday}, ${displayDate(date)}</time></h3>
          <dl class="day-totals"><div><dt>Income</dt><dd>${money(totals.income)}</dd></div><div><dt>Expenses</dt><dd>${money(totals.expense)}</dd></div><div><dt>Net</dt><dd>${money(totals.net)}</dd></div></dl>
        </header>${transactionRows(entries, state.categories, true)}</section>`
    }).join('') || empty('No transactions to show.', 'List')}</div></section>`
}

export function manageCategories(state) {
  const usage = new Map()
  for (const row of [...state.transactions, ...state.planned]) usage.set(row.category_id, (usage.get(row.category_id) ?? 0) + 1)
  return `<div class="category-grid">${typeChoices.map(([kind, label]) => {
    const entries = state.categories.filter((category) => category.kind === kind)
    return `<section class="panel category-manager" aria-labelledby="category-kind-${kind}"><h2 id="category-kind-${kind}">${label} categories</h2>
      ${entries.length ? `<ul class="category-list">${entries.map((category) => {
        const count = usage.get(category.id) ?? 0
        return `<li>${categoryIcon(category)}<div><strong>${esc(category.label)}</strong><small>${count ? `${count} ${count === 1 ? 'entry' : 'entries'}` : 'Unused'}</small></div>
          <button type="button" class="icon-button" data-action="edit-category" data-id="${category.id}" aria-label="Edit ${esc(category.label)}">${icon('Pencil', 17)}</button></li>`
      }).join('')}</ul>` : empty('No categories of this type yet.', 'Tags')}</section>`
  }).join('')}</div>`
}

export function categoryEditor(category) {
  const id = category?.id ?? crypto.randomUUID()
  return `<form data-form="category" data-id="${id}" data-editing="${Boolean(category)}" class="form-stack">
    ${category ? `<p>${category.kind === 'expense' ? 'Expense' : 'Income'} category</p>` : choices('Type', 'kind', typeChoices, 'expense')}
    <label>Name<input name="label" maxlength="48" value="${esc(category?.label)}" placeholder="e.g. Pet care" required></label>
    <p class="form-error" role="alert" hidden></p><div class="dialog-actions">
      ${category ? action('Delete category', 'delete-category', { style: 'danger', attrs: `data-id="${id}"` }) : ''}
      <button class="button primary" type="submit">${category ? 'Save changes' : 'Add category'}</button>
    </div></form>`
}

export const paidMap = (state) => new Map(state.transactions.filter((row) => row.planned_expense_id).map((row) => [row.planned_expense_id, row]))
const pendingPlanCards = (cards, paid) => cards.filter((card) => !paid.has(card.id))

function pendingPlanTotal(state, period, { kind, category } = {}) {
  if (kind === 'income') return 0n
  const cards = state.planned.filter((card) => card.plan_month.startsWith(`${period}-`) && (!category || card.category_id === category))
  return sum(pendingPlanCards(cards, paidMap(state)))
}

export const orderedCards = (state, category) => state.planned.filter((card) => card.category_id === category && card.plan_month === `${state.planMonth}-01`)
  .sort((a, b) => Number(a.position) - Number(b.position) || a.id.localeCompare(b.id))

function planCard(card, paid, pendingDate) {
  const status = paid ? 'unpaid' : 'paid'
  const mark = `<label class="paid-check" title="Mark as ${status}"><input type="checkbox" data-control="pay" data-id="${card.id}" aria-label="Mark ${esc(card.title)} as ${status}" ${paid ? 'checked' : ''}><span aria-hidden="true">${icon('Check', 14)}</span></label>`
  const date = paid ? `Paid ${displayDate(paid.occurred_on)}` : pendingDate ? `Payment ${displayDate(pendingDate)}` : card.expected_on ? `Expected ${displayDate(card.expected_on)}` : 'No expected date'
  return `<li class="plan-card ${paid ? 'paid-card' : ''}" data-card="${card.id}" data-before="${card.id}" data-paid="${Boolean(paid)}">
    ${mark}<div class="planned-name"><strong>${esc(card.title)}</strong><small>${date}</small></div><strong class="plan-amount">${money(card.amount_minor)}</strong>
    <div class="card-actions">
      <button class="icon-button" type="button" data-action="card-menu" data-id="${card.id}" aria-label="Options for ${esc(card.title)}">${icon('Ellipsis', 18)}</button>
      <button class="icon-button card-delete" type="button" data-action="confirm-delete" data-table="planned_expenses" data-id="${card.id}" aria-label="Delete ${esc(card.title)} card" title="Delete card">${icon('Trash2', 17)}</button>
      <span class="drag-handle" data-drag="${card.id}" aria-hidden="true">${icon('GripVertical', 19)}</span>
    </div>
  </li>`
}

export function planner(state) {
  const paid = paidMap(state)
  const cards = state.planned.filter((card) => card.plan_month === `${state.planMonth}-01`)
  const expenseCategories = state.categories.filter((category) => category.kind === 'expense')
  const pending = pendingPlanCards(cards, paid)
  const totalPlanned = sum(cards)
  const remaining = sum(pending)
  const rows = state.transactions.filter((row) => row.occurred_on.startsWith(`${state.planMonth}-`))
  return `<div class="period-tools">${picker(state.planMonth, 'planMonth', state.today)}</div>
    ${cashFlowMetrics(rows, remaining, 'Monthly plan totals', { totalPlanned })}
    <dl class="panel plan-status">
      <div><dt>Remaining estimate</dt><dd>${money(remaining)}</dd><small>${pending.length} pending</small></div>
      <div><dt>Paid card estimates</dt><dd>${money(totalPlanned - remaining)}</dd></div>
    </dl>
    <div class="folder-grid">${expenseCategories.map((category) => {
      const folder = orderedCards(state, category.id)
      const ordered = [...folder.filter((card) => !paid.has(card.id)), ...folder.filter((card) => paid.has(card.id))]
      const collapsed = state.closedFolders.has(category.id)
      return `<section class="folder panel" data-folder="${category.id}"><div class="folder-heading"><button type="button" class="folder-toggle" data-action="toggle-folder" data-id="${category.id}" aria-expanded="${!collapsed}" aria-controls="folder-${category.id}">${categoryIcon(category)}<span><strong>${esc(category.label)}</strong><small>${money(sum(folder))} planned</small></span>${icon(collapsed ? 'ChevronDown' : 'ChevronUp', 16)}</button><button type="button" class="icon-button" data-action="new-plan" data-id="${category.id}" aria-label="Add planned expense to ${esc(category.label)}">${icon('Plus', 19)}</button></div>
      <div id="folder-${category.id}" ${collapsed ? 'hidden' : ''}>
        ${ordered.length ? `<ul class="plan-list">${ordered.map((card) => planCard(card, paid.get(card.id), state.paymentDates.get(card.id))).join('')}</ul>`
          : `<button type="button" class="folder-empty" data-action="new-plan" data-id="${category.id}">Drop an expense here or add a card<span class="sr-only"> to ${esc(category.label)}</span></button>`}
      </div></section>`
    }).join('')}</div>${expenseCategories.length ? '' : `<section class="panel">${empty('Add an expense category to start planning.', 'Tags')}${action('Open Categories', 'navigate', { attrs: 'data-page="categories"' })}</section>`}`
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

export function transactionDateLabel(date, today) {
  return `${date === today ? 'Today · ' : ''}${displayDate(date)}`
}

export function transactionCalendar(month, selected, today, focused) {
  const days = Number(monthEnd(month).slice(-2))
  const offset = new Date(`${month}-01T12:00:00`).getDay()
  const currentMonth = today.slice(0, 7)
  return `<div class="calendar-heading">
    <button type="button" class="icon-button" data-action="calendar-month" data-step="-1" aria-label="Previous month" ${month === '0001-01' ? 'disabled' : ''}>${icon('ChevronLeft', 18)}</button>
    <strong aria-live="polite">${displayMonth(month)}</strong>
    <button type="button" class="icon-button" data-action="calendar-month" data-step="1" aria-label="Next month" ${month >= currentMonth ? 'disabled' : ''}>${icon('ChevronRight', 18)}</button>
  </div><div class="calendar-grid">
    ${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => `<span aria-hidden="true">${day}</span>`).join('')}
    ${'<span aria-hidden="true"></span>'.repeat(offset)}
    ${Array.from({ length: days }, (_, index) => {
      const day = index + 1
      const date = `${month}-${pad(day)}`
      return `<button type="button" class="calendar-day" data-action="choose-transaction-date" data-date="${date}"
        aria-label="${displayDate(date)}" aria-pressed="${date === selected}" tabindex="${date === focused ? 0 : -1}"
        ${date === today ? 'aria-current="date"' : ''} ${date > today ? 'disabled' : ''}>${day}</button>`
    }).join('')}
  </div>`
}

export function editorCategories(available, kind, selected, transaction = false) {
  return choices('Category', 'category', categoryOptions(available, kind), selected, {
    attribute: transaction ? 'data-transaction-category' : '', required: true,
  })
}

function transactionDateField(date, today) {
  return `<div class="entry-field" data-transaction-date>
    <span id="transaction-date-label">Transaction date</span>
    <button type="button" class="entry-choice" data-action="toggle-transaction-calendar" aria-expanded="false" aria-controls="transaction-calendar" aria-labelledby="transaction-date-label transaction-date-value">
      ${icon('CalendarDays', 18)}<strong id="transaction-date-value">${transactionDateLabel(date, today)}</strong>${icon('ChevronDown', 16)}
    </button>
    <input type="hidden" name="date" value="${date}">
    <div id="transaction-calendar" class="transaction-calendar" data-transaction-calendar role="group" aria-label="Calendar" hidden></div>
  </div>`
}

const amountKeys = [
  ['C', 'Clear amount', 'wide utility'], ['⌫', 'Backspace', 'utility'], ['÷', 'Divide', 'operator'],
  ['7'], ['8'], ['9'], ['×', 'Multiply', 'operator'],
  ['4'], ['5'], ['6'], ['−', 'Subtract', 'operator'],
  ['1'], ['2'], ['3'], ['+', 'Add', 'operator'],
  ['0'], ['.', 'Decimal point'], ['=', 'Calculate', 'operator'], ['Enter', 'Enter and move to Note', 'enter'],
]

function amountField(label, row) {
  return `<div class="entry-field" data-amount-field>
    <label for="entry-amount">${label} (THB)</label>
    <div class="amount-controls">
      <input id="entry-amount" name="amount" inputmode="none" maxlength="${amountInputLimit}" value="${row ? amountText(row.amount_minor, false) : ''}" placeholder="0.00" autocomplete="off" required>
      <button type="button" class="icon-button" data-action="toggle-amount-keypad" aria-label="Amount calculator" aria-expanded="false" aria-controls="amount-keypad">${icon('Calculator', 19)}</button>
    </div>
    <p id="amount-error" class="form-error" role="alert" hidden></p>
    <div id="amount-keypad" class="amount-keypad" role="group" aria-label="Amount calculator keypad" hidden>
      ${amountKeys.map(([key, label, style = '']) => `<button type="button" class="${style}" data-action="amount-key" data-key="${key}" ${label ? `aria-label="${label}"` : ''}>${key}</button>`).join('')}
    </div>
    <span class="sr-only" role="status" data-amount-result></span>
  </div>`
}

export function editor(type, row, state, category) {
  const plan = type === 'plan'
  const kind = plan ? 'expense' : row?.kind ?? 'expense'
  const id = row?.id ?? crypto.randomUUID()
  const categoryId = row?.category_id ?? category ?? ''
  const today = localDate()
  const amount = amountField(plan ? 'Estimated amount' : 'Amount', row)
  const categories = editorCategories(state.categories, kind, categoryId, !plan)
  const note = `<label>Note <span class="optional">optional</span><textarea name="note" maxlength="${plan ? 1000 : 1101}" rows="3">${esc(row?.note)}</textarea></label>`
  return `<form data-form="${type}" data-id="${id}" data-editing="${Boolean(row)}" class="form-stack">
    ${plan ? `<label>Title<input name="title" maxlength="100" value="${esc(row?.title)}" placeholder="Electricity" required></label>
      ${amount}${categories}${note}
      <label>Expected date <span class="optional">optional</span><input name="date" type="date" value="${esc(row?.expected_on)}" min="${state.planMonth}-01" max="${state.monthEnd}"></label>`
    : `${transactionDateField(row?.occurred_on ?? today, today)}
      ${choices('Type', 'kind', typeChoices, kind, { attribute: 'data-control="editor-kind"' })}
      <div class="entry-field">
        <button type="button" class="entry-choice" data-action="open-transaction-categories" aria-expanded="false" aria-controls="transaction-categories" hidden>
          ${icon('Tags', 18)}<span class="entry-summary"><small>Category</small><strong data-selected-category></strong></span>${icon('ChevronDown', 16)}
        </button>
        <div id="transaction-categories" data-editor-categories>${categories}</div>
      </div>
      ${amount}${note}`}
    <p class="form-error" role="alert" hidden></p><div class="dialog-actions">${row ? action('Delete', 'confirm-delete', { style: 'danger', attrs: `data-id="${id}" data-table="${plan ? 'planned_expenses' : 'transactions'}"` }) : ''}<button class="button primary" type="submit">${row ? 'Save changes' : plan ? 'Add expense card' : 'Save transaction'}</button></div></form>`
}
