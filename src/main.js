import { createIcons, ArrowDownLeft, ArrowUpRight, BriefcaseBusiness, BusFront, Calculator, CalendarDays, ChartPie, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleCheck, Download, Ellipsis, GripVertical, HeartPulse, House, Inbox, Laptop, LayoutDashboard, List, LogOut, Pencil, Plus, ShoppingBag, Tags, Ticket, Trash2, TrendingUp, Utensils, Wallet, X, Zap } from 'lucide'
import { checked, cloudLedger, demoMode, supabase } from './backend.js'
import { amountOperator, amountText, categoryOf, csvFor, dayShift, demoLedger, displayDate, localDate, monthEnd, monthShift, parseAmount, presentCategories } from './ledger.js'
import { action, authScreen, categoryEditor, categoryOptions, choices, editor, editorCategories, esc, filterTransactions, history, icon, manageCategories, orderedCards, overview, paidMap, planner, shell, transactionCalendar, transactionDateLabel, transactionExportForm } from './views.js'
import './style.css'

const icons = { ArrowDownLeft, ArrowUpRight, BriefcaseBusiness, BusFront, Calculator, CalendarDays, ChartPie, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleCheck, Download, Ellipsis, GripVertical, HeartPulse, House, Inbox, Laptop, LayoutDashboard, List, LogOut, Pencil, Plus, ShoppingBag, Tags, Ticket, Trash2, TrendingUp, Utensils, Wallet, X, Zap }
const app = document.querySelector('#app')
const today = localDate()
const defaultMonth = demoMode ? monthShift(today.slice(0, 7), -1) : today.slice(0, 7)
const ledger = demoMode ? demoLedger(defaultMonth) : cloudLedger
const emptyFilters = () => ({ kind: '', category: '' })
const state = {
  page: 'overview', today, month: defaultMonth, planMonth: defaultMonth, historyMonth: defaultMonth, period: 'month', chartMode: 'weeks', categoryKind: 'expense',
  filters: emptyFilters(), transactions: [], planned: [], categories: [], closedFolders: new Set(), paymentDates: new Map(), demo: demoMode,
  email: '', loadError: '', auth: 'loading', authMessage: '', ready: false,
}
const status = document.createElement('div')
status.className = 'toast'
status.setAttribute('role', 'status')
status.hidden = true
document.body.append(status)

const route = new URL(location.href)
const authParams = new URLSearchParams(route.hash.slice(1))
const authType = authParams.get('type')
let authToken = route.pathname === '/auth/confirm' && ['invite', 'recovery'].includes(authType) ? authParams.get('token_hash') : null
if (route.pathname === '/auth/confirm') window.history.replaceState(null, '', '/')
let toastTimer
let busy = false
let accountId = null
let refreshSequence = 0
let openDialog
let previousFocus

const drawIcons = () => createIcons({ icons })
function notify(message, error = false) {
  clearTimeout(toastTimer)
  status.textContent = message
  status.classList.toggle('error-toast', error)
  status.hidden = false
  toastTimer = setTimeout(() => { status.hidden = true }, 4800)
}

function render() {
  const pages = { overview, history, planner, categories: manageCategories }
  app.innerHTML = state.ready ? shell(state, pages[state.page](state)) : authScreen(state.auth, state.authMessage)
  drawIcons()
}

async function refresh() {
  const owner = accountId
  const sequence = ++refreshSequence
  try {
    const data = await ledger.load()
    if (owner === accountId && sequence === refreshSequence) {
      Object.assign(state, data, { categories: presentCategories(data.categories), loadError: '' })
      if (state.filters.category && !categoryOf(state.filters.category, state.categories)) state.filters.category = ''
    }
  } catch {
    if (owner === accountId && sequence === refreshSequence) state.loadError = 'Couldn’t load the ledger. Check your connection and try again.'
  }
}

async function enter(session) {
  accountId = session?.user.id ?? 'demo'
  state.email = session?.user.email ?? ''
  const owner = accountId
  await refresh()
  if (owner !== accountId) return
  state.ready = true
  render()
}

function leave() {
  accountId = null
  closeModal()
  Object.assign(state, { ready: false, auth: 'signin', authMessage: '', email: '', transactions: [], planned: [], categories: [], loadError: '',
    page: 'overview', historyMonth: localDate().slice(0, 7), filters: emptyFilters(), paymentDates: new Map(), closedFolders: new Set() })
  render()
}

