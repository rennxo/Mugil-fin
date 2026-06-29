import { useState, useEffect } from 'react'
import { supabase } from './supabase.js'
import {
  Plus, Users, Wallet, LayoutGrid, ArrowLeft, Check, Clock,
  AlertCircle, X, Trash2, ChevronRight, ChevronLeft,
  Menu, BookOpen, UserCircle, Banknote, RefreshCw
} from 'lucide-react'

// ─── Helpers ────────────────────────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
const fmtMoney = n => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = iso => {
  if (!iso) return '—'
  return new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}
const todayISO = () => new Date().toISOString().slice(0, 10)
const daysUntil = iso => {
  if (!iso) return null
  return Math.round((new Date(iso + 'T00:00:00') - new Date(todayISO() + 'T00:00:00')) / 86400000)
}

function loanStatus(loan, payments) {
  const totalDue = Number(loan.principal) + Number(loan.interest_amount || 0)
  const paid = payments.filter(p => p.loan_id === loan.id).reduce((s, p) => s + Number(p.amount), 0)
  const balance = Math.max(0, totalDue - paid)
  if (balance <= 0.004) return { key: 'paid', label: 'Paid', balance: 0, paid }
  const du = daysUntil(loan.due_date)
  if (du !== null && du < 0) return { key: 'overdue', label: 'Overdue', balance, paid }
  if (du !== null && du <= 7) return { key: 'soon', label: 'Due soon', balance, paid }
  return { key: 'active', label: 'Active', balance, paid }
}

const STATUS = {
  paid:    { bg: '#EAF0DD', fg: '#4A6B1F', dot: '#6B9132' },
  overdue: { bg: '#F3E3DD', fg: '#A8432E', dot: '#A8432E' },
  soon:    { bg: '#FCEFCB', fg: '#8A5E14', dot: '#E8A93B' },
  active:  { bg: '#F3EDDC', fg: '#5C4A1E', dot: '#B89656' },
}

const FONT = {
  display: "'Roboto Slab', Georgia, serif",
  body: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
}

const APP_PIN = import.meta.env.VITE_APP_PIN || '1234'

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem('em_unlocked') === '1')
  const [loading, setLoading] = useState(true)
  const [customers, setCustomers] = useState([])
  const [loans, setLoans] = useState([])
  const [payments, setPayments] = useState([])
  const [profile, setProfileState] = useState({ name: '', phone: '' })
  const [tab, setTab] = useState('dashboard')
  const [view, setView] = useState({ type: 'list' })
  const [sheet, setSheet] = useState(null)
  const [panel, setPanel] = useState(null)
  const [toast, setToast] = useState(null)
  const [syncing, setSyncing] = useState(false)

  const flash = msg => { setToast(msg); setTimeout(() => setToast(null), 1800) }

  // Load all data
  const loadData = async () => {
    setSyncing(true)
    try {
      const [c, l, p, pr] = await Promise.all([
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase.from('loans').select('*').order('issued_date', { ascending: false }),
        supabase.from('payments').select('*').order('date', { ascending: false }),
        supabase.from('profile').select('*').eq('id', 1).single(),
      ])
      if (c.data) setCustomers(c.data)
      if (l.data) setLoans(l.data)
      if (p.data) setPayments(p.data)
      if (pr.data) setProfileState(pr.data)
    } catch (e) { flash('Error loading data') }
    setSyncing(false)
    setLoading(false)
  }

  useEffect(() => { if (unlocked) { loadData() } else { setLoading(false) } }, [unlocked])

  // ── Customer ops ──
  const addCustomer = async data => {
    const row = { id: uid(), name: data.name.trim(), phone: data.phone?.trim() || '', note: data.note?.trim() || '', created_at: todayISO() }
    setCustomers(p => [row, ...p])
    await supabase.from('customers').insert(row)
    flash('Customer added')
    return row
  }
  const deleteCustomer = async id => {
    const has = loans.some(l => l.customer_id === id)
    if (has) { flash("Can't delete — has loans"); return }
    setCustomers(p => p.filter(c => c.id !== id))
    await supabase.from('customers').delete().eq('id', id)
    setView({ type: 'list' })
    flash('Customer deleted')
  }

  // ── Loan ops ──
  const addLoan = async data => {
    const row = {
      id: uid(),
      customer_id: data.customerId,
      principal: Number(data.principal),
      interest_label: data.interestLabel?.trim() || '',
      interest_amount: Number(data.interestAmount) || 0,
      repayment_type: data.repaymentType,
      issued_date: data.issuedDate || todayISO(),
      due_date: data.dueDate || '',
      note: data.note?.trim() || '',
    }
    setLoans(p => [row, ...p])
    await supabase.from('loans').insert(row)
    flash('Loan recorded')
    return row
  }
  const deleteLoan = async id => {
    setPayments(p => p.filter(x => x.loan_id !== id))
    setLoans(p => p.filter(l => l.id !== id))
    await supabase.from('loans').delete().eq('id', id)
    setView({ type: 'list' })
    flash('Loan deleted')
  }

  // ── Payment ops ──
  const addPayment = async (loanId, amount, date, note) => {
    const row = { id: uid(), loan_id: loanId, amount: Number(amount), date: date || todayISO(), note: note?.trim() || '' }
    setPayments(p => [row, ...p])
    await supabase.from('payments').insert(row)
    flash('Payment recorded')
  }
  const deletePayment = async (id) => {
    setPayments(p => p.filter(x => x.id !== id))
    await supabase.from('payments').delete().eq('id', id)
  }

  // ── Profile ops ──
  const saveProfile = async data => {
    setProfileState(data)
    await supabase.from('profile').upsert({ id: 1, ...data })
  }

  if (loading) return <Splash />
  if (!unlocked) return <PinScreen onUnlock={() => { sessionStorage.setItem('em_unlocked', '1'); setUnlocked(true) }} />

  const loanPayments = loan => payments.filter(p => p.loan_id === loan.id)

  return (
    <div style={S.app}>
      <div style={S.screen}>
        <Header tab={tab} view={view} setView={setView} customers={customers} onMenu={() => setPanel('menu')} syncing={syncing} onRefresh={loadData} />

        <div style={S.content}>
          {tab === 'dashboard' && view.type === 'list' && (
            <Dashboard customers={customers} loans={loans} payments={payments} goLoan={id => { setTab('loans'); setView({ type: 'detail', id }) }} />
          )}
          {tab === 'customers' && view.type === 'list' && (
            <CustomerList customers={customers} loans={loans} payments={payments} onOpen={id => setView({ type: 'detail', id })} />
          )}
          {tab === 'customers' && view.type === 'detail' && (() => {
            const c = customers.find(x => x.id === view.id)
            const cLoans = loans.filter(l => l.customer_id === view.id)
            return <CustomerDetail customer={c} loans={cLoans} payments={payments} onOpenLoan={id => { setTab('loans'); setView({ type: 'detail', id }) }} onDelete={deleteCustomer} />
          })()}
          {tab === 'loans' && view.type === 'list' && (
            <LoanList loans={loans} customers={customers} payments={payments} onOpen={id => setView({ type: 'detail', id })} />
          )}
          {tab === 'loans' && view.type === 'detail' && (() => {
            const loan = loans.find(l => l.id === view.id)
            const customer = loan ? customers.find(c => c.id === loan.customer_id) : null
            const loanPmts = loan ? payments.filter(p => p.loan_id === loan.id) : []
            return (
              <LoanDetail
                loan={loan} customer={customer} payments={loanPmts}
                onAddPayment={() => setSheet('payment')}
                onDeleteLoan={deleteLoan}
                onDeletePayment={deletePayment}
              />
            )
          })()}
        </div>

        <BottomNav tab={tab} setTab={t => { setTab(t); setView({ type: 'list' }) }} onAdd={() => setSheet(tab === 'customers' ? 'customer' : 'loan')} />

        {sheet === 'customer' && (
          <AddCustomerSheet onClose={() => setSheet(null)} onSave={async d => { await addCustomer(d); setSheet(null) }} />
        )}
        {sheet === 'loan' && (
          <AddLoanSheet
            customers={customers}
            presetCustomerId={tab === 'customers' && view.type === 'detail' ? view.id : null}
            onClose={() => setSheet(null)}
            onSave={async d => { const l = await addLoan(d); setSheet(null); setTab('loans'); setView({ type: 'detail', id: l.id }) }}
            onNeedCustomer={() => setSheet('customer')}
          />
        )}
        {sheet === 'payment' && view.type === 'detail' && (() => {
          const loan = loans.find(l => l.id === view.id)
          const st = loan ? loanStatus(loan, payments) : null
          return (
            <AddPaymentSheet balance={st?.balance} onClose={() => setSheet(null)} onSave={async (amount, date, note) => { await addPayment(view.id, amount, date, note); setSheet(null) }} />
          )
        })()}

        {panel === 'menu' && <OptionsMenu onClose={() => setPanel(null)} onGuide={() => setPanel('guide')} onProfile={() => setPanel('profile')} />}
        {panel === 'guide' && <UserGuidePanel onBack={() => setPanel('menu')} onClose={() => setPanel(null)} />}
        {panel === 'profile' && <ProfilePanel profile={profile} onSave={saveProfile} onBack={() => setPanel('menu')} onClose={() => setPanel(null)} />}

        {toast && <div style={S.toast}>{toast}</div>}
      </div>
    </div>
  )
}

