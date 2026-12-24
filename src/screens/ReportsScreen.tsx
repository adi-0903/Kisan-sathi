import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { jsPDF } from 'jspdf';
import { ChevronLeft, FileDown, Lightbulb, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSyncState } from '../lib/store';
import type { CropRecord, CattleRecord, MilkLog, FinanceEntry, TaskRecord } from '../lib/models';
import { getLocalISODate, parseLocalISODate } from '../lib/date';
import { useSubscription } from '../lib/subscription';
import { PremiumModal } from '../components/PremiumModal';
import { getLogoPngBase64 } from '../lib/pdfLogo';

const PERIOD_OPTIONS = [
  { id: '7', label: '7d' },
  { id: '15', label: '15d' },
  { id: '30', label: '30d' },
  { id: '60', label: '60d' },
  { id: 'range', label: 'Custom' },
];

const CONTENT_OPTIONS = [
  { id: 'full', label: 'Full Report' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'crop', label: 'Crops' },
];

export function ReportsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isExpired } = useSubscription();
  const [showPremiumOptions, setShowPremiumOptions] = useState(false);

  const [crops] = useSyncState<CropRecord[]>('ks_crops', []);
  const [cattle] = useSyncState<CattleRecord[]>('ks_cattle', []);
  const [milkLogs] = useSyncState<MilkLog[]>('ks_milk_logs', []);
  const [finances] = useSyncState<FinanceEntry[]>('ks_finances', []);
  const [tasks] = useSyncState<TaskRecord[]>('ks_tasks', []);

  const [reportError, setReportError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'exports' | 'trends'>('exports');
  const [reportPeriodType, setReportPeriodType] = useState('30');
  const [reportStartDate, setReportStartDate] = useState(() => getLocalISODate());
  const [reportEndDate, setReportEndDate] = useState(() => getLocalISODate());
  const [reportDataType, setReportDataType] = useState('full');

  const liveYieldData = useMemo(() => {
    return crops
      .filter((c) => c.yield !== undefined && Number.isFinite(parseFloat(String(c.yield))))
      .map((c, i) => ({
        label: c.name
          ? `${c.name}${c.sown ? ` (${new Date(c.sown).getFullYear()})` : ''}`
          : `Crop ${i + 1}`,
        yourYield: parseFloat(String(c.yield)) || 0,
      }));
  }, [crops]);

  const snapshot = useMemo(() => {
    const totalIncome = (finances || [])
      .filter((f) => f?.type === 'income')
      .reduce((acc, f) => acc + (Number(f.amount) || 0), 0);
    const totalExpense = (finances || [])
      .filter((f) => f?.type === 'expense')
      .reduce((acc, f) => acc + (Number(f.amount) || 0), 0);

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    cutoff.setHours(0, 0, 0, 0);

    const milk30d = (milkLogs || []).reduce((acc, l) => {
      const d = parseLocalISODate(l?.date || '');
      if (Number.isNaN(d.getTime()) || d < cutoff) return acc;
      return acc + (Number(l?.amount) || 0);
    }, 0);

    const dairyDailyAvg = milk30d / 30;

    return {
      totalIncome,
      totalExpense,
      milk30d,
      dairyDailyAvg,
      activePlots: (crops || []).length,
    };
  }, [finances, milkLogs, crops]);

  const filterByDate = (dateString: string) => {
    if (!dateString) return true;
    const date =
      dateString.includes('-') && !dateString.includes(' ') && !dateString.includes(',')
        ? new Date(dateString.includes('T') ? dateString : `${dateString}T00:00:00`)
        : new Date(dateString);
    if (Number.isNaN(date.getTime())) return false;

    const logDateStart = new Date(date);
    logDateStart.setHours(0, 0, 0, 0);
    const now = new Date();

    if (['7', '15', '30', '60'].includes(reportPeriodType)) {
      const pastDate = new Date();
      pastDate.setDate(now.getDate() - parseInt(reportPeriodType, 10));
      pastDate.setHours(0, 0, 0, 0);
      const futureLimit = new Date();
      futureLimit.setHours(23, 59, 59, 999);
      return logDateStart >= pastDate && logDateStart <= futureLimit;
    }
    if (reportPeriodType === 'range') {
      const start = new Date(`${reportStartDate}T00:00:00`);
      const end = new Date(`${reportEndDate}T23:59:59.999`);
      return logDateStart >= start && logDateStart <= end;
    }
    return true;
  };

  const generateData = () => {
    const activity = (tasks || [])
      .filter((task) => filterByDate(task.date || getLocalISODate()))
      .map((task) => ({
        date: task.date || getLocalISODate(),
        activity: task.title,
        status: task.completed ? 'Completed' : 'Pending',
      }));

    const filteredMilkLogs = milkLogs.filter((l) => filterByDate(l.date));
    const milkProduction = cattle.map((c) => {
      const periodTotal = filteredMilkLogs
        .filter((l) => l.cattleId === c.id)
        .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      return { tag: c.id, breed: c.breed, yieldTotal: `${periodTotal.toFixed(1)} L` };
    });

    const filteredFinances = finances.filter((f) => filterByDate(f.date));
    const totalIncome = filteredFinances
      .filter((f) => f.type === 'income')
      .reduce((a, c) => a + (Number(c.amount) || 0), 0);
    const totalExpense = filteredFinances
      .filter((f) => f.type === 'expense')
      .reduce((a, c) => a + (Number(c.amount) || 0), 0);

    const cropProduction = crops
      .filter((c) => filterByDate(String(c.sown || '')))
      .map((c) => ({
        name: c.name,
        area: c.area,
        yield: c.yield ? `${String(c.yield)} t/ha` : 'N/A',
        sown: c.sown,
      }));

    return { activity, milkProduction, cropProduction, totalIncome, totalExpense };
  };

  const handleDownloadPDF = async () => {
    if (isExpired) {
      setShowPremiumOptions(true);
      return;
    }
    setReportError(null);
    if (
      reportPeriodType === 'range' &&
      parseLocalISODate(reportStartDate) > parseLocalISODate(reportEndDate)
    ) {
      setReportError('Start date must be on or before end date.');
      return;
    }
    try {
      const doc = new jsPDF();
      const data = generateData();
      const logoUrl = await getLogoPngBase64().catch(() => null);

      doc.setFillColor(0, 82, 35);
      doc.rect(0, 0, 210, 40, 'F');
      if (logoUrl) {
        doc.addImage(logoUrl, 'PNG', 14, 10, 20, 20);
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(26);
        doc.setFont('helvetica', 'bold');
        doc.text('KisanSaathi', 40, 22);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text('Farm Activity Report', 40, 31);
      } else {
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(26);
        doc.setFont('helvetica', 'bold');
        doc.text('KisanSaathi', 14, 24);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text('Farm Activity Report', 14, 33);
      }

      const currentDate = new Date().toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      doc.text(`Generated: ${currentDate}`, 130, 31);

      const periodText =
        reportPeriodType === '7'
          ? 'Last 7 Days (1 Week)'
          : reportPeriodType === 'range'
            ? `${reportStartDate} to ${reportEndDate}`
            : `Last ${reportPeriodType} Days`;

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(12);
      doc.setFont('helvetica', 'italic');
      doc.text(`Report Period: ${periodText}`, 14, 50);

      let currentY = 60;
      const drawRow = (rowText: string[], y: number, isHeader = false) => {
        doc.setTextColor(isHeader ? 0 : 75, isHeader ? 0 : 85, isHeader ? 0 : 99);
        doc.setFont('helvetica', isHeader ? 'bold' : 'normal');
        doc.text(rowText[0] ? String(rowText[0]) : '', 18, y);
        doc.text(rowText[1] ? String(rowText[1]) : '', 70, y);
        doc.text(rowText[2] ? String(rowText[2]) : '', 140, y);
      };
      const maybeAddPage = (expectedHeight: number) => {
        if (currentY + expectedHeight > 270) {
          doc.addPage();
          currentY = 20;
        }
      };

      if (reportDataType === 'full' || reportDataType === 'dairy') {
        maybeAddPage(40);
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(15);
        doc.setFont('helvetica', 'bold');
        doc.text('Dairy & Milk Production', 14, currentY);
        currentY += 8;
        doc.setFillColor(243, 244, 246);
        doc.rect(14, currentY, 182, 10, 'F');
        doc.setFontSize(10);
        drawRow(['Cattle Tag', 'Breed', 'Total Yield'], currentY + 7, true);
        currentY += 10;
        data.milkProduction.forEach((m, idx) => {
          maybeAddPage(15);
          if (idx % 2 === 0) {
            doc.setFillColor(249, 250, 251);
            doc.rect(14, currentY, 182, 10, 'F');
          }
          drawRow([String(m.tag), String(m.breed || ''), String(m.yieldTotal)], currentY + 7);
          currentY += 10;
        });
        currentY += 10;
      }

      if (reportDataType === 'full' || reportDataType === 'crop') {
        maybeAddPage(40);
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(15);
        doc.setFont('helvetica', 'bold');
        doc.text('Crop Production', 14, currentY);
        currentY += 8;
        doc.setFillColor(243, 244, 246);
        doc.rect(14, currentY, 182, 10, 'F');
        doc.setFontSize(10);
        drawRow(['Crop Name', 'Area', 'Yield (t/ha)'], currentY + 7, true);
        currentY += 10;
        data.cropProduction.forEach((c, idx) => {
          maybeAddPage(15);
          if (idx % 2 === 0) {
            doc.setFillColor(249, 250, 251);
            doc.rect(14, currentY, 182, 10, 'F');
          }
          drawRow([String(c.name || ''), String(c.area || ''), String(c.yield)], currentY + 7);
          currentY += 10;
        });
        currentY += 10;
      }

      if (reportDataType === 'full') {
        maybeAddPage(40);
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(15);
        doc.setFont('helvetica', 'bold');
        doc.text('Farm Tasks & Activities', 14, currentY);
        currentY += 8;
        doc.setFillColor(243, 244, 246);
        doc.rect(14, currentY, 182, 10, 'F');
        doc.setFontSize(10);
        drawRow(['Date', 'Activity', 'Status'], currentY + 7, true);
        currentY += 10;
        data.activity.forEach((a, idx) => {
          maybeAddPage(15);
          if (idx % 2 === 0) {
            doc.setFillColor(249, 250, 251);
            doc.rect(14, currentY, 182, 10, 'F');
          }
          drawRow([a.date, String(a.activity || '').slice(0, 32), a.status], currentY + 7);
          currentY += 10;
        });

        currentY += 10;
        maybeAddPage(30);
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Financial Summary', 14, currentY);
        currentY += 8;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(
          `Income: Rs. ${data.totalIncome.toLocaleString('en-IN')}   |   Expenses: Rs. ${data.totalExpense.toLocaleString('en-IN')}`,
          18,
          currentY
        );
      }

      doc.save('KisanSaathi_Report.pdf');
    } catch {
      setReportError('Failed to generate report PDF. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-6">
      {/* Top Header with Circular Back Button — Stitch Obsidian / Sunlit */}
      <header className="px-4 pt-5 pb-3.5 flex items-center gap-3">
        <button
          type="button"
          aria-label="Go back"
          onClick={() => { navigate(-1); }}
          className="w-11 h-11 rounded-full bg-white dark:bg-[#191D18] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-[26px] leading-tight text-[#181D18] dark:text-[#E0E4DC] truncate">
            {t('farm_reports', 'Farm Reports')}
          </h1>
          <p className="text-xs font-medium text-[#404940] dark:text-[#BFC9BD]">
            PDF exports &amp; yield trends
          </p>
        </div>
      </header>

      <main className="px-4 flex flex-col gap-4">
        {/* Segmented Tab Bar */}
        <div
          role="tablist"
          aria-label="Report views"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECEFE7] dark:bg-[#191D18] border border-[#BFC9BD]/70 dark:border-[#404940]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'exports'}
            onClick={() => { setActiveTab('exports'); }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'exports'
                ? 'bg-[#005223] text-white dark:bg-[#8ED799] dark:text-[#003916]'
                : 'text-[#404940] dark:text-[#BFC9BD]'
            }`}
          >
            Export PDF
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'trends'}
            onClick={() => { setActiveTab('trends'); }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'trends'
                ? 'bg-[#005223] text-white dark:bg-[#8ED799] dark:text-[#003916]'
                : 'text-[#404940] dark:text-[#BFC9BD]'
            }`}
          >
            Yield Trends
          </button>
        </div>

        {/* 2x2 Live Farm Snapshot Bento */}
        <section aria-label="Live Farm Snapshot" className="grid grid-cols-2 gap-3 items-stretch">
          <article className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col justify-between gap-1">
            <span className="text-[12px] font-medium text-[#404940] dark:text-[#BFC9BD]">
              Total Income
            </span>
            <span className="font-tabular text-lg font-semibold text-[#005223] dark:text-[#8ED799]">
              ₹{snapshot.totalIncome.toLocaleString('en-IN')}
            </span>
          </article>

          <article className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col justify-between gap-1">
            <span className="text-[12px] font-medium text-[#404940] dark:text-[#BFC9BD]">
              Total Expenses
            </span>
            <span className="font-tabular text-lg font-semibold text-[#835400] dark:text-[#FEB64D]">
              ₹{snapshot.totalExpense.toLocaleString('en-IN')}
            </span>
          </article>

          <article className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col justify-between gap-1">
            <span className="text-[12px] font-medium text-[#404940] dark:text-[#BFC9BD]">
              Total Milk (30d)
            </span>
            <span className="font-tabular text-lg font-semibold text-[#005223] dark:text-[#8ED799]">
              {snapshot.milk30d.toFixed(1)} L
            </span>
          </article>

          <article className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col justify-between gap-1">
            <span className="text-[12px] font-medium text-[#404940] dark:text-[#BFC9BD]">
              Active Crops
            </span>
            <span className="font-tabular text-lg font-semibold text-[#181D18] dark:text-[#E0E4DC]">
              {snapshot.activePlots} {snapshot.activePlots === 1 ? 'Plot' : 'Plots'}
            </span>
          </article>
        </section>

        {activeTab === 'exports' ? (
          <section aria-label="Generate Report" className="flex flex-col gap-4">
            <article className="rounded-xl p-5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col gap-5">
              <div>
                <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">
                  Generate Report
                </h2>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5">
                  Farm ledger &amp; seasonal yield summary
                </p>
              </div>

              {/* Report Content Selector Pills */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#181D18] dark:text-[#E0E4DC]">
                  Report Content
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {CONTENT_OPTIONS.map((opt) => {
                    const active = reportDataType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => { setReportDataType(opt.id); }}
                        className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#DCEEDC] text-[#005223] border-[#005223]/30 dark:bg-[#16341E] dark:text-[#8ED799] dark:border-[#8ED799]/40'
                            : 'bg-[#F7FAF3] dark:bg-[#141814] text-[#404940] dark:text-[#BFC9BD] border-[#BFC9BD]/80 dark:border-[#404940]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reporting Period Chips */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#181D18] dark:text-[#E0E4DC]">
                  Reporting Period
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {PERIOD_OPTIONS.map((p) => {
                    const active = reportPeriodType === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => { setReportPeriodType(p.id); }}
                        className={`min-h-[36px] px-4 rounded-full text-xs font-tabular font-semibold border transition-colors ${
                          active
                            ? 'bg-[#DCEEDC] text-[#005223] border-[#005223]/30 dark:bg-[#16341E] dark:text-[#8ED799] dark:border-[#8ED799]/40'
                            : 'bg-[#F7FAF3] dark:bg-[#141814] text-[#404940] dark:text-[#BFC9BD] border-[#BFC9BD]/80 dark:border-[#404940]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                {reportPeriodType === 'range' && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#404940] dark:text-[#BFC9BD] mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={reportStartDate}
                        onChange={(e) => { setReportStartDate(e.target.value); }}
                        className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-xs text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#404940] dark:text-[#BFC9BD] mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={reportEndDate}
                        onChange={(e) => { setReportEndDate(e.target.value); }}
                        className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-xs text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                      />
                    </div>
                  </div>
                )}
              </div>

              {reportError && (
                <div
                  role="alert"
                  className="text-xs font-semibold text-[#BA1A1A] dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3.5 py-2.5"
                >
                  {reportError}
                </div>
              )}

              <button
                type="button"
                onClick={handleDownloadPDF}
                className="w-full min-h-[48px] px-5 rounded-full bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <FileDown size={18} aria-hidden="true" />
                <span>Download PDF Report</span>
              </button>
            </article>
          </section>
        ) : (
          <section aria-label="Yield Trends">
            <article className="rounded-xl p-5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] flex items-center gap-2">
                  <TrendingUp size={20} className="text-[#005223] dark:text-[#8ED799]" />
                  <span>Seasonal Yield</span>
                </h2>
                <span className="text-xs font-tabular font-semibold text-[#835400] dark:text-[#FEB64D]">
                  Avg {snapshot.dairyDailyAvg.toFixed(1)} L/day
                </span>
              </div>

              <div className="h-56">
                {liveYieldData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                    <AreaChart data={liveYieldData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorYield" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8ED799" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#8ED799" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#404940" opacity={0.35} />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#BFC9BD' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#BFC9BD' }} unit="t/ha" />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #404940',
                          backgroundColor: '#191D18',
                          color: '#E0E4DC',
                        }}
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                      <Area
                        type="monotone"
                        name="Your Yield"
                        dataKey="yourYield"
                        stroke="#8ED799"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#colorYield)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center border border-dashed border-[#BFC9BD] dark:border-[#404940] rounded-xl bg-[#F1F5ED] dark:bg-[#141814] px-4 text-center">
                    <TrendingUp size={28} className="text-[#404940] dark:text-[#BFC9BD] mb-2" />
                    <p className="text-sm font-medium text-[#404940] dark:text-[#BFC9BD]">
                      Record crop yields in Crop Diary to see trends
                    </p>
                  </div>
                )}
              </div>

              {liveYieldData.length > 0 && (
                <div className="divide-y divide-[#BFC9BD]/50 dark:divide-[#404940]">
                  {liveYieldData.map((row, idx) => (
                    <div key={`${row.label}-${idx}`} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="text-[#181D18] dark:text-[#E0E4DC] truncate pr-3">{row.label}</span>
                      <span className="font-tabular font-semibold text-[#005223] dark:text-[#8ED799] whitespace-nowrap">
                        {row.yourYield} t/ha
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>
        )}

        {/* KCC Renewal Tip Card */}
        <aside
          aria-label="KCC Loan Tip"
          className="rounded-xl p-3.5 bg-[#FEB64D]/12 dark:bg-[#3A280A]/45 border border-[#C4841D]/30 flex items-start gap-3"
        >
          <span className="w-9 h-9 rounded-lg bg-[#FEB64D]/25 dark:bg-[#FEB64D]/20 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center shrink-0">
            <Lightbulb size={18} />
          </span>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[#835400] dark:text-[#FEB64D] block">
              KCC Renewal Tip
            </span>
            <p className="text-xs text-[#4F3500] dark:text-[#E0E4DC] leading-relaxed mt-0.5">
              Share generated PDF reports directly with your local bank branch for agricultural loan renewals.
            </p>
          </div>
        </aside>
      </main>

      <PremiumModal
        isOpen={showPremiumOptions}
        onClose={() => { setShowPremiumOptions(false); }}
        message="Your 30-day free trial has expired. Upgrade to download detailed reports."
      />
    </div>
  );
}