function showModal(title, content) {
  if (!openDialog) previousFocus = document.activeElement
  if (!openDialog) {
    openDialog = document.createElement('dialog')
    openDialog.className = 'dialog'
    openDialog.setAttribute('aria-labelledby', 'dialog-title')
    openDialog.addEventListener('cancel', (event) => { event.preventDefault(); closeModal() })
    document.body.append(openDialog)
  }
  openDialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="icon-button" data-action="close-modal" aria-label="Close">${icon('X', 20)}</button></div><div class="dialog-body">${content}</div>`
  if (!openDialog.open) openDialog.showModal()
  drawIcons()
  const firstControl = openDialog.querySelector('input:not([type="radio"],[type="hidden"]), input[type="radio"]:checked, textarea, .dialog-body button:not([hidden])')
  firstControl?.focus()
}

function closeModal() {
  if (!openDialog) return
  openDialog.close()
  openDialog.remove()
  openDialog = null
  previousFocus?.focus()
  previousFocus = null
}

function fieldError(form, message, field) {
  const notice = form.querySelector(field?.name === 'amount' ? '#amount-error' : '.form-error:not(#amount-error)')
  for (const error of form.querySelectorAll('.form-error')) {
    error.hidden = error !== notice || !message
    error.textContent = error === notice ? message : ''
  }
  for (const control of form.querySelectorAll('[aria-invalid]')) {
    control.removeAttribute('aria-invalid')
    control.removeAttribute('aria-describedby')
  }
  if (message && field) {
    notice.id ||= 'form-error'
    field.setAttribute('aria-invalid', 'true')
    field.setAttribute('aria-describedby', notice.id)
    if (field.name === 'amount') {
      const amountField = field.closest('[data-amount-field]')
      if (amountField.contains(document.activeElement)) showAmountKeypad(amountField, true)
      else focusAmount(field)
    } else {
      field.focus()
    }
  }
}

async function mutate(operation, message, { form, close = false, checkbox } = {}) {
  if (busy) return
  busy = true
  const owner = accountId
  const submit = form?.querySelector('button[type="submit"]')
  const focusCard = form?.dataset.returnCard || (checkbox && document.activeElement === checkbox ? checkbox.dataset.id : '')
  if (submit) submit.disabled = true
  if (checkbox) checkbox.disabled = true
  try {
    await operation()
    if (owner !== accountId) return
    if (close) closeModal()
    await refresh()
    if (owner !== accountId) return
    render()
    if (focusCard && state.page === 'planner') app.querySelector(`[data-card="${focusCard}"] [data-control="pay"]`)?.focus({ preventScroll: true })
    notify(state.loadError ? `${message} Refresh the ledger to see the change.` : message)
  } catch (error) {
    if (owner !== accountId) return
    const duplicate = form?.dataset.form === 'category' && error.code === '23505'
    const changedCategory = form?.dataset.form === 'delete-category' && (error.code === '23503' || error.code === 'P0001')
    const message = duplicate ? 'A category with this name already exists for this type.'
      : changedCategory ? 'The category or its usage has changed. Close this dialog, refresh the page, and try again.'
        : 'Couldn’t save the change. Check your connection and try again.'
    if (form) fieldError(form, message, duplicate ? form.elements.label : undefined)
    else notify(message, true)
  } finally {
    busy = false
    if (submit) submit.disabled = false
    if (checkbox?.isConnected) checkbox.disabled = false
  }
}

const findCard = (id) => state.planned.find((card) => card.id === id)
const findTransaction = (id) => state.transactions.find((row) => row.id === id)
const findCategory = (id) => categoryOf(id, state.categories)

function showTransactionCalendar(field, month, focusDate, monthStep) {
  const today = localDate()
  const selected = field.querySelector('[name="date"]').value
  const calendar = field.querySelector('[data-transaction-calendar]')
  const firstDay = month === selected.slice(0, 7) ? selected : `${month}-01`
  const focused = focusDate ?? (firstDay <= today ? firstDay : today)
  calendar.innerHTML = transactionCalendar(month, selected, today, focused)
  calendar.dataset.month = month
  calendar.hidden = false
  field.querySelector('[data-action="toggle-transaction-calendar"]').setAttribute('aria-expanded', 'true')
  drawIcons()
  const navigation = monthStep && calendar.querySelector(`[data-step="${monthStep}"]:not(:disabled)`)
  const focusTarget = navigation || calendar.querySelector('.calendar-day[tabindex="0"]')
  focusTarget?.focus()
}

function closeTransactionCalendar(field) {
  field.querySelector('[data-transaction-calendar]').hidden = true
  const trigger = field.querySelector('[data-action="toggle-transaction-calendar"]')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.focus()
}

function collapseTransactionCategories(radio, touch) {
  const category = findCategory(radio.value)
  if (!category || !radio.checked) return
  const form = radio.form
  const summary = form.querySelector('[data-action="open-transaction-categories"]')
  summary.querySelector('[data-selected-category]').textContent = category.label
  radio.closest('[data-editor-categories]').hidden = true
  summary.hidden = false
  focusAmount(form.elements.amount, { touch, select: true })
}

const coarsePointer = matchMedia('(pointer: coarse)')
const touchPointer = (event) => event.pointerType === 'touch' || coarsePointer.matches

function focusAmount(input, { touch = coarsePointer.matches, select = false } = {}) {
  const field = input.closest('[data-amount-field]')
  const target = touch ? field.querySelector('[data-action="toggle-amount-keypad"]') : input
  target.focus({ preventScroll: true })
  if (select) input.setSelectionRange(0, input.value.length)
  showAmountKeypad(field, true)
}

function showAmountKeypad(field, show) {
  const keypad = field.querySelector('.amount-keypad')
  const opening = show && keypad.hidden
  keypad.hidden = !show
  field.querySelector('[data-action="toggle-amount-keypad"]').setAttribute('aria-expanded', String(show))
  if (opening) field.scrollIntoView({ block: 'nearest' })
}

function clearAmountFeedback(input) {
  if (input.getAttribute('aria-describedby') === 'amount-error') fieldError(input.form, '')
  input.form.querySelector('[data-amount-result]').textContent = ''
}

function readAmount(form, applyResult = false) {
  const input = form.elements.amount
  try {
    const amount = parseAmount(input.value)
    if (applyResult) {
      input.value = amountText(amount, false)
      input.setSelectionRange(input.value.length, input.value.length)
      clearAmountFeedback(input)
      form.querySelector('[data-amount-result]').textContent = `${input.value} THB`
    }
    return amount
  } catch (error) {
    clearAmountFeedback(input)
    fieldError(form, error.message, input)
    return null
  }
}

function enterAmountKey(input, key) {
  let { selectionStart: start, selectionEnd: end, value } = input
  if (key === 'C') {
    input.value = ''
  } else if (key === '⌫') {
    input.setRangeText('', start === end ? Math.max(0, start - 1) : start, end, 'end')
  } else {
    if (amountOperator.test(key)) {
      if (start === 0 && end === value.length) start = end
      if (start === 0) return
      if (amountOperator.test(value[start - 1])) start -= 1
    } else if (key === '.' && (start === 0 || amountOperator.test(value[start - 1]))) {
      key = '0.'
    }
    if (value.length - (end - start) + key.length > input.maxLength) return
    input.setRangeText(key, start, end, 'end')
  }
  clearAmountFeedback(input)
}

function togglePayment(checkbox) {
  const id = checkbox.dataset.id
  const card = findCard(id)
  const payment = paidMap(state).get(id)
  checkbox.checked = Boolean(payment)
  if (!card || busy) return
  if (payment) {
    confirmDelete(payment.id, 'transactions', {
      title: 'Mark as unpaid?',
      description: `This removes the recorded expense for ${card.title} from your transaction history and returns the card to Pending.`,
      submitLabel: 'Mark as unpaid',
      returnCard: id,
    })
    return
  }
  if (!card.expected_on) {
    showPaymentDate(card, true)
    return
  }
  void mutate(() => ledger.pay(card, state.paymentDates.get(id) ?? localDate()), 'Expense recorded.', { checkbox })
}

function showPaymentDate(card, record = false) {
  const today = localDate()
  const date = state.paymentDates.get(card.id) ?? today
  showModal('Payment date', `<form data-form="${record ? 'record-payment' : 'payment-date'}" data-id="${card.id}" data-return-card="${record ? card.id : ''}" class="form-stack">
    ${record ? `<p>Choose the payment date for ${esc(card.title)}.</p>` : ''}
    <label>Payment date<input name="date" type="date" value="${date}" max="${today}" required></label>
    ${record ? '' : '<p>Tick the card when you’re ready to record this payment.</p>'}
    <p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions">${action('Cancel', 'close-modal')}<button type="submit" class="button primary">${record ? 'Record payment' : 'Use this date'}</button></div>
  </form>`)
}

function confirmDelete(id, table, {
  title = table === 'transactions' ? 'Delete transaction?' : 'Delete planned expense?',
  description = table === 'transactions' && findTransaction(id)?.planned_expense_id
    ? 'Deleting this expense will also return its card to Pending.' : 'This entry will be removed from your ledger.',
  submitLabel = 'Delete',
  returnCard = '',
} = {}) {
  showModal(title, `<form data-form="delete" data-id="${id}" data-table="${table}" data-return-card="${returnCard}" class="form-stack">
    <p>${esc(description)}</p><p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions">${action('Cancel', 'close-modal')}<button type="submit" class="button danger">${esc(submitLabel)}</button></div>
  </form>`)
}

const formOptions = (category, cardId) => {
  const paid = paidMap(state)
  const isPaid = paid.has(cardId)
  const items = orderedCards(state, category).filter((item) => item.id !== cardId && paid.has(item.id) === isPaid)
  return [['', isPaid ? 'End of paid cards' : 'End of pending cards'], ...items.map((item) => [item.id, `Before ${item.title}`])]
}

function saveCsv(rows, filtered) {
  const url = URL.createObjectURL(new Blob([csvFor(rows, state.categories)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `torjot-${filtered ? 'filtered-' : ''}${localDate()}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  closeModal()
  notify('CSV export downloaded.')
}

