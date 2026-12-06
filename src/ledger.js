export const categories = [
  ['food', 'Food & Dining', 'Utensils', '#ed9669'],
  ['transport', 'Transport', 'BusFront', '#5b9de7'],
  ['utilities', 'Bills & Utilities', 'Zap', '#8b79e8'],
  ['shopping', 'Shopping', 'ShoppingBag', '#df78a8'],
  ['housing', 'Housing', 'House', '#6854df'],
  ['health', 'Health', 'HeartPulse', '#e17f90'],
  ['entertainment', 'Entertainment', 'Ticket', '#269b86'],
  ['other-expense', 'Other', 'Ellipsis', '#77839e'],
  ['salary', 'Salary', 'BriefcaseBusiness', '#269b86'],
  ['freelance', 'Freelance', 'Laptop', '#5b9de7'],
  ['investment', 'Investments', 'TrendingUp', '#8b79e8'],
  ['other-income', 'Other', 'Ellipsis', '#77839e'],
].map(([id, label, icon, color], index) => ({
  id, label, icon, color, kind: index < 8 ? 'expense' : 'income', sort_order: (index < 8 ? index + 1 : index - 7) * 10,
}))

export const categoryOf = (id, available = categories) => available.find((category) => category.id === id)
export function presentCategories(rows) {
  const palette = ['#6854df', '#218771', '#b95858', '#4d7ac7', '#a3589a', '#ad6b36']
  return rows.map((row) => {
    const preset = categoryOf(row.id)
    const index = [...row.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % palette.length
    return { icon: preset?.icon ?? 'Tags', color: preset?.color ?? palette[index], ...row }
  }).sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
}
export const pad = (number) => String(number).padStart(2, '0')
export const localDate = (date = new Date()) => `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const asDate = (date) => new Date(`${date}T12:00:00`)
export const monthShift = (month, direction) => {
  const date = asDate(`${month}-01`)
  date.setMonth(date.getMonth() + direction)
  return localDate(date).slice(0, 7)
}
export const monthEnd = (month) => {
  const date = asDate(`${month}-01`)
  date.setMonth(date.getMonth() + 1, 0)
  return localDate(date)
}
export function dayShift(date, direction) {
  const day = asDate(date)
  day.setDate(day.getDate() + direction)
  return localDate(day)
}
export const displayDate = (date) => asDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const displayWeekday = (date) => asDate(date).toLocaleDateString('en-GB', { weekday: 'long' })
export const displayMonth = (month) => asDate(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
export const monthName = (number) => new Date(2020, number - 1, 1).toLocaleDateString('en-GB', { month: 'short' })
export const sum = (rows) => rows.reduce((total, row) => total + BigInt(row.amount_minor), 0n)

export function amountText(amount, grouping = true) {
  const value = BigInt(amount)
  const absolute = value < 0n ? -value : value
  const units = absolute / 100n
  return `${value < 0n ? '−' : ''}${grouping ? units.toLocaleString('en-GB') : units}.${pad(absolute % 100n)}`
}

export const money = (amount) => `${BigInt(amount) < 0n ? '−' : ''}฿${amountText(BigInt(amount) < 0n ? -BigInt(amount) : amount)}`

export const amountOperator = /([+−×÷*\/-])/
export const amountInputLimit = 120

function minorUnits(value) {
  if (!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(value)) throw new Error('Enter a THB amount with up to two decimal places.')
  const [whole, fraction = ''] = value.split(/[.,]/)
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}

function addFractions([left, leftScale], [right, rightScale]) {
  return [left * rightScale + right * leftScale, leftScale * rightScale]
}

function calculateAmount(expression) {
  const parts = expression.split(amountOperator).map((part) => part.trim())
  if (parts.some((part) => !part)) throw new Error('Put a number on both sides of each operator.')

  // Keep terms as exact fractions of a satang and round only the final result.
  let sum = [0n, 1n]
  let term = [minorUnits(parts[0]), 1n]
  for (let index = 1; index < parts.length; index += 2) {
    const operator = parts[index]
    const next = minorUnits(parts[index + 1])
    const [numerator, denominator] = term
    if (operator === '×' || operator === '*') {
      term = [numerator * next, denominator * 100n]
    } else if (operator === '÷' || operator === '/') {
      if (next === 0n) throw new Error('Cannot divide by zero.')
      term = [numerator * 100n, denominator * next]
    } else {
      sum = addFractions(sum, term)
      term = [operator === '+' ? next : -next, 1n]
    }
  }
  const [numerator, denominator] = addFractions(sum, term)
  if (numerator <= 0n) return 0n
  return (numerator * 2n + denominator) / (denominator * 2n)
}

export function parseAmount(value) {
  const expression = value.trim()
  if (expression.length > amountInputLimit) throw new Error('Enter a shorter calculation.')
  const amount = amountOperator.test(expression) ? calculateAmount(expression) : minorUnits(expression)
  if (amount <= 0n) throw new Error('Enter an amount greater than zero.')
  if (amount > 99_999_999_999n) throw new Error('Enter an amount below 1 billion THB.')
  return Number(amount)
}

export function cashFlow(rows) {
  const income = sum(rows.filter((row) => row.kind === 'income'))
  const expense = sum(rows.filter((row) => row.kind === 'expense'))
  return { income, expense, net: income - expense }
}

export function breakdown(rows, kind, available = categories) {
  return available.filter((category) => category.kind === kind)
    .map((category) => ({ ...category, total: sum(rows.filter((row) => row.category_id === category.id)) }))
    .filter(({ total }) => total > 0n)
    .sort((a, b) => Number(b.total - a.total))
}

export function csvFor(rows, available = categories) {
  const cell = (value) => `"${String(value).replaceAll('"', '""')}"`
  const sheetText = (value) => /^[\t\r\n]|^[\u0000-\u0020]*[=+\-@＝＋－＠]/u.test(value) ? `'${value}` : value
  return '\uFEFFdate,type,amount,currency,category,note\r\n' + rows.map((row) => [
    row.occurred_on, row.kind, amountText(row.amount_minor, false), 'THB', sheetText(categoryOf(row.category_id, available)?.label ?? row.category_id),
    sheetText(row.note),
  ].map(cell).join(',')).join('\r\n') + '\r\n'
}