// ─── Splash ─────────────────────────────────────────────────────────────────
function Splash() {
  return (
    <div style={S.app}>
      <div style={{ ...S.screen, alignItems: 'center', justifyContent: 'center', background: '#7A5800' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ width: 72, height: 72, borderRadius: 22, background: '#E8A93B', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18, boxShadow: '0 8px 24px rgba(0,0,0,0.25)' }}>
            <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 36, color: '#7A5800' }}>₹</span>
          </div>
          <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 32, color: '#FFFDF6', letterSpacing: 0.5 }}>EazyMoney</div>
          <div style={{ fontSize: 13, color: 'rgba(255,253,246,0.55)', marginTop: 6 }}>Lending tracker</div>
        </div>
        <div style={{ position: 'absolute', bottom: 36, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 28, height: 3, borderRadius: 99, background: '#E8A93B', opacity: 0.7 }} />
          <div style={{ fontSize: 11, color: 'rgba(255,253,246,0.4)', letterSpacing: 0.4 }}>Made by Naren Palani</div>
        </div>
      </div>
    </div>
  )
}

// ─── PIN Screen ──────────────────────────────────────────────────────────────
function PinScreen({ onUnlock }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)

  const handleDigit = d => {
    if (pin.length >= 4) return
    const next = pin + d
    setPin(next)
    setError(false)
    if (next.length === 4) {
      if (next === APP_PIN) { onUnlock() }
      else { setTimeout(() => { setPin(''); setError(true) }, 300) }
    }
  }
  const handleDel = () => setPin(p => p.slice(0, -1))

  return (
    <div style={S.app}>
      <div style={{ ...S.screen, alignItems: 'center', justifyContent: 'center', background: '#7A5800' }}>
        <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 26, color: '#FFFDF6', marginBottom: 8 }}>EazyMoney</div>
        <div style={{ fontSize: 13, color: 'rgba(255,253,246,0.6)', marginBottom: 36 }}>Enter PIN to continue</div>
        <div style={{ display: 'flex', gap: 14, marginBottom: 32 }}>
          {[0,1,2,3].map(i => (
            <div key={i} style={{ width: 16, height: 16, borderRadius: 99, border: '2px solid rgba(255,253,246,0.5)', background: pin.length > i ? '#E8A93B' : 'transparent', transition: 'background 0.15s' }} />
          ))}
        </div>
        {error && <div style={{ color: '#F0A090', fontSize: 13, marginBottom: 16 }}>Incorrect PIN, try again</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, width: 240 }}>
          {['1','2','3','4','5','6','7','8','9','','0','⌫'].map((d, i) => (
            <button key={i} style={{ ...S.pinBtn, opacity: d === '' ? 0 : 1, pointerEvents: d === '' ? 'none' : 'auto' }}
              onClick={() => d === '⌫' ? handleDel() : handleDigit(d)}>
              <span style={{ fontFamily: d === '⌫' ? FONT.body : FONT.display, fontSize: d === '⌫' ? 20 : 22, color: '#FFFDF6', fontWeight: 600 }}>{d}</span>
            </button>
          ))}
        </div>
        <div style={{ position: 'absolute', bottom: 28, fontSize: 11, color: 'rgba(255,253,246,0.3)', letterSpacing: 0.4 }}>Made by Naren Palani</div>
      </div>
    </div>
  )
}