const handlers = {
  navigate({ page }) {
    state.page = page
    render()
    window.scrollTo(0, 0)
    app.querySelector('h1')?.focus({ preventScroll: true })
  },
  'shift-month'({ target, step }) {
    const shifted = monthShift(state[target], Number(step))
    if (/^[1-9]\d{3}-\d{2}$/.test(shifted)) state[target] = shifted
    render()
    app.querySelector(`[data-target="${target}"][data-step="${step}"]:not(:disabled)`)?.focus()
  },
  'toggle-folder'({ id }) {
    if (!state.closedFolders.delete(id)) state.closedFolders.add(id)
    render()
    app.querySelector(`[data-action="toggle-folder"][data-id="${id}"]`)?.focus()
  },
  'new-transaction'() { showModal('Add transaction', editor('transaction', null, state)) },
  'edit-transaction'({ id }) {
    const row = findTransaction(id)
    if (row) showModal('Edit transaction', editor('transaction', row, state))
  },
  'toggle-transaction-calendar'(_, button) {
    const field = button.closest('[data-transaction-date]')
    if (button.getAttribute('aria-expanded') === 'true') { closeTransactionCalendar(field); return }
    const today = localDate()
    const date = field.querySelector('[name="date"]').value
    showTransactionCalendar(field, (date > today ? today : date).slice(0, 7))
  },
  'calendar-month'({ step }, button) {
    const calendar = button.closest('[data-transaction-calendar]')
    const month = monthShift(calendar.dataset.month, Number(step))
    showTransactionCalendar(button.closest('[data-transaction-date]'), month, undefined, step)
  },
  'choose-transaction-date'({ date }, button) {
    const field = button.closest('[data-transaction-date]')
    field.querySelector('[name="date"]').value = date
    field.querySelector('#transaction-date-value').textContent = transactionDateLabel(date, localDate())
    closeTransactionCalendar(field)
  },
  'open-transaction-categories'(_, button) {
    const options = button.form.querySelector('[data-editor-categories]')
    button.hidden = true
    options.hidden = false
    options.querySelector(':checked')?.focus()
  },
  'toggle-amount-keypad'(_, button) {
    button.focus({ preventScroll: true })
    showAmountKeypad(button.closest('[data-amount-field]'), button.getAttribute('aria-expanded') === 'false')
  },
  'amount-key'({ key }, button) {
    if (key === 'Enter') button.form.elements.note.focus()
    else if (key === '=') readAmount(button.form, true)
    else enterAmountKey(button.form.elements.amount, key)
  },
  'new-category'() { showModal('Add category', categoryEditor()) },
  'edit-category'({ id }) {
    const category = findCategory(id)
    if (category) showModal('Edit category', categoryEditor(category))
  },
  'delete-category'({ id }) {
    const category = findCategory(id)
    if (!category) return
    const inUse = state.transactions.some((row) => row.category_id === id) || state.planned.some((row) => row.category_id === id)
    const replacements = categoryOptions(state.categories, category.kind, id)
    showModal('Delete category?', `<form data-form="delete-category" data-id="${id}" class="form-stack">
      <p>${inUse ? `Choose a replacement for transactions and planned expenses using ${esc(category.label)}.` : `Remove ${esc(category.label)} from your categories?`}</p>
      ${inUse && replacements.length ? choices('Replacement category', 'replacement', replacements, '', { required: true }) : ''}
      ${inUse && !replacements.length ? '<p>Add another category of the same type first.</p>' : ''}
      <p class="form-error" role="alert" hidden></p><div class="dialog-actions">${action('Cancel', 'close-modal')}
        <button class="button danger" type="submit" ${inUse && !replacements.length ? 'disabled' : ''}>${inUse ? 'Replace and delete' : 'Delete category'}</button>
      </div></form>`)
  },
  'new-plan'({ id }) {
    showModal('Add planned expense', editor('plan', null, { ...state, monthEnd: monthEnd(state.planMonth) }, id))
  },
  'edit-plan'({ id }) {
    const card = findCard(id)
    if (card) showModal('Edit planned expense', editor('plan', card, { ...state, monthEnd: monthEnd(state.planMonth) }))
  },
  'card-menu'({ id }) {
    const card = findCard(id)
    if (!card) return
    const attrs = `data-id="${id}"`
    const payment = paidMap(state).get(id)
    showModal(card.title, `<div class="menu-stack">
      ${action('Move card', 'move-card', { symbol: 'GripVertical', attrs })}
      ${payment ? action('View recorded payment', 'edit-transaction', { symbol: 'Pencil', attrs: `data-id="${payment.id}"` })
        : `${action('Change payment date', 'payment-date', { symbol: 'CalendarDays', attrs })}${action('Edit planned expense', 'edit-plan', { symbol: 'Pencil', attrs })}`}
    </div>`)
  },
  'payment-date'({ id }) {
    const card = findCard(id)
    if (card) showPaymentDate(card)
  },
  'move-card'({ id }) {
    const card = findCard(id)
    if (!card) return
    showModal('Move planned expense', `<form data-form="move" data-id="${id}" class="form-stack">
      ${paidMap(state).has(id) ? '<p>Moving a paid card to another category also updates the category of its recorded expense.</p>' : ''}
      ${choices('Category', 'category', categoryOptions(state.categories, 'expense'), card.category_id, { attribute: 'data-control="move-category"' })}
      <div data-move-positions>${choices('Position', 'before', formOptions(card.category_id, id), '')}</div>
      <p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button type="submit" class="button primary">Move card</button></div></form>`)
  },
  'confirm-delete'({ id, table }) {
    const paidCard = table === 'planned_expenses' && paidMap(state).has(id)
    const options = paidCard ? { description: 'This removes the planned card. Its recorded expense will stay in Transactions.' } : undefined
    confirmDelete(id, table, options)
  },
  'close-modal': closeModal,
  'clear-filters'() { state.filters = emptyFilters(); render() },
  'export-menu'() {
    showModal('Export CSV', transactionExportForm(state))
  },
  'export-use-month'(_, button) {
    const form = button.form
    form.elements.from.value = `${state.historyMonth}-01`
    form.elements.to.value = monthEnd(state.historyMonth)
    fieldError(form, '')
  },
  async reload() { await refresh(); render() },
  'auth-reset'() { state.auth = 'reset'; state.authMessage = ''; render() },
  'auth-signin'() { state.auth = 'signin'; state.authMessage = ''; render() },
  async 'verify-link'(_, button) {
    if (!authToken || button.disabled) return
    button.disabled = true
    try {
      await checked(supabase.auth.verifyOtp({ token_hash: authToken, type: authType }))
      authToken = null
      Object.assign(state, { auth: 'password', authMessage: '' })
    } catch {
      state.authMessage = 'Couldn’t verify this link. Try again or request a new email.'
    }
    render()
  },
  async 'sign-out'() {
    try { await checked(supabase.auth.signOut({ scope: 'local' })); leave() }
    catch { notify('Couldn’t sign out. Please try again.', true) }
  },
}