function sample(month) {
  const transactions = []
  const months = [monthShift(month, -2), monthShift(month, -1), month]
  const entries = [
    [1, 'salary', 48000, 'Monthly salary'], [2, 'housing', 9800, 'Apartment rent'],
    [3, 'food', 420, 'Market groceries'], [5, 'transport', 650, 'BTS top-up'],
    [7, 'utilities', 790, 'Internet bill'], [8, 'food', 1250, 'Dinner with friends'],
    [9, 'shopping', 1450, 'Home supplies'], [11, 'food', 680, 'Groceries'],
    [13, 'freelance', 4500, 'Freelance project'], [14, 'transport', 320, 'Taxi'],
    [15, 'food', 530, 'Lunch and coffee'], [16, 'health', 450, 'Pharmacy'],
    [18, 'shopping', 1890, 'Weekend shopping'], [20, 'transport', 1150, 'Fuel and parking'],
    [21, 'food', 980, 'Weekly groceries'], [22, 'freelance', 2800, 'Design consultation'],
    [24, 'entertainment', 740, 'Cinema tickets'], [25, 'food', 540, 'Coffee and lunch'],
    [27, 'transport', 280, 'BTS top-up'], [28, 'utilities', 930, 'Electricity bill'],
  ]
  for (const [index, period] of months.entries()) {
    for (const [day, category, amount, note] of entries) {
      const kind = categoryOf(category).kind
      if (index < 2 && kind === 'income' && day !== 1 && index === 0) continue
      const adjustment = index < 2 && kind === 'expense' ? (index === 0 ? 1.15 : 0.92) : 1
      transactions.push({ id: crypto.randomUUID(), occurred_on: `${period}-${pad(day)}`, kind, category_id: category,
        amount_minor: Math.round(amount * adjustment * 100), note, planned_expense_id: null })
    }
  }
  const planned = [
    ['housing', 'Apartment rent', 9800, 2], ['utilities', 'Electricity', 930, 28],
    ['utilities', 'Internet subscription', 790, 7], ['food', 'Weekly groceries', 2800, 21],
    ['transport', 'BTS top-up', 650, 15], ['shopping', 'Home essentials', 1200, 24],
  ].map(([category_id, title, amount, day], position) => ({
    id: crypto.randomUUID(), plan_month: `${month}-01`, category_id, title, amount_minor: amount * 100,
    expected_on: `${month}-${pad(day)}`, note: '', position,
  }))
  transactions.find((row) => row.occurred_on === `${month}-02`).planned_expense_id = planned[0].id
  return { transactions, planned, categories: categories.map(({ id, kind, label, sort_order }) => ({ id, kind, label, sort_order })) }
}

