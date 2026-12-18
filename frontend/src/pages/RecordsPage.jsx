import { createPortal } from 'react-dom';
import './RecordDialog.css';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Plus,
  Download,
  Search,
  Edit3,
  Trash2,
  X,
  Check,
  Calendar,
  ArrowUpDown,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Landmark,
  FileSpreadsheet,
  UploadCloud,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Layers,
  Tag,
  Receipt,
} from 'lucide-react';
import { usePageTitle } from '../lib/hooks';
import {
  ingestStatementAPI,
  saveCategoryFeedbackAPI,
  saveFinancialMonthAPI,
  commitStatement,
  deleteFinancialMonthAPI,
} from '../api';

const defaultMonth = () => {
  const now = new Date();
  return {
    month: now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'),
    activeIncome: '',
    passiveIncome: '',
    creditScore: '',
    loansOutstanding: '',
    emiMonthly: '',
    miscellaneousCharges: '',
    moneySpent: '',
  };
};

const CATEGORY_OPTIONS = [
  { value: 'active_income', label: 'Active Income', color: 'var(--success)', type: 'credit' },
  { value: 'passive_income', label: 'Passive Income', color: 'var(--chart-blue)', type: 'credit' },
  { value: 'money_spent', label: 'Living Expense', color: 'var(--danger)', type: 'debit' },
  { value: 'emi_monthly', label: 'Loan payment', color: 'var(--warn)', type: 'debit' },
  { value: 'miscellaneous_charges', label: 'Misc Charges', color: 'var(--text-secondary)', type: 'debit' },
  { value: 'investment', label: 'Investment / SIP', color: 'var(--chart-blue)', type: 'neutral' },
];

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function currency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatMonthLabel(monthValue) {
  if (!monthValue) return 'Unknown';
  const [year, month] = monthValue.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

export default function RecordsPage({
  months = [],
  setMonths,
  backendOnline,
  user,
}) {
  const signedIn = Boolean(user && !user.isDemo && localStorage.getItem('fintwinai:token') && localStorage.getItem('fintwinai:token') !== 'demo-token');
  usePageTitle('Financial records - FinTwinAI');
  const location = useLocation();
  // Manual add/edit modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [monthForm, setMonthForm] = useState(defaultMonth);
  const [filterQuery, setFilterQuery] = useState('');
  const [sortField, setSortField] = useState('month');
  const [sortAsc, setSortAsc] = useState(false);

  // Statement Ingestion State
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const duplicateMonth = !editingId && months.some((row) => row.month === monthForm.month);
  const [uploadSuccess, setUploadSuccess] = useState(null);
  const fileInputRef = useRef(null);
  const statementDropzoneRef = useRef(null);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('upload') !== '1') return;
    statementDropzoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    statementDropzoneRef.current?.focus();
  }, [location.search]);

  // Password Unlock Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);
  const [statementPassword, setStatementPassword] = useState('');
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [passwordBankHint, setPasswordBankHint] = useState('');
  const [passwordErrorMessage, setPasswordErrorMessage] = useState('');
  const [unlockKey, setUnlockKey] = useState(null);
  useEffect(() => {
    setUnlockKey(null);
    setShowPasswordModal(false);
    setPendingFile(null);
  }, [user?.id, user?.email]);
  useEffect(() => {
    if (!showPasswordModal) {
      setStatementPassword('');
      setShowPasswordText(false);
    }
  }, [showPasswordModal]);

  // Interactive Review Sheet State
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [ingestData, setIngestData] = useState(null);
  const [reviewMonths, setReviewMonths] = useState([]);
  const [reviewTransactions, setReviewTransactions] = useState([]);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewCatFilter, setReviewCatFilter] = useState('all');

  // "View Transactions" Slide-out Drawer State
  const [drawerMonth, setDrawerMonth] = useState(null);
  const [drawerSearch, setDrawerSearch] = useState('');
  const [drawerCatFilter, setDrawerCatFilter] = useState('all');

  // Keyboard accessibility
  useEffect(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const trigger = document.activeElement;
    const controls = () => Array.from(dialog?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]') || []).filter(el => el.getClientRects().length);
    const background = document.querySelectorAll('.main-app-shell > :is(header,main):not([inert])');
    if (dialog) {
      controls()[0]?.focus();
      background.forEach(el => el.setAttribute('inert', ''));
    }
    const handleKeyDown = (e) => {
      if (dialog && e.key === 'Tab') {
        const items = controls(), first = items[0], last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
      if (e.key === 'Escape' && !savingRef.current) {
        if (drawerMonth) setDrawerMonth(null);
        else if (showReviewModal) setShowReviewModal(false);
        else if (showPasswordModal) setShowPasswordModal(false);
        else if (showAddModal) setShowAddModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (dialog) {
        background.forEach(el => el.removeAttribute('inert'));
        trigger?.focus({ preventScroll: true });
      }
    };
  }, [drawerMonth, showReviewModal, showPasswordModal, showAddModal]);

  // Form calculations
  const formIncome = toNumber(monthForm.activeIncome) + toNumber(monthForm.passiveIncome);
  const formOutflow =
    toNumber(monthForm.moneySpent) +
    toNumber(monthForm.emiMonthly) +
    toNumber(monthForm.miscellaneousCharges);
  const formSavings = formIncome - formOutflow;
  const formSavingsRate = formIncome > 0 ? ((formSavings / formIncome) * 100).toFixed(1) : 0;

  // Aggregate statistics across recorded ledger
  const stats = useMemo(() => {
    if (!months.length) return { avgIncome: 0, avgOutflow: 0, avgSavings: 0, avgRate: 0 };
    let totalInc = 0;
    let totalOut = 0;
    months.forEach((m) => {
      const inc = toNumber(m.activeIncome) + toNumber(m.passiveIncome);
      const out = toNumber(m.moneySpent) + toNumber(m.emiMonthly) + toNumber(m.miscellaneousCharges);
      totalInc += inc;
      totalOut += out;
    });
    const avgIncome = totalInc / months.length;
    const avgOutflow = totalOut / months.length;
    const avgSavings = avgIncome - avgOutflow;
    const avgRate = avgIncome > 0 ? (avgSavings / avgIncome) * 100 : 0;
    return { avgIncome, avgOutflow, avgSavings, avgRate };
  }, [months]);



  // -------------------------------------------------------------
  // Ingestion Processing Logic
  // -------------------------------------------------------------
  const processIngestionResult = (result) => {
    if (!result) return;

    if (result.status === 'password_required') {
      setPasswordBankHint(result.bank_detected || result.hint || 'Encrypted PDF');
      setPasswordErrorMessage('');
      setShowPasswordModal(true);
      return;
    }

    if (result.status === 'invalid_password') {
      setPasswordErrorMessage(result.message || 'Incorrect statement password. Please try again.');
      setShowPasswordModal(true);
      return;
    }

    if (result.status === 'error') {
      setUploadError(result.message || 'Failed to parse uploaded statement.');
      return;
    }

    // Success: prepare review sheet
    setShowPasswordModal(false);
    setStatementPassword('');
    setPendingFile(null);
    setIngestData(result);

    const txns = result.transactions || [];
    setReviewTransactions(txns);

    setSaveError('');
    setReviewSearch('');
    setReviewCatFilter('all');
    const initialMonths = (result.monthly_aggregates || []).map((m) => {
      const existing = months.find((em) => em.month === m.month);
      return {
        ...m,
        existingRecord: existing || null,
        // Conflict strategy: 'overwrite' | 'add' | 'keep_existing'
        conflictStrategy: existing ? 'overwrite' : 'add',
        creditScore: existing?.creditScore || '',
        loansOutstanding: existing?.loansOutstanding ?? '',
      };
    });

    setReviewMonths(initialMonths);
    setShowReviewModal(true);
    setUploadSuccess(`Parsed ${txns.length} transactions from ${result.bank_detected || 'statement'}.`);
    setTimeout(() => setUploadSuccess(null), 6000);
  };

  const statementType = (file) => file.name.split('.').pop().toLowerCase();
  const handleFileUpload = async (file) => {
    if (!file || isUploading) return;
    setIsUploading(true);
    setUploadError(null);
    setPendingFile(file);

    try {
      const cached = unlockKey?.type === statementType(file) ? unlockKey.password : null;
      const result = await ingestStatementAPI(file, cached);
      if (cached && result.status === 'invalid_password') {
        setUnlockKey(null);
        processIngestionResult({ ...result, status: 'password_required' });
        return;
      }
      processIngestionResult(result);
    } catch (err) {
      setUploadError(err.message || 'Error processing statement.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileUpload(e.target.files[0]);
      e.target.value = '';
    }
  };

  const handleUnlockPassword = async (e) => {
    e.preventDefault();
    if (!pendingFile || isUploading) return;
    const password = e.currentTarget.elements.namedItem('statement-password-input').value;
    setIsUploading(true);
    setPasswordErrorMessage('');
    try {
      const result = await ingestStatementAPI(pendingFile, password);
      if (result.status === 'success') {
        setUnlockKey({ type: statementType(pendingFile), password });
      }
      processIngestionResult(result);
    } catch (err) {
      setPasswordErrorMessage(err.message || 'Failed to decrypt statement.');
    } finally {
      setIsUploading(false);
    }
  };

  // -------------------------------------------------------------
  // Review Sheet Choose category & Aggregation Recalculation
  // -------------------------------------------------------------
  const handleCategoryChange = (txnIndex, newCategory) => {
    setReviewTransactions((prevTxns) => {
      const updated = [...prevTxns];
      const target = { ...updated[txnIndex] };
      const catMeta = CATEGORY_OPTIONS.find((c) => c.value === newCategory);
      target.category = newCategory;
      target.subcategory = catMeta?.label || 'Manual Override';
      target.method = 'manual';
      updated[txnIndex] = target;

      // Automatically register user category correction into adaptive memory
      const narration = target.narration || target.description || '';
      const cleanNarration = narration.replace(/^(UPI\/|ACH\/|NEFT\/|POS\/|NACH\/)/i, '');
      const merchantKey = cleanNarration.split('/')[0].trim();
      if (merchantKey && merchantKey.length >= 3) {
        saveCategoryFeedbackAPI(merchantKey, newCategory, catMeta?.label).catch((err) =>
          console.warn('Could not register adaptive category feedback:', err),
        );
      }

      // Re-aggregate monthly totals dynamically
      setReviewMonths((prevMonths) =>
        prevMonths.map((m) => {
          const monthTxns = updated.filter((t) => t.month === m.month);
          let activeInc = 0;
          let passiveInc = 0;
          let spent = 0;
          let emi = 0;
          let misc = 0;
          let invest = 0;

          monthTxns.forEach((t) => {
            const amt = Number(t.amount) || 0;
            if (t.category === 'active_income') activeInc += amt;
            else if (t.category === 'passive_income') passiveInc += amt;
            else if (t.category === 'emi_monthly') emi += amt;
            else if (t.category === 'miscellaneous_charges') misc += amt;
            else if (t.category === 'investment') invest += amt;
            else spent += amt;
          });

          const totalInc = activeInc + passiveInc;
          const totalOut = spent + emi + misc;
          return {
            ...m,
            active_income: activeInc,
            passive_income: passiveInc,
            money_spent: spent,
            emi_monthly: emi,
            miscellaneous_charges: misc,
            investment: invest,
            total_income: totalInc,
            total_outflow: totalOut,
            net_savings: totalInc - totalOut,
            transactions: monthTxns,
          };
        }),
      );

      return updated;
    });
  };

  // -------------------------------------------------------------
  // Commit Months to Digital Twin Ledger
  // -------------------------------------------------------------
  const persist = async (request, message) => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await request();
      return true;
    } catch (error) {
      setSaveError(message + error.message);
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const selected = reviewMonths.filter((row) => row.conflictStrategy !== 'keep_existing');
  const handleCommitReview = async () => {
    if (!selected.length) {
      setSaveError('No months selected for import.');
      return;
    }
    if (selected.some((row) => (row.creditScore !== '' && (!Number.isInteger(Number(row.creditScore)) ||
        Number(row.creditScore) < 300 || Number(row.creditScore) > 900)) || Number(row.loansOutstanding) < 0)) {
      setSaveError('Enter a credit score from 300 to 900 or leave it blank. Loans cannot be negative.');
      return;
    }
    let merged = [...months];

    reviewMonths.forEach((rm) => {
      const monthTxns = reviewTransactions.filter((t) => t.month === rm.month);
      const existing = merged.find((m) => m.month === rm.month);

      if (!existing) {
        // New month record
        merged.push({
          id: `${rm.month}-${Date.now()}`,
          month: rm.month,
          activeIncome: rm.active_income,
          passiveIncome: rm.passive_income,
          moneySpent: rm.money_spent,
          emiMonthly: rm.emi_monthly,
          miscellaneousCharges: rm.miscellaneous_charges,
          creditScore: toNumber(rm.creditScore),
          loansOutstanding: toNumber(rm.loansOutstanding),
          transactions: monthTxns,
        });
      } else {
        // Overlapping month: apply chosen conflict resolution
        if (rm.conflictStrategy === 'keep_existing') {
          // Keep existing as is
          return;
        } else if (rm.conflictStrategy === 'add') {
          // Additive merge
          const combinedTxns = [...(existing.transactions || []), ...monthTxns];
          merged = merged.map((m) =>
            m.month === rm.month
              ? {
                  ...m,
                  activeIncome: toNumber(m.activeIncome) + rm.active_income,
                  passiveIncome: toNumber(m.passiveIncome) + rm.passive_income,
                  moneySpent: toNumber(m.moneySpent) + rm.money_spent,
                  emiMonthly: toNumber(m.emiMonthly) + rm.emi_monthly,
                  miscellaneousCharges: toNumber(m.miscellaneousCharges) + rm.miscellaneous_charges,
                  creditScore: toNumber(rm.creditScore) || m.creditScore,
                  loansOutstanding: rm.loansOutstanding === '' ? m.loansOutstanding : toNumber(rm.loansOutstanding),
                  transactions: combinedTxns,
                }
              : m,
          );
        } else {
          // Overwrite existing values with parsed bank statement
          merged = merged.map((m) =>
            m.month === rm.month
              ? {
                  ...m,
                  activeIncome: rm.active_income,
                  passiveIncome: rm.passive_income,
                  moneySpent: rm.money_spent,
                  emiMonthly: rm.emi_monthly,
                  miscellaneousCharges: rm.miscellaneous_charges,
                  creditScore: toNumber(rm.creditScore),
                  loansOutstanding: toNumber(rm.loansOutstanding),
                  transactions: monthTxns,
                }
              : m,
          );
        }
      }
    });

    if (signedIn && !await persist(
      () => commitStatement(selected.map((row) => merged.find((m) => m.month === row.month))),
      'Could not finish saving. Retry to sync the reviewed totals. '
    )) return;
    setMonths(merged.sort((a, b) => b.month.localeCompare(a.month)));

    setShowReviewModal(false);
    setUploadSuccess(`Successfully merged statement records into your Financial Twin ledger!`);
    setTimeout(() => setUploadSuccess(null), 5000);
  };

  // -------------------------------------------------------------
  // Manual Add/Edit Handlers
  // -------------------------------------------------------------
  const handleOpenAdd = () => {
    setSaveError('');
    setMonthForm(defaultMonth());
    setEditingId(null);
    setShowAddModal(true);
  };

  const handleOpenEdit = (record) => {
    setSaveError('');
    setMonthForm({
      month: record.month,
      activeIncome: record.activeIncome,
      passiveIncome: record.passiveIncome,
      creditScore: record.creditScore,
      loansOutstanding: record.loansOutstanding,
      emiMonthly: record.emiMonthly,
      miscellaneousCharges: record.miscellaneousCharges,
      moneySpent: record.moneySpent,
    });
    setEditingId(record.id || record.month);
    setShowAddModal(true);
  };

  const handleSaveMonth = async (e) => {
    e.preventDefault();
    if (duplicateMonth || savingRef.current) return;
    const existing = months.find((m) => m.month === monthForm.month);
    const entry = {
      ...monthForm,
      activeIncome: toNumber(monthForm.activeIncome),
      passiveIncome: toNumber(monthForm.passiveIncome),
      creditScore: toNumber(monthForm.creditScore),
      loansOutstanding: toNumber(monthForm.loansOutstanding),
      emiMonthly: toNumber(monthForm.emiMonthly),
      miscellaneousCharges: toNumber(monthForm.miscellaneousCharges),
      moneySpent: toNumber(monthForm.moneySpent),
      transactions: existing?.transactions || [],
      id: editingId || `${monthForm.month}-${Date.now()}`,
    };

    if (signedIn && !await persist(() => saveFinancialMonthAPI(entry), 'Record was not saved. ')) return;
    setMonths((current) => {
      const filtered = current.filter(
        (item) => (editingId ? item.id !== editingId && item.month !== entry.month : item.month !== entry.month),
      );
      return [entry, ...filtered].sort((a, b) => (a.month < b.month ? 1 : -1));
    });

    setMonthForm(defaultMonth());
    setEditingId(null);
    setShowAddModal(false);
  };

  const handleDeleteMonth = async (monthId, monthName) => {
    if (window.confirm(`Are you sure you want to remove the record for ${monthName}?`)) {
      if (signedIn) {
        try { await deleteFinancialMonthAPI(monthName); }
        catch (error) { setUploadError('Record was not deleted. ' + error.message); return; }
      }
      setMonths((current) => current.filter((m) => m.id !== monthId && m.month !== monthName));
    }
  };

  const handleExportCSV = () => {
    if (!months.length) return;
    const headers = [
      'Month',
      'Active Income',
      'Passive Income',
      'Money Spent',
      'EMI Monthly',
      'Misc Charges',
      'Loans Outstanding',
      'Credit Score',
      'Net Savings',
    ];
    const rows = months.map((m) => {
      const inc = toNumber(m.activeIncome) + toNumber(m.passiveIncome);
      const out = toNumber(m.moneySpent) + toNumber(m.emiMonthly) + toNumber(m.miscellaneousCharges);
      return [
        m.month,
        m.activeIncome,
        m.passiveIncome,
        m.moneySpent,
        m.emiMonthly,
        m.miscellaneousCharges,
        m.loansOutstanding,
        m.creditScore || '',
        Number((inc - out).toFixed(2)),
      ];
    });

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `fintwin-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleExportDrawerCSV = () => {
    if (!drawerMonth || !drawerMonth.transactions?.length) return;
    const headers = ['Date', 'Narration', 'Type', 'Amount', 'Category', 'Subcategory', 'Method'];
    const rows = drawerMonth.transactions.map((t) => [
      t.date || '',
      `"${(t.narration || t.description || '').replace(/"/g, '""')}"`,
      t.type || 'debit',
      t.amount || 0,
      t.category || '',
      t.subcategory || '',
      t.method || '',
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `fintwin-${drawerMonth.month}-transactions.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  // Filter and sort records
  const processedMonths = useMemo(() => {
    return [...months]
      .filter((m) => m.month.toLowerCase().includes(filterQuery.toLowerCase()))
      .sort((a, b) => {
        let valA = a[sortField];
        let valB = b[sortField];
        if (typeof valA === 'string') {
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return sortAsc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
      });
  }, [months, filterQuery, sortField, sortAsc]);

  // Filter transactions in review sheet
  const filteredReviewTxns = useMemo(() => {
    return reviewTransactions.filter((t) => {
      const matchSearch =
        !reviewSearch ||
        t.narration?.toLowerCase().includes(reviewSearch.toLowerCase()) ||
        t.date?.includes(reviewSearch);
      const matchCat =
        reviewCatFilter === 'all' || t.category === reviewCatFilter;
      return matchSearch && matchCat;
    });
  }, [reviewTransactions, reviewSearch, reviewCatFilter]);

  // Filter transactions in View Transactions Drawer
  const filteredDrawerTxns = useMemo(() => {
    if (!drawerMonth?.transactions) return [];
    return drawerMonth.transactions.filter((t) => {
      const matchSearch =
        !drawerSearch ||
        t.narration?.toLowerCase().includes(drawerSearch.toLowerCase()) ||
        t.date?.includes(drawerSearch);
      const matchCat =
        drawerCatFilter === 'all' || t.category === drawerCatFilter;
      return matchSearch && matchCat;
    });
  }, [drawerMonth, drawerSearch, drawerCatFilter]);

  return (
    <div className="page-container records-page">
      {/* Header Banner */}
      <div className="page-header-banner animate-in" style={{ '--delay': '0ms' }}>
        <div className="header-eyebrow">
          <FileSpreadsheet size={15} color="var(--accent)" />
          <span>Monthly records</span>
        </div>
        <div className="header-flex-row">
          <div>
            <h1 className="page-title">Financial records</h1>
            <p className="page-subtitle">
              {user?.isDemo ? 'These are example records. Use your own account for personal statements.' : 'Add one month by hand or upload a statement to update your forecasts.'}
            </p>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="primary-button add-record-btn"
              onClick={event => {
                // WebKit does not focus a button on pointer activation. Remember the dialog trigger.
                event.currentTarget.focus({ preventScroll: true });
                handleOpenAdd();
              }}
            >
              <Plus size={16} />
              <span>Add a month</span>
            </button>
            {months.length > 0 && (
              <button
                type="button"
                className="secondary-button export-btn"
                onClick={handleExportCSV}
                title="Download CSV spreadsheet"
              >
                <Download size={14} />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Notifications Alert */}
      {uploadSuccess && (
        <div className="statement-alert success animate-in">
          <CheckCircle2 size={18} />
          <span>{uploadSuccess}</span>
        </div>
      )}
      {uploadError && (
        <div className="statement-alert error animate-in">
          <AlertCircle size={18} />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Offline Backend Warning */}
      {backendOnline === false && (
        <div className="statement-alert warning animate-in" style={{ marginBottom: 'var(--m)', background: 'var(--warn-soft)', border: '1px solid var(--warn-soft)', color: 'var(--warn)', display: 'flex', alignItems: 'flex-start', gap: 'var(--control-gap)', padding: 'var(--sm) var(--m)', borderRadius: 'var(--corner)' }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 'var(--micro)' }} />
          <div>
            <strong>Statement processing is offline</strong>
            <p style={{ margin: 'var(--u) 0 0', fontSize: 'var(--small)', color: 'var(--text-secondary)' }}>
              Add a month manually, or retry the upload when the service reconnects.
            </p>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          Statement Ingestion Dropzone Card
          ───────────────────────────────────────────────────────────── */}
      <div className="statement-dropzone-wrapper animate-in" style={{ '--delay': '60ms' }}>
        {unlockKey && (
          <button type="button" className="secondary-button" onClick={() => setUnlockKey(null)}>
            Forget {unlockKey.type.toUpperCase()} password
          </button>
        )}
        <div
          ref={statementDropzoneRef}
          role="button" aria-label="Upload statement" tabIndex={0}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }}
          className={`statement-dropzone ${isDragging ? 'dragging' : ''} ${isUploading ? 'uploading' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept=".pdf,.csv,.txt,.xlsx,.xls"
            onChange={handleFileSelect}
          />

          <div className="dropzone-icon-ring">
            {isUploading ? (
              <div className="dropzone-spinner" />
            ) : (
              <UploadCloud size={30} className="dropzone-icon" />
            )}
          </div>

          <div className="dropzone-content">
            <h3 className="dropzone-title">
              {isUploading
                ? 'Reading and sorting transactions…'
                : 'Upload a statement (PDF, CSV or Excel)'}
            </h3>
            <p className="dropzone-subtitle">Choose a file or drop it here.</p>
          </div>

        </div>
        <details className="upload-help">
          <summary>Bank examples and Excel columns</summary>
            <p className="file-guide">
              For Excel (.xlsx or .xls), include Date, Description
              and either Amount with Type or separate Debit and Credit columns on each transaction sheet.
            </p>

            <div className="dropzone-badges">
              <span className="drop-badge">HDFC</span>
              <span className="drop-badge">SBI</span>
              <span className="drop-badge">ICICI</span>
              <span className="drop-badge">Axis</span>
              <span className="drop-badge">Kotak</span>
              <span className="drop-badge">PhonePe</span>
              <span className="drop-badge">Google Pay</span>
              <span className="drop-badge">Paytm</span>
            </div>
        </details>
      </div>

      {/* Aggregate Stats Bar */}
      {months.length > 0 && (
        <div className="summary-cards-grid animate-in" style={{ '--delay': '120ms' }}>
          <div className="summary-kpi-card" style={{ '--card-accent': 'var(--chart-blue)', '--card-glow': 'var(--accent-soft)' }}>
            <div className="card-top">
              <div className="card-icon-wrap">
                <Calendar size={18} />
              </div>
              <span className="card-label">Tracked History</span>
            </div>
            <div className="card-value">{months.length} {months.length === 1 ? 'Month' : 'Months'}</div>
            <div className="card-sub">Months you entered or imported</div>
          </div>

          <div className="summary-kpi-card" style={{ '--card-accent': 'var(--success)', '--card-glow': 'var(--success-soft)' }}>
            <div className="card-top">
              <div className="card-icon-wrap">
                <TrendingUp size={18} />
              </div>
              <span className="card-label">Average money received</span>
            </div>
            <div className="card-value">{currency(stats.avgIncome)}</div>
            <div className="card-sub">Salary and other income</div>
          </div>

          <div className="summary-kpi-card" style={{ '--card-accent': 'var(--danger)', '--card-glow': 'var(--warn-soft)' }}>
            <div className="card-top">
              <div className="card-icon-wrap">
                <TrendingDown size={18} />
              </div>
              <span className="card-label">Average money spent</span>
            </div>
            <div className="card-value">{currency(stats.avgOutflow)}</div>
            <div className="card-sub">Living costs, loans and fees</div>
          </div>

          <div className="summary-kpi-card" style={{ '--card-accent': 'var(--danger)', '--card-glow': 'var(--danger-soft)' }}>
            <div className="card-top">
              <div className="card-icon-wrap">
                <Landmark size={18} />
              </div>
              <span className="card-label">{stats.avgSavings < 0 ? 'Average shortfall' : 'Average money left'}</span>
            </div>
            <div className="card-value">{currency(Math.abs(stats.avgSavings))}</div>
            <div className={`card-trend-badge ${stats.avgRate >= 20 ? 'positive' : 'neutral'}`}>
              <span>{stats.avgIncome > 0 ? stats.avgRate.toFixed(1) + '% savings rate' : 'Savings rate unavailable'}</span>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          Password Unlock Modal Dialog
          ───────────────────────────────────────────────────────────── */}
      {showPasswordModal && createPortal(
        <div className="modal-backdrop" onClick={() => setShowPasswordModal(false)}>
          <div
            className="glass-modal-dialog password-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-label="Unlock statement"
            aria-modal="true"
          >
            <div className="glass-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--control-gap)' }}>
                <div className="lock-icon-aura">
                  <Lock size={18} color="var(--success)" />
                </div>
                <div>
                  <h2 className="panel-title">Unlock Bank Statement</h2>
                  <p className="panel-subtitle">This file requires a password to open.</p>
                </div>
              </div>
              <button
                type="button"
                className="glass-modal-close-btn" aria-label="Close dialog"
                onClick={() => setShowPasswordModal(false)}
                title="Close modal (Esc)"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUnlockPassword} className="glass-modal-body">
              <div className="password-hint-box">
                <ShieldCheck size={16} color="var(--chart-blue)" style={{ flexShrink: 0, marginTop: 'var(--micro)' }} />
                <div>
                  <strong>{passwordBankHint || 'Protected statement'}</strong>
                  <p style={{ margin: 'var(--u) 0 0 0', fontSize: 'var(--small)', color: 'var(--text-secondary)' }}>
                    FinTwin sends the password to its server to unlock this file. While Records is open,
                    it remembers the password in memory for uploads of the same file type.
                  </p>
                </div>
              </div>

              {passwordErrorMessage && (
                <div className="statement-alert error" style={{ margin: 'var(--sm) 0 0 0' }}>
                  <AlertCircle size={16} />
                  <span>{passwordErrorMessage}</span>
                </div>
              )}

              <div className="form-group" style={{ marginTop: 'var(--m)' }}>
                <label className="input-label" htmlFor="statement-password-input">
                  Statement Password
                </label>
                <div className="password-input-wrap">
                  <input
                    id="statement-password-input"
                    type={showPasswordText ? 'text' : 'password'}
                    className="modal-input"
                    placeholder="Enter the file password"
                    autoComplete="off"
                    value={statementPassword}
                    autoCapitalize="none"
                    spellCheck={false}
                    onChange={(e) => {
                      setStatementPassword(e.target.value);
                      setPasswordErrorMessage('');
                    }}
                    required
                    autoFocus
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPasswordText(!showPasswordText)}
                    title={showPasswordText ? 'Hide password' : 'Show password'}
                  >
                    {showPasswordText ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="modal-actions-row" style={{ marginTop: 'var(--l)' }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowPasswordModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={isUploading}
                >
                  <Unlock size={15} />
                  <span>{isUploading ? 'Decrypting...' : 'Unlock & Parse'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.querySelector('.main-app-shell') ?? document.body
      )}

      {/* ─────────────────────────────────────────────────────────────
          Interactive Review & Verification Sheet Modal
          ───────────────────────────────────────────────────────────── */}
      {showReviewModal && createPortal(
        <div className="modal-backdrop review-sheet-backdrop" onClick={() => !savingRef.current && setShowReviewModal(false)}>
          <div
            className="glass-modal-dialog review-sheet-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-label="Review imported transactions"
            aria-modal="true"
          >
            <div className="glass-modal-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s)', flexWrap: 'wrap' }}>
                  <span className="review-bank-badge">
                    {ingestData?.bank_detected || 'Bank Statement'}
                  </span>
                  <span className="review-count-badge">
                    {reviewTransactions.length} Transactions Parsed
                  </span>
                  {ingestData?.verification && (
                    <span
                      className={`balance-badge ${
                        ingestData.verification.balance_verified ? 'verified' : 'warning'
                      }`}
                      title={ingestData.verification.summary}
                    >
                      <ShieldCheck size={13} />
                      <span>
                        {ingestData.verification.balance_verified
                          ? 'Balance 100% Reconciled'
                          : `${ingestData.verification.matched_transitions}/${ingestData.verification.total_checked} Reconciled`}
                      </span>
                    </span>
                  )}
                </div>
                <h2 className="panel-title" style={{ marginTop: 'var(--compact)' }}>
                  Check your statement
                </h2>
                <p className="panel-subtitle">
                  Check the totals and categories. If a month already exists, choose which amounts to keep.
                </p>
              </div>
              <button
                type="button"
                className="glass-modal-close-btn" aria-label="Close dialog"
                onClick={() => !savingRef.current && setShowReviewModal(false)}
                title="Close review (Esc)"
              >
                <X size={18} />
              </button>
            </div>

            <div className="review-sheet-body">
              {/* Monthly Subtotals & Conflict Strategy Section */}
              <div className="review-section-title">
                <Layers size={16} color="var(--chart-blue)" />
                <span>Months found ({reviewMonths.length})</span>
              </div>

              <div className="review-months-grid">
                {reviewMonths.map((rm, idx) => (
                  <div key={rm.month} className="review-month-card">
                    <div className="review-month-header">
                      <div>
                        <span className="month-badge">{formatMonthLabel(rm.month)}</span>
                        <span className="month-raw" style={{ marginLeft: 'var(--compact)' }}>{rm.month}</span>
                      </div>
                      <span className="review-txn-badge">{rm.transaction_count} txns</span>
                    </div>

                    <div className="review-month-stats">
                      <div className="rm-stat">
                        <span className="rm-label">Income</span>
                        <span className="rm-val in">{rm.total_income > 0 ? '+' : ''}{currency(rm.total_income)}</span>
                      </div>
                      <div className="rm-stat">
                        <span className="rm-label">Living Spent</span>
                        <span className="rm-val out">{currency(-rm.money_spent || 0)}</span>
                      </div>
                      <div className="rm-stat">
                        <span className="rm-label">Loan payments</span>
                        <span className="rm-val emi">{currency(-rm.emi_monthly || 0)}</span>
                      </div>
                      <div className="rm-stat">
                        <span className="rm-label">Money left</span>
                        <span className={`rm-val ${rm.net_savings >= 0 ? 'pos' : 'neg'}`}>
                          {currency(rm.net_savings)}
                        </span>
                      </div>
                    </div>

                    {/* Conflict Resolution Selector if month already exists */}
                    {rm.existingRecord && (
                      <div className="conflict-box">
                        <div className="conflict-header">
                          <AlertCircle size={13} color="var(--warn)" />
                          <span>Record exists for {rm.month}</span>
                        </div>
                        <div className="conflict-selector">
                          <button
                            type="button"
                            className={`conflict-pill ${rm.conflictStrategy === 'overwrite' ? 'active' : ''}`}
                            onClick={() => {
                              const updated = [...reviewMonths];
                              updated[idx].conflictStrategy = 'overwrite';
                              setReviewMonths(updated);
                            }}
                          >
                            Overwrite
                          </button>
                          <button
                            type="button"
                            className={`conflict-pill ${rm.conflictStrategy === 'add' ? 'active' : ''}`}
                            onClick={() => {
                              const updated = [...reviewMonths];
                              updated[idx].conflictStrategy = 'add';
                              setReviewMonths(updated);
                            }}
                          >
                            Add / Sum
                          </button>
                          <button
                            type="button"
                            className={`conflict-pill ${rm.conflictStrategy === 'keep_existing' ? 'active' : ''}`}
                            onClick={() => {
                              const updated = [...reviewMonths];
                              updated[idx].conflictStrategy = 'keep_existing';
                              setReviewMonths(updated);
                            }}
                          >
                            Keep Existing
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Editable Credit Score & Loan Balance Inputs */}
                    <div className="review-month-inputs">
                      <div className="rm-input-wrap">
                        <label htmlFor={'review-credit-' + idx}>Credit Score</label>
                        <input
                          type="number"
                          className="rm-mini-input"
                          id={'review-credit-' + idx}
                          value={rm.creditScore}
                          onChange={(e) => {
                            const updated = [...reviewMonths];
                            updated[idx].creditScore = e.target.value;
                            setReviewMonths(updated);
                          }}
                          min="300"
                          max="900"
                        />
                      </div>
                      <div className="rm-input-wrap">
                        <label htmlFor={'review-loans-' + idx}>Outstanding Loans (₹)</label>
                        <input
                          type="number"
                          className="rm-mini-input"
                          id={'review-loans-' + idx}
                          step="0.01"
                          value={rm.loansOutstanding}
                          onChange={(e) => {
                            const updated = [...reviewMonths];
                            updated[idx].loansOutstanding = e.target.value;
                            setReviewMonths(updated);
                          }}
                          min="0"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Granular Transactions Table Section */}
              <div className="review-section-title" style={{ marginTop: 'var(--l)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s)' }}>
                  <Tag size={16} color="var(--chart-blue)" />
                  <span>Check transaction categories</span>
                </div>

                <div className="review-table-filters">
                  <div className="review-search-wrap">
                    <Search size={14} className="search-icon" />
                    <input
                      type="text"
                      className="review-search-input"
                      placeholder="Search merchant or narration..."
                      value={reviewSearch}
                      onChange={(e) => setReviewSearch(e.target.value)}
                    />
                  </div>

                  <div className="review-cat-chips">
                    <button
                      type="button"
                      className={`cat-chip ${reviewCatFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setReviewCatFilter('all')}
                    >
                      All
                    </button>
                    {CATEGORY_OPTIONS.map((cat) => (
                      <button
                        key={cat.value}
                        type="button"
                        className={`cat-chip ${reviewCatFilter === cat.value ? 'active' : ''}`}
                        onClick={() => setReviewCatFilter(cat.value)}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="review-table-container">
                <table className="review-txns-table">
                  <thead>
                    <tr>
                      <th style={{ width: '110px' }}>Date</th>
                      <th>Description</th>
                      <th style={{ width: '90px' }}>Type</th>
                      <th style={{ width: '130px', textAlign: 'right' }}>Amount</th>
                      <th style={{ width: '220px' }}>Category Override</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReviewTxns.map((t) => {
                      const actualIdx = reviewTransactions.indexOf(t);
                      return (
                        <tr key={`${t.date}-${t.narration}-${actualIdx}`}>
                          <td className="rt-date">{t.date}</td>
                          <td className="rt-desc">
                            <span className="rt-narration">{t.narration}</span>
                            {t.subcategory && (
                              <span className="rt-sub">{t.subcategory}</span>
                            )}
                          </td>
                          <td>
                            <span className={`rt-type-pill ${t.type === 'credit' ? 'credit' : 'debit'}`}>
                              {t.type === 'credit' ? 'CREDIT' : 'DEBIT'}
                            </span>
                          </td>
                          <td className={`rt-amount ${t.type === 'credit' ? 'in' : 'out'}`}>
                            {t.type === 'credit' ? '+' : '-'}{currency(t.amount)}
                          </td>
                          <td>
                            <select
                              className="rt-cat-select"
                              aria-label={`Category for ${t.narration} on ${t.date}`}
                              value={t.category || 'money_spent'}
                              onChange={(e) => handleCategoryChange(actualIdx, e.target.value)}
                            >
                              {CATEGORY_OPTIONS.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="glass-modal-footer review-sheet-footer">
              {saveError && <p role="alert">{saveError}</p>}
              <button
                type="button"
                className="secondary-button"
                onClick={() => !savingRef.current && setShowReviewModal(false)}
              >
                Discard / Cancel
              </button>
              <button
                type="button"
                className="primary-button commit-btn"
                disabled={saving || !selected.length}
                onClick={handleCommitReview}
              >
                <Check size={16} />
                <span>Commit {selected.length} Month{selected.length !== 1 ? 's' : ''} to records</span>
              </button>
            </div>
          </div>
        </div>,
        document.querySelector('.main-app-shell') ?? document.body
      )}

      {/* ─────────────────────────────────────────────────────────────
          "View Transactions" Slide-Out Drawer
          ───────────────────────────────────────────────────────────── */}
      {drawerMonth && createPortal(
        <div className="modal-backdrop drawer-backdrop" onClick={() => setDrawerMonth(null)}>
          <div
            className="transaction-drawer-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-label="Monthly transactions"
            aria-modal="true"
          >
            <div className="drawer-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s)' }}>
                  <span className="month-badge">{formatMonthLabel(drawerMonth.month)}</span>
                  <span className="drawer-count-pill">
                    {drawerMonth.transactions?.length || 0} Transactions
                  </span>
                  {drawerMonth.transactions?.length > 0 && (
                    <button
                      type="button"
                      className="sample-pill-btn"
                      style={{ padding: 'var(--micro) var(--control-gap)', fontSize: 'var(--tiny)' }}
                      onClick={handleExportDrawerCSV}
                      title="Export transactions to CSV"
                    >
                      <Download size={12} />
                      <span>Export</span>
                    </button>
                  )}
                </div>
                <h3 className="drawer-title" style={{ marginTop: 'var(--compact)' }}>
                  Transactions this month
                </h3>
              </div>
              <button
                type="button"
                className="glass-modal-close-btn" aria-label="Close dialog"
                onClick={() => setDrawerMonth(null)}
                title="Close drawer (Esc)"
              >
                <X size={18} />
              </button>
            </div>

            {/* Filter Controls */}
            <div className="drawer-filter-bar">
              <div className="drawer-search-wrap">
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  className="drawer-search-input"
                  placeholder="Filter transactions..."
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                />
              </div>

              <div className="drawer-chips-scroll">
                <button
                  type="button"
                  className={`cat-chip ${drawerCatFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setDrawerCatFilter('all')}
                >
                  All
                </button>
                {CATEGORY_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`cat-chip ${drawerCatFilter === c.value ? 'active' : ''}`}
                    onClick={() => setDrawerCatFilter(c.value)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transactions List */}
            <div className="drawer-content-body">
              {filteredDrawerTxns.length === 0 ? (
                <div className="drawer-empty-state">
                  <Receipt size={32} color="var(--text-muted)" />
                  <h4>No Transactions Recorded</h4>
                  <p>
                    No itemized transaction records are attached to this month. Upload a bank statement to populate granular transaction items.
                  </p>
                </div>
              ) : (
                <div className="drawer-txns-list">
                  {filteredDrawerTxns.map((t, i) => {
                    const catInfo = CATEGORY_OPTIONS.find((c) => c.value === t.category);
                    return (
                      <div key={`${t.date}-${i}`} className="drawer-txn-item">
                        <div className="drawer-txn-left">
                          <div
                            className="cat-indicator"
                            style={{ backgroundColor: catInfo?.color || 'var(--chart-blue)' }}
                          />
                          <div>
                            <div className="drawer-txn-narration">{t.narration}</div>
                            <div className="drawer-txn-meta">
                              <span>{t.date}</span>
                              {t.subcategory && <span>• {t.subcategory}</span>}
                              {t.method && (
                                <span className="drawer-method-badge">{t.method}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className={`drawer-txn-amount ${t.type === 'credit' ? 'in' : 'out'}`}>
                          {t.type === 'credit' ? '+' : '-'}{currency(t.amount)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="drawer-footer">
              <div className="drawer-footer-stat">
                <span>Active Income</span>
                <strong>{currency(drawerMonth.activeIncome)}</strong>
              </div>
              <div className="drawer-footer-stat">
                <span>Total Spent</span>
                <strong>{currency(drawerMonth.moneySpent)}</strong>
              </div>
              <div className="drawer-footer-stat">
                <span>Money left</span>
                <strong style={{ color: 'var(--success)' }}>
                  {currency(
                    toNumber(drawerMonth.activeIncome) +
                      toNumber(drawerMonth.passiveIncome) -
                      toNumber(drawerMonth.moneySpent) -
                      toNumber(drawerMonth.emiMonthly) -
                      toNumber(drawerMonth.miscellaneousCharges),
                  )}
                </strong>
              </div>
            </div>
          </div>
        </div>,
        document.querySelector('.main-app-shell') ?? document.body
      )}

      {/* ─────────────────────────────────────────────────────────────
          Floating Glass Modal for Add/Edit Record
          ───────────────────────────────────────────────────────────── */}
      {showAddModal && createPortal(
        <div className="modal-backdrop" onClick={() => !savingRef.current && setShowAddModal(false)}>
          <div
            className="glass-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-label="Monthly record"
            aria-modal="true"
          >
            <div className="glass-modal-header">
              <div>
                <h2 className="panel-title">
                  {editingId ? 'Edit monthly record' : 'Add a month'}
                </h2>
                <p className="panel-subtitle">
                  Enter amounts in rupees. The summary updates as you type.
                </p>
              </div>
              <button
                type="button"
                className="glass-modal-close-btn" aria-label="Close dialog"
                onClick={() => !savingRef.current && setShowAddModal(false)}
                title="Close modal (Esc)"
              >
                <X size={18} />
              </button>
            </div>

            <div className="glass-modal-body">
              {/* Live Preview Card inside Modal */}
              <div className="modal-live-preview-banner">
                <div>
                  <div className="preview-stat-label">Total Inflow</div>
                  <div className="preview-stat-val text-income">{currency(formIncome)}</div>
                </div>
                <div>
                  <div className="preview-stat-label">Money spent</div>
                  <div className="preview-stat-val text-outflow">{currency(formOutflow)}</div>
                </div>
                <div>
                  <div className="preview-stat-label">Money left</div>
                  <div className={`preview-stat-val ${formSavings >= 0 ? 'text-income' : 'text-danger'}`}>
                    {currency(formSavings)}
                  </div>
                </div>
                <div>
                  <div className="preview-stat-label">Savings Rate</div>
                  <div className="preview-stat-val text-brand">{formIncome > 0 ? formSavingsRate + '%' : 'Unavailable'}</div>
                </div>
              </div>

              <form id="record-form" onSubmit={handleSaveMonth} className="modal-form-grid">
                <h3 className="full-width">Month and income</h3>
                <p className="full-width">Use totals for just this month. Count each cost once. Enter loan payments separately from living costs. The balance is what you still owe.</p>
                <div className="form-group full-width">
                  <label className="input-label" htmlFor="month-picker">
                    Month
                  </label>
                  <div className="input-with-icon">

                    <input
                      id="month-picker" pattern="[0-9]{4}-(0[1-9]|1[0-2])" readOnly={Boolean(editingId)}
                      type="month"
                      required
                      className="modal-input"
                      value={monthForm.month}
                      aria-invalid={duplicateMonth}
                      onChange={(e) => setMonthForm({ ...monthForm, month: e.target.value })}
                    />
                    {duplicateMonth && <p role="alert">This month already exists. Edit the existing record.</p>}
                  </div>
                </div>

                <div className="form-group">
                  <label className="input-label" htmlFor="active-income">
                    Earned income (₹)
                  </label>
                  <input
                    id="active-income" step="0.01"
                    type="number"
                    min="0"
                    placeholder="e.g. 95000"
                    className="modal-input"
                    value={monthForm.activeIncome}
                    onChange={(e) => setMonthForm({ ...monthForm, activeIncome: e.target.value })}
                  />
                  <span className="input-helper">Salary or consulting income</span>
                </div>

                <div className="form-group">
                  <label className="input-label" htmlFor="passive-income">
                    Passive income (₹)
                  </label>
                  <input
                    id="passive-income" step="0.01"
                    type="number"
                    min="0"
                    placeholder="e.g. 12000"
                    className="modal-input"
                    value={monthForm.passiveIncome}
                    onChange={(e) => setMonthForm({ ...monthForm, passiveIncome: e.target.value })}
                  />
                  <span className="input-helper">Dividends, interest & rental yields</span>
                </div>

                <h3 className="full-width">Spending and payments</h3>
                <div className="form-group">
                  <label className="input-label" htmlFor="money-spent">
                    Living expenses (₹)
                  </label>
                  <input
                    id="money-spent" step="0.01"
                    type="number"
                    min="0"
                    placeholder="e.g. 32000"
                    className="modal-input"
                    value={monthForm.moneySpent}
                    onChange={(e) => setMonthForm({ ...monthForm, moneySpent: e.target.value })}
                  />
                  <span className="input-helper">Rent, groceries, utilities & dining</span>
                </div>

                <div className="form-group">
                  <label className="input-label" htmlFor="emi-monthly">
                    Loan payments (₹)
                  </label>
                  <input
                    id="emi-monthly" step="0.01"
                    type="number"
                    min="0"
                    placeholder="e.g. 28000"
                    className="modal-input"
                    value={monthForm.emiMonthly}
                    onChange={(e) => setMonthForm({ ...monthForm, emiMonthly: e.target.value })}
                  />
                  <span className="input-helper">Home loan, car loan & credit cards</span>
                </div>

                <div className="form-group">
                  <label className="input-label" htmlFor="misc-charges">
                    Fees and other charges (₹)
                  </label>
                  <input
                    id="misc-charges" step="0.01"
                    type="number"
                    min="0"
                    placeholder="e.g. 5000"
                    className="modal-input"
                    value={monthForm.miscellaneousCharges}
                    onChange={(e) =>
                      setMonthForm({ ...monthForm, miscellaneousCharges: e.target.value })
                    }
                  />
                  <span className="input-helper">Bank fees, one-off penalties & repairs</span>
                </div>

                <h3 className="full-width">Debt and credit</h3>
                <div className="form-group">
                  <label className="input-label" htmlFor="loans-outstanding">
                    Outstanding loans (₹)
                  </label>
                  <input
                    id="loans-outstanding" step="0.01"
                    type="number"
                    min="0"
                    placeholder="e.g. 1800000"
                    className="modal-input"
                    value={monthForm.loansOutstanding}
                    onChange={(e) =>
                      setMonthForm({ ...monthForm, loansOutstanding: e.target.value })
                    }
                  />
                  <span className="input-helper">Principal still owed</span>
                </div>

                <div className="form-group full-width">
                  <label className="input-label" htmlFor="credit-score">
                    Credit score (300 to 900)
                  </label>
                  <div className="credit-score-slider-wrap">
                    <input
                      id="credit-score"
                      type="range"
                      min="300"
                      max="900"
                      step="1"
                      className="modal-range" aria-valuetext={monthForm.creditScore ? String(monthForm.creditScore) : "Not entered"}
                      value={monthForm.creditScore || 300}
                      onChange={(e) => setMonthForm({ ...monthForm, creditScore: e.target.value })}
                    />
                    <div className="credit-score-readout">
                      <output htmlFor="credit-score" className="score-value">{monthForm.creditScore || 'Not entered'}</output>
                      {Boolean(monthForm.creditScore) && <button type="button" className="score-clear" onClick={() => setMonthForm({...monthForm, creditScore: ''})}>Clear</button>}
                    </div>
                  </div>
                </div>
              </form>
            </div>

            <div className="glass-modal-footer">
              {saveError && <p role="alert">{saveError}</p>}
              <button
                type="button"
                className="secondary-button"
                onClick={() => !savingRef.current && setShowAddModal(false)}
              >
                Cancel
              </button>
              <button type="submit" form="record-form" disabled={saving || duplicateMonth} className="primary-button">
                <Check size={16} />
                <span>{editingId ? 'Save changes' : 'Save month'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.querySelector('.main-app-shell') ?? document.body
      )}

      {/* ─────────────────────────────────────────────────────────────
          Main Ledger Table Container
          ───────────────────────────────────────────────────────────── */}
      <div className="ledger-table-card animate-in" style={{ '--delay': '180ms' }}>
        <div className="ledger-table-toolbar">
          <div className="search-box-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="ledger-search-input" aria-label="Filter records by month"
              placeholder="Find a month (2024-04)"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
            />
          </div>

          <div className="ledger-summary-stats">
            <span>
              Months: <strong>{months.length}</strong>
            </span>
          </div>
        </div>

        {processedMonths.length === 0 ? (
          <div className="ledger-empty-state">
            <div className="empty-icon">
              <Calendar size={32} color="var(--text-muted)" />
            </div>
            <h3>No Monthly Records Found</h3>
            <p>
              {filterQuery
                ? 'No matching month. Clear the search to see all records.'
                : 'Choose Add a month above to enter your totals. A statement is optional.'}
            </p>
            {!filterQuery && (
              <button type="button" className="primary-button" onClick={() => fileInputRef.current?.click()}>
                <UploadCloud size={14} />
                <span>Upload Statement</span>
              </button>
            )}
          </div>
        ) : (
          <div className="ledger-table-container">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th aria-sort={sortAsc ? 'ascending' : 'descending'}>
                    <button type="button" onClick={() => { setSortField('month'); setSortAsc(!sortAsc); }}>
                      <span>Month</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>Money received</th>
                  <th>Money spent</th>
                  <th>Money left</th>
                  <th>Breakdown</th>
                  <th>Transactions</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {processedMonths.map((m) => {
                  const income = toNumber(m.activeIncome) + toNumber(m.passiveIncome);
                  const outflow =
                    toNumber(m.moneySpent) +
                    toNumber(m.emiMonthly) +
                    toNumber(m.miscellaneousCharges);
                  const surplus = income - outflow;
                  const txnCount = m.transactions?.length || 0;

                  return (
                    <tr key={m.id || m.month}>
                      <td className="month-col">
                        <span className="month-badge">{formatMonthLabel(m.month)}</span>
                      </td>
                      <td data-label="Money received" className="highlight-income">{currency(income)}</td>
                      <td data-label="Money spent">{currency(outflow)}</td>
                      <td data-label={surplus < 0 ? 'Spent over income' : 'Money left'} className={`surplus-col ${surplus >= 0 ? 'pos' : 'neg'}`}>
                        {currency(surplus)}
                      </td>
                      <td>
                        <details className="month-detail">
                          <summary>Details</summary>
                          <dl>
                            <dt>Earned income</dt><dd>{currency(m.activeIncome)}</dd>
                            <dt>Other income</dt><dd>{currency(m.passiveIncome)}</dd>
                            <dt>Living costs</dt><dd>{currency(m.moneySpent)}</dd>
                            <dt>Loan payments</dt><dd>{currency(m.emiMonthly)}</dd>
                            <dt>Other charges</dt><dd>{currency(m.miscellaneousCharges)}</dd>
                            <dt>Still owed</dt><dd>{currency(m.loansOutstanding)}</dd>
                            <dt>Credit score</dt><dd>{m.creditScore || 'Not entered'}</dd>
                          </dl>
                        </details>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="view-txns-pill-btn"
                          onClick={() => {
                            setDrawerMonth(m);
                            setDrawerSearch('');
                            setDrawerCatFilter('all');
                          }}
                          title={txnCount > 0 ? 'View itemized transactions' : 'No transactions stored'}
                        >
                          <Receipt size={12} />
                          <span>{txnCount} {txnCount === 1 ? 'transaction' : 'transactions'}</span>
                        </button>
                      </td>
                      <td className="actions-col" style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: 'var(--compact)' }}>
                          <button
                            type="button"
                            className="edit-row-btn"
                            onClick={() => handleOpenEdit(m)}
                            title="Edit this record"
                          >
                            <Edit3 size={15} /> Edit
                          </button>
                          <button
                            type="button"
                            className="delete-row-btn"
                            onClick={() => handleDeleteMonth(m.id, m.month)}
                            title="Delete month record"
                          >
                            <Trash2 size={15} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