document.addEventListener('pointerdown', (event) => {
  if (event.target.closest('.amount-keypad button') || (event.target.matches('#entry-amount') && touchPointer(event))) {
    // Keep button taps from moving focus or opening the phone keyboard before the click.
    event.preventDefault()
  }
})

document.addEventListener('click', (event) => {
  if (event.target.matches('[data-transaction-category]')) {
    collapseTransactionCategories(event.target, touchPointer(event))
    return
  }
  if (event.target.matches('#entry-amount')) {
    focusAmount(event.target, { touch: touchPointer(event) })
    return
  }
  const button = event.target.closest('[data-action]')
  if (button) handlers[button.dataset.action]?.(button.dataset, button)
})

document.addEventListener('focusin', (event) => {
  const field = event.target.closest('[data-amount-field]')
  const keypad = openDialog?.querySelector('.amount-keypad:not([hidden])')
  if (keypad && !field && event.target.matches('input, select, textarea') && event.target.form === keypad.closest('form')) {
    showAmountKeypad(keypad.closest('[data-amount-field]'), false)
  }
  if (event.target.matches('#entry-amount')) showAmountKeypad(field, true)
})

document.addEventListener('input', (event) => {
  if (event.target.matches('#entry-amount')) clearAmountFeedback(event.target)
})

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    const calendar = openDialog?.querySelector('[data-transaction-calendar]:not([hidden])')
    if (calendar) {
      event.preventDefault()
      closeTransactionCalendar(calendar.closest('[data-transaction-date]'))
    } else {
      const keypad = openDialog?.querySelector('.amount-keypad:not([hidden])')
      if (keypad) {
        event.preventDefault()
        const field = keypad.closest('[data-amount-field]')
        showAmountKeypad(field, false)
        field.querySelector('[data-action="toggle-amount-keypad"]').focus()
      }
    }
    return
  }
  if (event.key === '=' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing && event.target.matches('#entry-amount')) {
    event.preventDefault()
    readAmount(event.target.form, true)
    return
  }
  if (event.target.matches('[data-transaction-category]')) {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.target.checked = true
      collapseTransactionCategories(event.target, false)
    }
    const move = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (move) {
      event.preventDefault()
      const radios = [...event.target.closest('fieldset').querySelectorAll('[data-transaction-category]')]
      const next = radios[(radios.indexOf(event.target) + move + radios.length) % radios.length]
      next.checked = true
      next.focus()
    }
    return
  }
  if (!event.target.matches('.calendar-day')) return
  const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
  if (!direction) return
  event.preventDefault()
  const date = dayShift(event.target.dataset.date, direction)
  if (date < '0001-01-01' || date > localDate()) return
  showTransactionCalendar(event.target.closest('[data-transaction-date]'), date.slice(0, 7), date)
})