// ─── Header ──────────────────────────────────────────────────────────────────
function Header({ tab, view, setView, customers, onMenu, syncing, onRefresh }) {
  const titles = { dashboard: 'EazyMoney', customers: 'Customers', loans: 'Loans' }
  const showBack = view.type === 'detail'
  let detailTitle = showBack && tab === 'customers' ? (customers.find(c => c.id === view.id)?.name || 'Customer') : showBack ? 'Loan detail' : ''
  return (
    <div style={S.header}>
      {showBack
        ? <button style={S.headerBtn} onClick={() => setView({ type: 'list' })}><ArrowLeft size={20} color="#FFFDF6" /></button>
        : <button style={S.headerBtn} onClick={onMenu}><Menu size={20} color="#FFFDF6" /></button>
      }
      <div style={S.headerTitle}>{showBack ? detailTitle : titles[tab]}</div>
      <button style={S.headerBtn} onClick={onRefresh} aria-label="Refresh">
        <RefreshCw size={17} color={syncing ? '#E8A93B' : 'rgba(255,253,246,0.6)'} />
      </button>
    </div>
  )
}

// ─── Dashboard ───────────────────────────────────────────────────────────────
function Dashboard({ customers, loans, payments, goLoan }) {
  const totalLent = loans.reduce((s, l) => s + Number(l.principal), 0)
  const totalInterest = loans.reduce((s, l) => s + Number(l.interest_amount || 0), 0)
  const totalCollected = payments.reduce((s, p) => s + Number(p.amount), 0)
  const outstanding = loans.reduce((s, l) => s + loanStatus(l, payments).balance, 0)
  const overdue = loans.filter(l => loanStatus(l, payments).key === 'overdue')
  const soon = loans.filter(l => loanStatus(l, payments).key === 'soon')
  return (
    <div>
      <div style={S.statGrid}>
        <StatCard label="Outstanding" value={fmtMoney(outstanding)} accent="#7A5800" />
        <StatCard label="Collected" value={fmtMoney(totalCollected)} accent="#8A6300" />
        <StatCard label="Lent" value={fmtMoney(totalLent)} accent="#A6916A" />
        <StatCard label="Interest" value={fmtMoney(totalInterest)} accent="#E8A93B" />
      </div>
      {overdue.length > 0 && (
        <Section title={`Overdue (${overdue.length})`} icon={<AlertCircle size={15} color="#A8432E" />}>
          {overdue.map(l => <LoanRow key={l.id} loan={l} customer={customers.find(c => c.id === l.customer_id)} payments={payments} onClick={() => goLoan(l.id)} />)}
        </Section>
      )}
      {soon.length > 0 && (
        <Section title={`Due within 7 days (${soon.length})`} icon={<Clock size={15} color="#E8A93B" />}>
          {soon.map(l => <LoanRow key={l.id} loan={l} customer={customers.find(c => c.id === l.customer_id)} payments={payments} onClick={() => goLoan(l.id)} />)}
        </Section>
      )}
      {loans.length === 0 && <EmptyState icon={<Banknote size={28} color="#A6916A" />} title="No loans yet" body="Add a customer, then record their first loan." />}
      {loans.length > 0 && overdue.length === 0 && soon.length === 0 && (
        <EmptyState icon={<Check size={28} color="#6B9132" />} title="All caught up" body="No loans are overdue or due soon." />
      )}
    </div>
  )
}
function StatCard({ label, value, accent }) {
  return (
    <div style={S.statCard}>
      <div style={{ ...S.statBar, background: accent }} />
      <div style={S.statLabel}>{label}</div>
      <div style={S.statValue}>₹{value}</div>
    </div>
  )
}
function Section({ title, icon, children }) {
  return (
    <div style={{ marginTop: 22 }}>
      <div style={S.sectionTitle}>{icon}<span style={{ marginLeft: 6 }}>{title}</span></div>
      {children}
    </div>
  )
}