export function demoLedger(month) {
  const seed = sample(month)
  const key = 'torjot-demo-v1'
  let data = seed
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved?.month === month) data = { ...saved.data, categories: saved.data.categories ?? seed.categories }
  } catch { /* Demo remains usable when storage is unavailable. */ }
  const persist = () => {
    try { localStorage.setItem(key, JSON.stringify({ month, data })) } catch { /* In-memory preview. */ }
  }
  return {
    load: async () => structuredClone(data),
    async save(table, row, editing) {
      if (table === 'ledger_categories') {
        const current = categoryOf(row.id, data.categories)
        const kind = current?.kind ?? row.kind
        if (data.categories.some((item) => item.id !== row.id && item.kind === kind && item.label.toLowerCase() === row.label.toLowerCase())) {
          throw Object.assign(new Error('Duplicate category'), { code: '23505' })
        }
        if (current && editing) current.label = row.label
        else if (!current) data.categories.push({ ...row, sort_order: 100 })
        persist()
        return
      }
      const collection = table === 'transactions' ? data.transactions : data.planned
      const existing = collection.find((item) => item.id === row.id)
      if (existing && editing) {
        Object.assign(existing, row)
        if (existing.kind === 'income') existing.planned_expense_id = null
      } else if (!existing) collection.push({ position: Date.now(), created_at: new Date().toISOString(), ...row })
      persist()
    },
    async remove(table, id) {
      const key = table === 'transactions' ? 'transactions' : 'planned'
      data[key] = data[key].filter((row) => row.id !== id)
      if (table === 'planned_expenses') {
        const payment = data.transactions.find((row) => row.planned_expense_id === id)
        if (payment) payment.planned_expense_id = null
      }
      persist()
    },
    async deleteCategory(id, replacement) {
      const category = categoryOf(id, data.categories)
      if (!category) return
      const references = [...data.transactions, ...data.planned].filter((row) => row.category_id === id)
      if (references.length && (!replacement || replacement === id || categoryOf(replacement, data.categories)?.kind !== category.kind)) {
        throw Object.assign(new Error('Replacement category required'), { code: '23503' })
      }
      for (const row of references) row.category_id = replacement
      data.categories = data.categories.filter((item) => item.id !== id)
      persist()
    },
    async pay(card, date) {
      if (data.transactions.some((row) => row.planned_expense_id === card.id)) return
      data.transactions.push({ id: crypto.randomUUID(), kind: 'expense', category_id: card.category_id,
        occurred_on: date, amount_minor: card.amount_minor, note: [card.title, card.note].filter(Boolean).join('\n'),
        planned_expense_id: card.id, created_at: new Date().toISOString() })
      persist()
    },
    async move(card, category, before) {
      const target = data.planned.find((item) => item.id === card.id)
      const paidIds = new Set(data.transactions.map((row) => row.planned_expense_id))
      const isPaid = paidIds.has(card.id)
      const folder = data.planned.filter((item) => item.id !== card.id && item.plan_month === card.plan_month && item.category_id === category && paidIds.has(item.id) === isPaid)
        .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
      if (!target) throw new Error('Planned expense not found')
      if (before === card.id) return
      const position = before ? folder.findIndex((item) => item.id === before) : folder.length
      if (position < 0) throw new Error('That position is no longer available')
      folder.splice(position, 0, target)
      if (isPaid && target.category_id !== category) data.transactions.find((row) => row.planned_expense_id === card.id).category_id = category
      target.category_id = category
      folder.forEach((item, position) => { item.position = position })
      persist()
    },
  }
}