document.addEventListener('change', (event) => {
  const element = event.target
  const { control, filter } = element.dataset
  if (filter) {
    state.filters[filter] = element.value
    if (filter === 'kind' && state.filters.category && findCategory(state.filters.category)?.kind !== element.value && element.value) state.filters.category = ''
    render()
    app.querySelector(`[data-filter="${filter}"]:is(:checked, select)`)?.focus()
  } else if (control === 'pay') {
    togglePayment(element)
  } else if (control === 'editor-kind') {
    const options = element.form.querySelector('[data-editor-categories]')
    element.form.querySelector('[data-action="open-transaction-categories"]').hidden = true
    options.innerHTML = editorCategories(state.categories, element.value, '', true)
    options.hidden = false
  } else if (control === 'move-category') {
    element.form.querySelector('[data-move-positions]').innerHTML = choices('Position', 'before', formOptions(element.value, element.form.dataset.id), '')
  } else if (control) {
    if (['month', 'historyMonth', 'planMonth'].includes(control)) {
      const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(element.value) && element.value >= '0001-01'
      if (!validMonth || (control !== 'planMonth' && element.value > localDate().slice(0, 7))) {
        element.value = state[control]
        return
      }
    }
    state[control] = element.value
    render()
    app.querySelector(`[data-control="${control}"]:is(:checked, [type="month"])`)?.focus()
  }
})