// ─── Customers ───────────────────────────────────────────────────────────────
function CustomerList({ customers, loans, payments, onOpen }) {
  if (!customers.length) return <EmptyState icon={<Users size={28} color="#A6916A" />} title="No customers yet" body="Tap + to add your first customer." />
  return (
    <div>
      {customers.map(c => {
        const cLoans = loans.filter(l => l.customer_id === c.id)
        const outstanding = cLoans.reduce((s, l) => s + loanStatus(l, payments).balance, 0)
        const hasOverdue = cLoans.some(l => loanStatus(l, payments).key === 'overdue')
        return (
          <button key={c.id} style={S.rowCard} onClick={() => onOpen(c.id)}>
            <div style={S.avatar}>{(c.name?.charAt(0) || '?').toUpperCase()}</div>
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={S.rowTitle}>{c.name}</div>
              <div style={S.rowSub}>{cLoans.length} loan{cLoans.length !== 1 ? 's' : ''}{c.phone ? ` · ${c.phone}` : ''}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: FONT.display, fontWeight: 700, color: hasOverdue ? '#A8432E' : '#7A5800' }}>₹{fmtMoney(outstanding)}</div>
              <div style={{ fontSize: 11, color: '#8C8473' }}>owed</div>
            </div>
            <ChevronRight size={18} color="#B8B2A3" style={{ marginLeft: 4 }} />
          </button>
        )
      })}
    </div>
  )
}
function CustomerDetail({ customer, loans, payments, onOpenLoan, onDelete }) {
  const [confirmDel, setConfirmDel] = useState(false)
  if (!customer) return <EmptyState icon={<Users size={28} color="#A6916A" />} title="Not found" body="This customer may have been deleted." />
  const outstanding = loans.reduce((s, l) => s + loanStatus(l, payments).balance, 0)
  return (
    <div>
      <div style={S.detailCard}>
        <div style={S.avatarLg}>{(customer.name?.charAt(0) || '?').toUpperCase()}</div>
        <div style={{ fontFamily: FONT.display, fontSize: 21, fontWeight: 700, color: '#7A5800', marginTop: 10 }}>{customer.name}</div>
        {customer.phone && <div style={{ color: '#6B6354', fontSize: 14, marginTop: 2 }}>{customer.phone}</div>}
        {customer.note && <div style={{ color: '#8C8473', fontSize: 13, marginTop: 8, fontStyle: 'italic' }}>{customer.note}</div>}
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #E8E2D4', width: '100%', display: 'flex', justifyContent: 'space-around' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontFamily: FONT.display, fontSize: 18, fontWeight: 700, color: '#7A5800' }}>{loans.length}</div>
            <div style={{ fontSize: 11, color: '#8C8473' }}>loans</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontFamily: FONT.display, fontSize: 18, fontWeight: 700, color: outstanding > 0 ? '#A8432E' : '#6B9132' }}>₹{fmtMoney(outstanding)}</div>
            <div style={{ fontSize: 11, color: '#8C8473' }}>outstanding</div>
          </div>
        </div>
      </div>
      <Section title="Loan history" icon={<Wallet size={15} color="#7A5800" />}>
        {loans.length === 0
          ? <div style={{ color: '#8C8473', fontSize: 13, padding: '8px 2px' }}>No loans yet.</div>
          : loans.map(l => <LoanRow key={l.id} loan={l} customer={customer} payments={payments} hideCustomer onClick={() => onOpenLoan(l.id)} />)
        }
      </Section>
      <div style={{ marginTop: 26 }}>
        {!confirmDel
          ? <button style={S.dangerLink} onClick={() => setConfirmDel(true)}><Trash2 size={14} /><span style={{ marginLeft: 6 }}>Delete customer</span></button>
          : <div style={S.confirmBox}>
              <span style={{ fontSize: 13, color: '#A8432E' }}>Delete {customer.name}? This can't be undone.</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button style={S.confirmCancel} onClick={() => setConfirmDel(false)}>Cancel</button>
                <button style={S.confirmDelete} onClick={() => onDelete(customer.id)}>Delete</button>
              </div>
            </div>
        }
      </div>
    </div>
  )
}

// ─── Loans ───────────────────────────────────────────────────────────────────
function LoanList({ loans, customers, payments, onOpen }) {
  const [filter, setFilter] = useState('all')
  if (!loans.length) return <EmptyState icon={<Wallet size={28} color="#A6916A" />} title="No loans yet" body="Tap + to record a loan." />
  const filtered = loans.filter(l => filter === 'all' || loanStatus(l, payments).key === filter)
  return (
    <div>
      <div style={S.filterRow}>
        {[['all','All'],['overdue','Overdue'],['soon','Due soon'],['active','Active'],['paid','Paid']].map(([key, label]) => (
          <button key={key} style={{ ...S.filterChip, ...(filter === key ? S.filterChipActive : {}) }} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>
      {filtered.length === 0
        ? <div style={{ color: '#8C8473', fontSize: 13, padding: '16px 2px' }}>No loans in this category.</div>
        : filtered.map(l => <LoanRow key={l.id} loan={l} customer={customers.find(c => c.id === l.customer_id)} payments={payments} onClick={() => onOpen(l.id)} />)
      }
    </div>
  )
}
function LoanRow({ loan, customer, payments, onClick, hideCustomer }) {
  const st = loanStatus(loan, payments)
  const sty = STATUS[st.key]
  const du = daysUntil(loan.due_date)
  return (
    <button style={S.rowCard} onClick={onClick}>
      <div style={{ ...S.statusDot, background: sty.dot }} />
      <div style={{ flex: 1, textAlign: 'left' }}>
        <div style={S.rowTitle}>{hideCustomer ? `₹${fmtMoney(loan.principal)} principal` : (customer?.name || 'Unknown')}</div>
        <div style={S.rowSub}>
          {loan.due_date ? `Due ${fmtDate(loan.due_date)}` : 'No due date'}
          {st.key === 'overdue' && du !== null ? ` · ${Math.abs(du)}d overdue` : ''}
          {st.key === 'soon' && du !== null ? ` · in ${du}d` : ''}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontFamily: FONT.display, fontWeight: 700, color: '#7A5800' }}>₹{fmtMoney(st.balance)}</div>
        <span style={{ ...S.statusPill, background: sty.bg, color: sty.fg }}>{st.label}</span>
      </div>
    </button>
  )
}
function LoanDetail({ loan, customer, payments, onAddPayment, onDeleteLoan, onDeletePayment }) {
  const [confirmDel, setConfirmDel] = useState(false)
  if (!loan) return <EmptyState icon={<Wallet size={28} color="#A6916A" />} title="Not found" body="This loan may have been deleted." />
  const st = loanStatus(loan, payments)
  const sty = STATUS[st.key]
  const totalDue = Number(loan.principal) + Number(loan.interest_amount || 0)
  return (
    <div>
      <div style={S.detailCard}>
        <span style={{ ...S.statusPill, background: sty.bg, color: sty.fg, fontSize: 12, padding: '4px 12px' }}>{st.label}</span>
        <div style={{ fontFamily: FONT.display, fontSize: 30, fontWeight: 700, color: '#7A5800', marginTop: 10 }}>₹{fmtMoney(st.balance)}</div>
        <div style={{ fontSize: 12, color: '#8C8473', marginTop: 2 }}>remaining of ₹{fmtMoney(totalDue)}</div>
        {customer && <div style={{ fontSize: 14, color: '#3A4A42', marginTop: 10, fontWeight: 600 }}>{customer.name}</div>}
        <div style={S.kvGrid}>
          <KV label="Principal" value={`₹${fmtMoney(loan.principal)}`} />
          <KV label="Interest" value={loan.interest_label || (loan.interest_amount ? `₹${fmtMoney(loan.interest_amount)}` : '—')} />
          <KV label="Issued" value={fmtDate(loan.issued_date)} />
          <KV label="Due" value={fmtDate(loan.due_date)} />
          <KV label="Type" value={loan.repayment_type === 'installment' ? 'Installments' : 'Lump sum'} />
          <KV label="Paid so far" value={`₹${fmtMoney(st.paid)}`} />
        </div>
        {loan.note && <div style={{ marginTop: 10, fontSize: 13, color: '#6B6354', fontStyle: 'italic' }}>{loan.note}</div>}
      </div>
      <button style={S.primaryBtn} onClick={onAddPayment}><Plus size={17} /><span style={{ marginLeft: 6 }}>Record payment</span></button>
      <Section title="Payment history" icon={<Clock size={15} color="#7A5800" />}>
        {payments.length === 0
          ? <div style={{ color: '#8C8473', fontSize: 13, padding: '8px 2px' }}>No payments yet.</div>
          : [...payments].sort((a, b) => a.date < b.date ? 1 : -1).map(p => (
              <div key={p.id} style={S.paymentRow}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: FONT.display, fontWeight: 700, color: '#7A5800' }}>₹{fmtMoney(p.amount)}</div>
                  <div style={{ fontSize: 12, color: '#8C8473' }}>{fmtDate(p.date)}{p.note ? ` · ${p.note}` : ''}</div>
                </div>
                <button style={S.iconBtnGhost} onClick={() => onDeletePayment(p.id)}><X size={14} color="#A8432E" /></button>
              </div>
            ))
        }
      </Section>
      <div style={{ marginTop: 26 }}>
        {!confirmDel
          ? <button style={S.dangerLink} onClick={() => setConfirmDel(true)}><Trash2 size={14} /><span style={{ marginLeft: 6 }}>Delete loan</span></button>
          : <div style={S.confirmBox}>
              <span style={{ fontSize: 13, color: '#A8432E' }}>Delete this loan and all its payments?</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button style={S.confirmCancel} onClick={() => setConfirmDel(false)}>Cancel</button>
                <button style={S.confirmDelete} onClick={() => onDeleteLoan(loan.id)}>Delete</button>
              </div>
            </div>
        }
      </div>
    </div>
  )
}
function KV({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: '#8C8473', textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 14, color: '#7A5800', fontWeight: 600, marginTop: 2 }}>{value}</div>
    </div>
  )
}

// ─── Panels ──────────────────────────────────────────────────────────────────
function PanelShell({ title, onBack, onClose, children }) {
  return (
    <div style={S.panelOverlay}>
      <div style={S.panelHeader}>
        <button style={S.headerBtn} onClick={onBack || onClose}>{onBack ? <ChevronLeft size={20} color="#FFFDF6" /> : <X size={20} color="#FFFDF6" />}</button>
        <div style={S.headerTitle}>{title}</div>
        <div style={{ width: 36 }} />
      </div>
      <div style={S.panelBody}>{children}</div>
    </div>
  )
}
function OptionsMenu({ onClose, onGuide, onProfile }) {
  return (
    <PanelShell title="Menu" onClose={onClose}>
      <MenuItem icon={<UserCircle size={19} color="#8A6300" />} label="Profile" sub="Your name and contact" onClick={onProfile} />
      <MenuItem icon={<BookOpen size={19} color="#8A6300" />} label="User guide" sub="How to use EazyMoney" onClick={onGuide} />
    </PanelShell>
  )
}
function MenuItem({ icon, label, sub, onClick }) {
  return (
    <button style={S.menuItem} onClick={onClick}>
      <div style={S.menuItemIcon}>{icon}</div>
      <div style={{ flex: 1, textAlign: 'left' }}>
        <div style={S.rowTitle}>{label}</div>
        <div style={S.rowSub}>{sub}</div>
      </div>
      <ChevronRight size={18} color="#B8B2A3" />
    </button>
  )
}
function ProfilePanel({ profile, onSave, onBack, onClose }) {
  const [name, setName] = useState(profile?.name || '')
  const [phone, setPhone] = useState(profile?.phone || '')
  const [saved, setSaved] = useState(false)
  const handleSave = () => { onSave({ name, phone }); setSaved(true); setTimeout(() => setSaved(false), 1500) }
  return (
    <PanelShell title="Profile" onBack={onBack} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 22 }}>
        <div style={S.avatarLg}>{(name.trim().charAt(0) || '?').toUpperCase()}</div>
      </div>
      <Field label="Name"><input style={S.input} value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></Field>
      <Field label="Phone"><input style={S.input} value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone number" inputMode="tel" /></Field>
      <button style={S.primaryBtn} onClick={handleSave}><Check size={17} /><span style={{ marginLeft: 6 }}>{saved ? 'Saved ✓' : 'Save profile'}</span></button>
    </PanelShell>
  )
}
function UserGuidePanel({ onBack, onClose }) {
  const sections = [
    { title: 'Adding a customer', body: 'Go to the Customers tab and tap the gold + button. Enter their name and optionally a phone number and note.' },
    { title: 'Recording a loan', body: 'Go to the Loans tab and tap +. Enter the principal, how you describe the interest (e.g. "5% monthly"), an optional interest amount added to the balance, repayment type, and due date.' },
    { title: 'Recording a payment', body: 'Open any loan and tap "Record payment." Enter the amount and date. The balance updates automatically.' },
    { title: 'Understanding status colours', body: 'Gold = due soon (within 7 days). Rust = overdue. Green = fully paid. Tan = active, no rush.' },
    { title: 'The Ledger tab', body: 'Your home screen. Shows totals and surfaces anything overdue or due soon.' },
    { title: 'Deleting records', body: 'Open a loan or customer and scroll to the delete option. A customer with loans cannot be deleted until those loans are removed.' },
    { title: 'Syncing across phones', body: 'All data is saved to the cloud in real time. Any phone that opens the app URL will see the same data. Tap the refresh icon in the top-right to manually sync.' },
  ]
  return (
    <PanelShell title="User guide" onBack={onBack} onClose={onClose}>
      {sections.map((s, i) => (
        <div key={i} style={S.guideCard}>
          <div style={S.guideTitle}>{s.title}</div>
          <div style={S.guideBody}>{s.body}</div>
        </div>
      ))}
    </PanelShell>
  )
}