async function submitAuth(form, values) {
  const submit = form.querySelector('button[type="submit"]')
  if (submit.disabled) return
  submit.disabled = true
  fieldError(form, '')
  try {
    if (state.auth === 'reset') {
      await checked(supabase.auth.resetPasswordForEmail(values.email, { redirectTo: `${location.origin}/auth/confirm` }))
      state.authMessage = 'If this address has an account, check your email for a reset link.'
      state.auth = 'signin'
      render()
    } else if (state.auth === 'password') {
      await checked(supabase.auth.updateUser({ password: values.password }))
      await enter((await checked(supabase.auth.getSession())).session)
    } else {
      const { session } = await checked(supabase.auth.signInWithPassword(values))
      await enter(session)
    }
  } catch (error) {
    fieldError(form, error.message || 'Something went wrong. Please try again.')
  } finally { submit.disabled = false }
}

document.addEventListener('submit', async (event) => {
  const form = event.target
  const type = form.dataset.form
  if (!type) return
  event.preventDefault()
  const values = Object.fromEntries(new FormData(form))
  const { id, table, editing } = form.dataset
  if (type === 'auth') { await submitAuth(form, values); return }
  if (type === 'export-transactions') {
    const { from, to, applyFilters } = values
    fieldError(form, '')
    if (from && to && from > to) {
      fieldError(form, 'Choose a To date on or after the From date.', form.elements.to)
      return
    }
    const filters = applyFilters ? state.filters : emptyFilters()
    const rows = filterTransactions(state.transactions, { ...filters, from, to })
    if (!rows.length) { fieldError(form, 'No transactions match this export. Try a different date range or filters.'); return }
    saveCsv(rows, Boolean(from || to || filters.kind || filters.category))
    return
  }
  if (type === 'payment-date') {
    state.paymentDates.set(id, values.date)
    closeModal()
    render()
    notify(`Payment date set to ${displayDate(values.date)}.`)
    return
  }
  if (type === 'record-payment') {
    const card = findCard(id)
    if (!card) { fieldError(form, 'This planned expense is no longer available.'); return }
    await mutate(() => ledger.pay(card, values.date), 'Expense recorded.', { form, close: true })
    return
  }
  if (type === 'move') {
    await mutate(() => ledger.move(findCard(id), values.category, values.before || null), 'Card moved.', { form, close: true })
    return
  }
  if (type === 'delete') {
    const message = form.dataset.returnCard ? 'Card marked as unpaid.' : 'Entry deleted.'
    await mutate(() => ledger.remove(table, id), message, { form, close: true })
    return
  }
  if (type === 'delete-category') {
    await mutate(() => ledger.deleteCategory(id, values.replacement || null), 'Category deleted.', { form, close: true })
    return
  }
  fieldError(form, '')
  if (type === 'category') {
    const label = values.label.trim()
    if (!label) { fieldError(form, 'Enter a category name.', form.elements.label); return }
    const row = { id, label, ...(editing === 'true' ? {} : { kind: values.kind }) }
    await mutate(() => ledger.save('ledger_categories', row, editing === 'true'), 'Category saved.', { form, close: true })
    return
  }
  const amount = readAmount(form)
  if (amount === null) return
  if (type === 'plan' && !values.title.trim()) { fieldError(form, 'Enter a title.', form.elements.title); return }
  if (!values.category) { fieldError(form, 'Add a category of this type in Categories before saving.'); return }
  if (type === 'transaction' && (!values.date || values.date > localDate())) {
    fieldError(form, 'Choose today or an earlier date.', form.querySelector('[data-action="toggle-transaction-calendar"]'))
    return
  }
  const base = { id, amount_minor: amount, category_id: values.category, note: values.note }
  const row = type === 'plan'
    ? { ...base, title: values.title.trim(), expected_on: values.date || null, ...(editing === 'true' ? {} : { plan_month: `${state.planMonth}-01` }) }
    : { ...base, kind: values.kind, occurred_on: values.date }
  await mutate(() => ledger.save(type === 'plan' ? 'planned_expenses' : 'transactions', row, editing === 'true'),
    type === 'plan' ? 'Planned expense saved.' : 'Transaction saved.', { form, close: true })
})