// ─── Bottom nav ──────────────────────────────────────────────────────────────
function BottomNav({ tab, setTab, onAdd }) {
  const items = [
    { key: 'dashboard', label: 'Ledger', icon: LayoutGrid },
    { key: 'loans', label: 'Loans', icon: Wallet },
    { key: 'customers', label: 'Customers', icon: Users },
  ]
  return (
    <div style={S.bottomWrap}>
      <div style={S.bottomNav}>
        {items.slice(0, 2).map(it => <NavBtn key={it.key} item={it} active={tab === it.key} onClick={() => setTab(it.key)} />)}
        <button style={S.fab} onClick={onAdd}><Plus size={24} color="#FFFDF6" /></button>
        {items.slice(2).map(it => <NavBtn key={it.key} item={it} active={tab === it.key} onClick={() => setTab(it.key)} />)}
      </div>
    </div>
  )
}
function NavBtn({ item, active, onClick }) {
  const Icon = item.icon
  return (
    <button style={S.navBtn} onClick={onClick}>
      <Icon size={21} color={active ? '#8A6300' : '#9C9588'} strokeWidth={active ? 2.4 : 2} />
      <span style={{ fontSize: 10.5, color: active ? '#8A6300' : '#9C9588', fontWeight: active ? 700 : 500, marginTop: 3 }}>{item.label}</span>
    </button>
  )
}