let drag
let touchPayment

app.addEventListener('touchstart', (event) => {
  const checkbox = event.target.closest('[data-control="pay"]:not(:disabled)')
  const touch = event.touches[0]
  touchPayment = checkbox && event.touches.length === 1
    ? { checkbox, id: touch.identifier, x: touch.clientX, y: touch.clientY, time: event.timeStamp }
    : null
}, { passive: true })

app.addEventListener('touchmove', (event) => {
  if (!touchPayment) return
  const touch = event.touches[0]
  if (Math.hypot(touch.clientX - touchPayment.x, touch.clientY - touchPayment.y) > 8) touchPayment = null
}, { passive: true })

app.addEventListener('touchend', (event) => {
  const tap = touchPayment
  touchPayment = null
  if (!tap || !event.cancelable) return
  const touch = event.changedTouches[0]
  if (touch?.identifier !== tap.id || document.elementFromPoint(touch.clientX, touch.clientY) !== tap.checkbox) return
  // Suppress the browser's follow-up click before a paid card can move under the tap.
  event.preventDefault()
  if (Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) <= 8 && event.timeStamp - tap.time < 650) {
    tap.checkbox.focus({ preventScroll: true })
    togglePayment(tap.checkbox)
  }
}, { passive: false })

app.addEventListener('touchcancel', () => { touchPayment = null }, { passive: true })