// ─── Sheets ──────────────────────────────────────────────────────────────────
function SheetShell({ title, onClose, children }) {
  return (
    <div style={S.sheetOverlay} onClick={onClose}>
      <div style={S.sheet} onClick={e => e.stopPropagation()}>
        <div style={S.sheetHandle} />
        <div style={S.sheetHeader}>
          <div style={S.sheetTitle}>{title}</div>
          <button style={S.iconBtnGhost} onClick={onClose}><X size={18} color="#6B6354" /></button>
        </div>
        <div style={S.sheetBody}>{children}</div>
      </div>
    </div>
  )
}
function Field({ label, children }) {
  return <div style={{ marginBottom: 14 }}><div style={S.fieldLabel}>{label}</div>{children}</div>
}
function AddCustomerSheet({ onClose, onSave }) {
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [note, setNote] = useState('')
  return (
    <SheetShell title="New customer" onClose={onClose}>
      <Field label="Name *"><input style={S.input} value={name} onChange={e => setName(e.target.value)} placeholder="Full name" autoFocus /></Field>
      <Field label="Phone"><input style={S.input} value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone number" inputMode="tel" /></Field>
      <Field label="Note"><textarea style={{ ...S.input, height: 64, resize: 'none' }} value={note} onChange={e => setNote(e.target.value)} placeholder="Optional" /></Field>
      <button style={{ ...S.primaryBtn, opacity: name.trim() ? 1 : 0.45 }} disabled={!name.trim()} onClick={() => onSave({ name, phone, note })}>
        <Check size={17} /><span style={{ marginLeft: 6 }}>Save customer</span>
      </button>
    </SheetShell>
  )
}
function AddLoanSheet({ customers, presetCustomerId, onClose, onSave, onNeedCustomer }) {
  const [customerId, setCustomerId] = useState(presetCustomerId || customers[0]?.id || '')
  const [principal, setPrincipal] = useState('')
  const [interestLabel, setInterestLabel] = useState('')
  const [interestAmount, setInterestAmount] = useState('')
  const [repaymentType, setRepaymentType] = useState('lump')
  const [issuedDate, setIssuedDate] = useState(todayISO())
  const [dueDate, setDueDate] = useState('')
  const [note, setNote] = useState('')
  if (!customers.length) return (
    <SheetShell title="New loan" onClose={onClose}>
      <div style={{ color: '#6B6354', fontSize: 14, marginBottom: 14 }}>Add a customer first before recording a loan.</div>
      <button style={S.primaryBtn} onClick={onNeedCustomer}><Plus size={17} /><span style={{ marginLeft: 6 }}>Add a customer</span></button>
    </SheetShell>
  )
  return (
    <SheetShell title="New loan" onClose={onClose}>
      <Field label="Customer *">
        <select style={S.input} value={customerId} onChange={e => setCustomerId(e.target.value)}>
          {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="Principal amount *"><input style={S.input} value={principal} onChange={e => setPrincipal(e.target.value)} placeholder="0.00" inputMode="decimal" /></Field>
      <Field label="Interest description"><input style={S.input} value={interestLabel} onChange={e => setInterestLabel(e.target.value)} placeholder="e.g. 5% monthly" /></Field>
      <Field label="Interest amount ₹ (added to balance)"><input style={S.input} value={interestAmount} onChange={e => setInterestAmount(e.target.value)} placeholder="0.00" inputMode="decimal" /></Field>
      <Field label="Repayment type">
        <div style={S.segment}>
          <button style={{ ...S.segmentBtn, ...(repaymentType === 'lump' ? S.segmentBtnActive : {}) }} onClick={() => setRepaymentType('lump')}>Lump sum</button>
          <button style={{ ...S.segmentBtn, ...(repaymentType === 'installment' ? S.segmentBtnActive : {}) }} onClick={() => setRepaymentType('installment')}>Installments</button>
        </div>
      </Field>
      <Field label="Issued date"><input style={S.input} type="date" value={issuedDate} onChange={e => setIssuedDate(e.target.value)} /></Field>
      <Field label="Due date"><input style={S.input} type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></Field>
      <Field label="Note"><textarea style={{ ...S.input, height: 56, resize: 'none' }} value={note} onChange={e => setNote(e.target.value)} placeholder="Optional" /></Field>
      <button style={{ ...S.primaryBtn, opacity: customerId && Number(principal) > 0 ? 1 : 0.45 }} disabled={!customerId || !Number(principal)} onClick={() => onSave({ customerId, principal, interestLabel, interestAmount, repaymentType, issuedDate, dueDate, note })}>
        <Check size={17} /><span style={{ marginLeft: 6 }}>Save loan</span>
      </button>
    </SheetShell>
  )
}
function AddPaymentSheet({ balance, onClose, onSave }) {
  const [amount, setAmount] = useState(''); const [date, setDate] = useState(todayISO()); const [note, setNote] = useState('')
  return (
    <SheetShell title="Record payment" onClose={onClose}>
      {balance != null && <div style={{ fontSize: 13, color: '#6B6354', marginBottom: 12 }}>Balance remaining: <strong style={{ color: '#7A5800' }}>₹{fmtMoney(balance)}</strong></div>}
      <Field label="Amount received *"><input style={S.input} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" inputMode="decimal" autoFocus /></Field>
      <Field label="Date"><input style={S.input} type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
      <Field label="Note"><input style={S.input} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. installment 3, cash" /></Field>
      <button style={{ ...S.primaryBtn, opacity: Number(amount) > 0 ? 1 : 0.45 }} disabled={!Number(amount)} onClick={() => onSave(amount, date, note)}>
        <Check size={17} /><span style={{ marginLeft: 6 }}>Save payment</span>
      </button>
    </SheetShell>
  )
}

// ─── Misc ────────────────────────────────────────────────────────────────────
function EmptyState({ icon, title, body }) {
  return (
    <div style={S.empty}>
      <div style={S.emptyIcon}>{icon}</div>
      <div style={S.emptyTitle}>{title}</div>
      <div style={S.emptyBody}>{body}</div>
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const S = {
  app: { display: 'flex', justifyContent: 'center', background: '#0F0F0E', minHeight: '100vh' },
  screen: { width: '100%', maxWidth: 480, minHeight: '100vh', background: '#FAF7F2', display: 'flex', flexDirection: 'column', position: 'relative' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 16px 14px', background: '#7A5800', flexShrink: 0 },
  headerBtn: { width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.14)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  headerTitle: { fontFamily: FONT.display, fontWeight: 700, fontSize: 18, color: '#FFFDF6', letterSpacing: 0.2 },
  content: { flex: 1, padding: '18px 16px 96px', overflowY: 'auto' },
  statGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  statCard: { background: '#FFFFFF', borderRadius: 14, padding: '14px 14px 12px', position: 'relative', overflow: 'hidden', border: '1px solid #ECE7DB' },
  statBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  statLabel: { fontSize: 11.5, color: '#8C8473', marginLeft: 6 },
  statValue: { fontFamily: FONT.display, fontSize: 19, fontWeight: 700, color: '#7A5800', marginTop: 4, marginLeft: 6 },
  sectionTitle: { display: 'flex', alignItems: 'center', fontFamily: FONT.display, fontWeight: 700, fontSize: 13.5, color: '#7A5800', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 },
  rowCard: { width: '100%', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', border: '1px solid #ECE7DB', borderRadius: 14, padding: '12px 13px', marginBottom: 9, cursor: 'pointer', textAlign: 'left', fontFamily: FONT.body },
  rowTitle: { fontSize: 14.5, fontWeight: 700, color: '#2A1F00' },
  rowSub: { fontSize: 12, color: '#8C8473', marginTop: 2 },
  statusDot: { width: 9, height: 9, borderRadius: 99, flexShrink: 0 },
  statusPill: { display: 'inline-block', fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, marginTop: 4 },
  avatar: { width: 40, height: 40, borderRadius: 99, background: '#7A5800', color: '#FFFDF6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT.display, fontWeight: 700, flexShrink: 0 },
  avatarLg: { width: 56, height: 56, borderRadius: 99, background: '#7A5800', color: '#FFFDF6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT.display, fontWeight: 700, fontSize: 22 },
  detailCard: { background: '#FFFFFF', border: '1px solid #ECE7DB', borderRadius: 16, padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' },
  kvGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, width: '100%', marginTop: 16, textAlign: 'left' },
  paymentRow: { display: 'flex', alignItems: 'center', background: '#FFFFFF', border: '1px solid #ECE7DB', borderRadius: 12, padding: '10px 12px', marginBottom: 8 },
  iconBtnGhost: { width: 30, height: 30, borderRadius: 8, background: '#F3E3DD', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' },
  primaryBtn: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#7A5800', color: '#FFFDF6', border: 'none', borderRadius: 13, padding: '13px 16px', fontFamily: FONT.body, fontWeight: 700, fontSize: 14.5, marginTop: 16, cursor: 'pointer' },
  dangerLink: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', background: 'none', border: 'none', color: '#A8432E', fontSize: 13, fontWeight: 600, padding: 10, cursor: 'pointer' },
  confirmBox: { background: '#F3E3DD', borderRadius: 12, padding: 14 },
  confirmCancel: { flex: 1, background: '#FFFFFF', border: '1px solid #E0C9C0', borderRadius: 10, padding: '9px 0', fontWeight: 600, fontSize: 13, color: '#3A4A42', cursor: 'pointer' },
  confirmDelete: { flex: 1, background: '#A8432E', border: 'none', borderRadius: 10, padding: '9px 0', fontWeight: 700, fontSize: 13, color: '#FFFFFF', cursor: 'pointer' },
  filterRow: { display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 12, marginBottom: 4 },
  filterChip: { flexShrink: 0, padding: '7px 13px', borderRadius: 99, border: '1px solid #E0DACB', background: '#FFFFFF', fontSize: 12.5, fontWeight: 600, color: '#6B6354', cursor: 'pointer' },
  filterChipActive: { background: '#7A5800', borderColor: '#7A5800', color: '#FFFDF6' },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '48px 20px' },
  emptyIcon: { width: 56, height: 56, borderRadius: 16, background: '#FCEFCB', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { fontFamily: FONT.display, fontWeight: 700, fontSize: 16, color: '#7A5800' },
  emptyBody: { fontSize: 13, color: '#8C8473', marginTop: 6, maxWidth: 240, lineHeight: 1.5 },
  bottomWrap: { position: 'sticky', bottom: 0, background: '#FFFFFF', borderTop: '1px solid #ECE7DB' },
  bottomNav: { display: 'flex', alignItems: 'center', justifyContent: 'space-around', padding: '8px 12px calc(8px + env(safe-area-inset-bottom))' },
  navBtn: { display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'none', border: 'none', padding: '4px 14px', cursor: 'pointer' },
  fab: { width: 52, height: 52, borderRadius: 99, background: '#E8A93B', border: '4px solid #FAF7F2', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: -28, boxShadow: '0 4px 10px rgba(122,88,0,0.3)', cursor: 'pointer' },
  sheetOverlay: { position: 'fixed', inset: 0, background: 'rgba(15,15,14,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 },
  sheet: { width: '100%', maxWidth: 480, background: '#FAF7F2', borderRadius: '20px 20px 0 0', maxHeight: '88vh', display: 'flex', flexDirection: 'column' },
  sheetHandle: { width: 36, height: 4, borderRadius: 99, background: '#E0DACB', margin: '10px auto 0' },
  sheetHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px 8px' },
  sheetTitle: { fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: '#7A5800' },
  sheetBody: { padding: '4px 18px calc(20px + env(safe-area-inset-bottom))', overflowY: 'auto' },
  fieldLabel: { fontSize: 12, fontWeight: 700, color: '#6B6354', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.3 },
  input: { width: '100%', border: '1px solid #E0DACB', background: '#FFFFFF', borderRadius: 11, padding: '11px 13px', fontSize: 14.5, color: '#2A1F00', fontFamily: FONT.body },
  segment: { display: 'flex', border: '1px solid #E0DACB', borderRadius: 11, overflow: 'hidden' },
  segmentBtn: { flex: 1, padding: '10px 0', background: '#FFFFFF', border: 'none', fontSize: 13.5, fontWeight: 600, color: '#6B6354', cursor: 'pointer' },
  segmentBtnActive: { background: '#7A5800', color: '#FFFDF6' },
  panelOverlay: { position: 'absolute', inset: 0, background: '#FAF7F2', display: 'flex', flexDirection: 'column', zIndex: 70 },
  panelHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 16px 14px', background: '#7A5800', flexShrink: 0 },
  panelBody: { flex: 1, overflowY: 'auto', padding: '18px 16px calc(24px + env(safe-area-inset-bottom))' },
  menuItem: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, background: '#FFFFFF', border: '1px solid #ECE7DB', borderRadius: 14, padding: '14px', marginBottom: 10, cursor: 'pointer', textAlign: 'left', fontFamily: FONT.body },
  menuItemIcon: { width: 38, height: 38, borderRadius: 10, background: '#FCEFCB', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  guideCard: { background: '#FFFFFF', border: '1px solid #ECE7DB', borderRadius: 14, padding: '14px 15px', marginBottom: 10 },
  guideTitle: { fontFamily: FONT.display, fontWeight: 700, fontSize: 14.5, color: '#7A5800', marginBottom: 5 },
  guideBody: { fontSize: 13, color: '#6B6354', lineHeight: 1.55 },
  toast: { position: 'fixed', bottom: 100, left: '50%', transform: 'translateX(-50%)', background: '#7A5800', color: '#FFFDF6', padding: '10px 18px', borderRadius: 99, fontSize: 13, fontWeight: 600, zIndex: 60, boxShadow: '0 4px 14px rgba(0,0,0,0.25)', whiteSpace: 'nowrap' },
  pinBtn: { aspectRatio: '1', borderRadius: 99, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
}