function locateDrop(x, y, isPaid) {
  const area = document.elementFromPoint(x, y)
  const folder = area?.closest('[data-folder]')
  if (!folder) return null
  const row = area.closest('[data-before]')
  const before = row?.dataset.paid === String(isPaid) ? row : null
  return { target: before ?? folder, category: folder.dataset.folder, before: before?.dataset.before ?? null }
}

function paintDrop() {
  const drop = locateDrop(drag.x, drag.y, drag.isPaid)
  drag.highlight?.classList.remove('drop-target')
  drag.highlight = drop?.before === drag.card.id ? null : drop?.target
  drag.highlight?.classList.add('drop-target')
  drag.ghost.style.transform = `translate(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px)`
}

function scrollDuringDrag() {
  if (!drag?.active) return
  const { y } = drag
  if (y < 95) window.scrollBy(0, -9)
  else if (y > window.innerHeight - 105) window.scrollBy(0, 9)
  paintDrop()
  drag.frame = requestAnimationFrame(scrollDuringDrag)
}

app.addEventListener('pointerdown', (event) => {
  const handle = event.target.closest('[data-drag]')
  if (!handle || !event.isPrimary || event.button !== 0 || busy) return
  const card = findCard(handle.dataset.drag)
  if (!card) return
  handle.setPointerCapture(event.pointerId)
  drag = { card, handle, isPaid: paidMap(state).has(card.id), id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY }
})

app.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return
  drag.x = event.clientX
  drag.y = event.clientY
  if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 7) {
    drag.active = true
    const card = drag.handle.closest('[data-card]')
    const bounds = card.getBoundingClientRect()
    drag.offsetX = drag.startX - bounds.left
    drag.offsetY = drag.startY - bounds.top
    drag.ghost = card.cloneNode(true)
    drag.ghost.classList.add('drag-ghost')
    drag.ghost.style.width = `${bounds.width}px`
    drag.ghost.setAttribute('aria-hidden', 'true')
    drag.ghost.inert = true
    document.body.append(drag.ghost)
    card.classList.add('dragging')
    scrollDuringDrag()
  }
})

function finishPointer(event) {
  if (drag?.id !== event.pointerId) return
  const current = drag
  drag = null
  cancelAnimationFrame(current.frame)
  current.ghost?.remove()
  current.handle.closest('[data-card]')?.classList.remove('dragging')
  current.highlight?.classList.remove('drop-target')
  if (event.type !== 'pointerup' || !current.active) return
  const drop = locateDrop(event.clientX, event.clientY, current.isPaid)
  if (drop && drop.before !== current.card.id) {
    // Let the touch gesture finish before a successful move replaces its DOM target.
    setTimeout(() => void mutate(() => ledger.move(current.card, drop.category, drop.before), 'Card moved.'), 0)
  }
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) app.addEventListener(name, finishPointer)

async function initialize() {
  if (demoMode) { await enter(); return }
  if (!supabase) { state.auth = 'configuration'; render(); return }
  supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') leave() })
  if (authToken) { state.auth = authType; render(); return }
  try {
    const { session } = await checked(supabase.auth.getSession())
    if (session) { await enter(session); return }
  } catch { state.authMessage = 'Couldn’t restore your session. Please sign in.' }
  state.auth = 'signin'
  render()
}

void initialize()
