import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { jsPDF } from 'jspdf';
import { ScreenHeader } from '../components/ScreenHeader';
import { FileText, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import { getLocalISODate, parseLocalISODate } from '../lib/date';
import { ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip, Legend, AreaChart, Area } from 'recharts';
import { useSubscription } from '../lib/subscription';
import { PremiumModal } from '../components/PremiumModal';
import { getLogoPngBase64 } from '../lib/pdfLogo';

export function ReportsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isExpired } = useSubscription();
  const [showPremiumOptions, setShowPremiumOptions] = useState(false);
  const [crops] = useSyncState<any[]>('ks_crops', []);
  const [cattle] = useSyncState<any[]>('ks_cattle', []);
  const [milkLogs] = useSyncState<any[]>('ks_milk_logs', []);
  const [finances] = useSyncState<any[]>('ks_finances', []);
  const [reportError, setReportError] = useState<string | null>(null);

  const liveYieldData = useMemo(() => {
    return (crops || [])
      .filter((c) => c.yield && Number.isFinite(parseFloat(c.yield)))
      .map((c, i) => ({
        label: c.name ? `${c.name}${c.sown ? ` (${new Date(c.sown).getFullYear()})` : ''}` : `Crop ${i + 1}`,
        yourYield: parseFloat(c.yield) || 0,
      }));
  }, [crops]);

  const [tasks] = useSyncState<any[]>('ks_tasks', []);
  const [activeTab, setActiveTab] = useState<'exports' | 'trends'>('exports');

  // Export filters
  const [reportPeriodType, setReportPeriodType] = useState('30');
  const [reportStartDate, setReportStartDate] = useState(() => getLocalISODate());
  const [reportEndDate, setReportEndDate] = useState(() => getLocalISODate());
  const [reportDataType, setReportDataType] = useState('full');

  const filterByDate = (dateString: string) => {
    if (!dateString) return true;
    
    let date: Date;
    if (dateString.includes('-') && !dateString.includes(' ') && !dateString.includes(',')) {
      // It looks like a YYYY-MM-DD format
      date = new Date(dateString.includes('T') ? dateString : `${dateString}T00:00:00`);
    } else {
      // It is a localized format like "Jun 24, 2026"
      date = new Date(dateString);
    }

    if (isNaN(date.getTime())) return false;

    // Normalize log date to start of day
    const logDateStart = new Date(date);
    logDateStart.setHours(0, 0, 0, 0);

    const now = new Date();
    
    if (['7', '15', '30', '60'].includes(reportPeriodType)) {
      const daysToSubtract = parseInt(reportPeriodType, 10);
      const pastDate = new Date();
      pastDate.setDate(now.getDate() - daysToSubtract);
      pastDate.setHours(0, 0, 0, 0); // start of pastDate in local timezone
      
      const futureLimit = new Date();
      futureLimit.setHours(23, 59, 59, 999); // end of today
      
      return logDateStart >= pastDate && logDateStart <= futureLimit;
    } else if (reportPeriodType === 'single') {
      const start = new Date(`${reportStartDate}T00:00:00`);
      const end = new Date(`${reportStartDate}T23:59:59.999`);
      return logDateStart >= start && logDateStart <= end;
    } else if (reportPeriodType === 'range') {
      const start = new Date(`${reportStartDate}T00:00:00`);
      const end = new Date(`${reportEndDate}T23:59:59.999`);
      return logDateStart >= start && logDateStart <= end;
    }
    return true;
  };

  const generateData = () => {
    // Convert tasks into activity
    const activity = (tasks || []).filter(t => filterByDate(t.date || new Date().toISOString().split('T')[0])).map(task => ({
      date: task.date || new Date().toISOString().split('T')[0],
      activity: task.title,
      status: task.completed ? 'Completed' : 'Pending'
    }));

    const filteredMilkLogs = (milkLogs || []).filter((l: any) => filterByDate(l.date));

    const milkProduction = cattle?.map(c => {
      const cowLogs = filteredMilkLogs.filter((l: any) => l.cattleId === c.id);
      const periodTotal = cowLogs.reduce((acc: number, curr: any) => acc + (Number(curr.amount) || 0), 0);

      return {
        tag: c.id,
        breed: c.breed,
        yieldTotal: `${periodTotal.toFixed(1)} L`
      };
    }) || [];

    const filteredFinances = (finances || []).filter((f: any) => filterByDate(f.date));
    const totalIncome = filteredFinances.filter((f: any) => f.type === 'income').reduce((a: number, c: any) => a + (Number(c.amount) || 0), 0);
    const totalExpense = filteredFinances.filter((f: any) => f.type === 'expense').reduce((a: number, c: any) => a + (Number(c.amount) || 0), 0);

    const cropProduction = crops?.filter(c => filterByDate(c.sown)).map((c: any) => ({
      name: c.name,
      area: c.area,
      yield: c.yield ? `${c.yield} t/ha` : 'N/A',
      sown: c.sown
    })) || [];

    return { activity, milkProduction, cropProduction, totalIncome, totalExpense };
  };

  const handleDownloadPDF = async () => {
    if (isExpired) {
      setShowPremiumOptions(true);
      return;
    }
    setReportError(null);
    if (reportPeriodType === 'range' && parseLocalISODate(reportStartDate) > parseLocalISODate(reportEndDate)) {
      setReportError('Start date must be on or before end date.');
      return;
    }
    try {
      const doc = new jsPDF();
      const data = generateData();
      const logoUrl = await getLogoPngBase64().catch(() => null);

    // Header section
    doc.setFillColor(22, 163, 74); // primary green color
    doc.rect(0, 0, 210, 40, 'F');
    
    if (logoUrl) {
      doc.addImage(logoUrl, 'PNG', 14, 10, 20, 20);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(28);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi', 40, 22);
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      doc.text('Farm Activity Report', 40, 31);
    } else {
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(28);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi', 14, 25);
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      doc.text('Farm Activity Report', 14, 34);
    }
    
    const currentDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    doc.text(`Generated: ${currentDate}`, 130, 31);
    
    let periodText = `Last ${reportPeriodType} Days`;
    if (reportPeriodType === '7') periodText = 'Last 7 Days (1 Week)';
    else if (reportPeriodType === 'single') periodText = reportStartDate;
    else if (reportPeriodType === 'range') periodText = `${reportStartDate} to ${reportEndDate}`;
    
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'italic');
    doc.text(`Report Period: ${periodText}`, 14, 50);

    let currentY = 60;

    // Helper to draw a modern row
    const drawRow = (rowText: string[], y: number, isHeader: boolean = false) => {
      doc.setTextColor(isHeader ? 0 : 75, isHeader ? 0 : 85, isHeader ? 0 : 99);
      doc.setFont('helvetica', isHeader ? 'bold' : 'normal');
      doc.text(rowText[0] ? rowText[0].toString() : '', 18, y);
      doc.text(rowText[1] ? rowText[1].toString() : '', 70, y);
      doc.text(rowText[2] ? rowText[2].toString() : '', 140, y);
    };

    const maybeAddPage = (expectedHeight: number) => {
        if (currentY + expectedHeight > 270) {
            doc.addPage();
            currentY = 20;
        }
    };

    if (reportDataType === 'full' || reportDataType === 'dairy') {
      maybeAddPage(40);
      // Milk Production Table
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(16);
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
        drawRow([m.tag, m.breed, m.yieldTotal], currentY + 7);
        currentY += 10;
      });

      currentY += 10;
    }

    if (reportDataType === 'full' || reportDataType === 'crop') {
      maybeAddPage(40);
      // Crop Production Table
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(16);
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
        drawRow([c.name, c.area, c.yield], currentY + 7);
        currentY += 10;
      });

      currentY += 10;
    }

    if (reportDataType === 'full') {
      maybeAddPage(40);
      // Activities Table
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(16);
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
      doc.text(`Income: Rs. ${data.totalIncome.toLocaleString('en-IN')}   |   Expenses: Rs. ${data.totalExpense.toLocaleString('en-IN')}`, 18, currentY);
    }

    doc.save('KisanSaathi_Report.pdf');
    } catch {
      setReportError('Failed to generate report PDF. Please try again.');
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410]">
      <div className="sticky top-0 z-30 bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('farm_reports', 'Farm Reports')}
          subtitle="PDF exports & yield trends"
          onBack={() => navigate(-1)}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
        />

        <div className="px-4 pb-3">
          <div role="tablist" aria-label="Report tabs" className="grid grid-cols-2 gap-1.5 bg-[#ECEFE7] dark:bg-[#272B26] p-1 rounded-2xl">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'exports'}
              onClick={() => setActiveTab('exports')}
              className={`min-h-[40px] text-xs font-bold rounded-xl transition-all ${
                activeTab === 'exports'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                  : 'text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              Export PDF
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'trends'}
              onClick={() => setActiveTab('trends')}
              className={`min-h-[40px] text-xs font-bold rounded-xl transition-all ${
                activeTab === 'trends'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                  : 'text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              Yield Trends
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-5 flex-1 pb-24">
        {activeTab === 'exports' ? (
          <>
            <div className="bg-[#FFFFFF] dark:bg-[#1C211C] p-5 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940]">
              <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC] mb-1">Generate Report</h2>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mb-5">
                Download aggregated farm activity, expenses, and dairy production data.
              </p>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">Report Content</label>
                  <select
                    value={reportDataType}
                    onChange={(e) => setReportDataType(e.target.value)}
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-[#181D18] dark:text-[#E0E4DC]"
                  >
                    <option value="full">Full Report (All Data)</option>
                    <option value="dairy">Dairy / Milk Report</option>
                    <option value="crop">Crop Report</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">Reporting Period</label>
                  <select
                    value={reportPeriodType}
                    onChange={(e) => setReportPeriodType(e.target.value)}
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-[#181D18] dark:text-[#E0E4DC]"
                  >
                    <option value="7">1 Week</option>
                    <option value="15">15 Days</option>
                    <option value="30">30 Days</option>
                    <option value="60">60 Days</option>
                    <option value="single">Single Date</option>
                    <option value="range">Date Range</option>
                  </select>
                </div>

                {reportPeriodType === 'single' && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">Select Date</label>
                    <input
                      type="date"
                      value={reportStartDate}
                      onChange={(e) => setReportStartDate(e.target.value)}
                      className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                    />
                  </div>
                )}

                {reportPeriodType === 'range' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">Start Date</label>
                      <input
                        type="date"
                        value={reportStartDate}
                        onChange={(e) => setReportStartDate(e.target.value)}
                        className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">End Date</label>
                      <input
                        type="date"
                        value={reportEndDate}
                        onChange={(e) => setReportEndDate(e.target.value)}
                        className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                      />
                    </div>
                  </div>
                )}

                {reportError && (
                  <div role="alert" className="text-xs font-semibold text-[#BA1A1A] dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3.5 py-2.5">
                    {reportError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-xl shadow-sm active:scale-[0.98] transition-all text-sm font-bold"
                >
                  <FileText size={18} aria-hidden="true" />
                  <span>Download PDF Report</span>
                </button>
              </div>
            </div>

            <div className="bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 p-4 rounded-2xl border border-[#C4841D]/30 text-xs text-[#835400] dark:text-[#FEB64D]">
              <strong>KCC Tip:</strong> Share generated PDF reports directly with your local bank branch for agricultural loan renewals.
            </div>
          </>
        ) : (
          <div className="bg-[#FFFFFF] dark:bg-[#1C211C] p-5 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940]">
            <div className="flex items-center gap-2 mb-5 text-[#181D18] dark:text-[#E0E4DC]">
              <TrendingUp size={22} className="text-[#005223] dark:text-[#8ED799]" aria-hidden="true" />
              <h2 className="font-display text-lg">Recorded Crop Yields</h2>
            </div>

            <div className="h-64 mb-5">
              {liveYieldData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                  <AreaChart data={liveYieldData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorYield" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#005223" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#005223" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#BFC9BD" opacity={0.4} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} unit="t/ha" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #BFC9BD',
                        backgroundColor: 'var(--color-surface-card)',
                        color: 'var(--color-text)',
                      }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                    <Area type="monotone" name="Your Yield" dataKey="yourYield" stroke="#005223" strokeWidth={3} fillOpacity={1} fill="url(#colorYield)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center border-2 border-dashed border-[#BFC9BD] dark:border-[#404940] rounded-2xl bg-[#F1F5ED] dark:bg-[#181D18]">
                  <TrendingUp size={32} className="text-[#404940] dark:text-[#BFC9BD] mb-2" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#404940] dark:text-[#BFC9BD]">Record crop yields to see trends</p>
                </div>
              )}
            </div>

            {liveYieldData.length > 0 && (
              <div className="bg-[#236B38]/10 dark:bg-[#8ED799]/10 p-4 rounded-xl border border-[#005223]/20 dark:border-[#8ED799]/25">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#005223] dark:text-[#8ED799] mb-1">Yield Insights</h4>
                <p className="text-xs text-[#181D18] dark:text-[#E0E4DC] leading-relaxed">
                  Continue adding harvest records in Crop Diary to track seasonal yield improvements.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <PremiumModal isOpen={showPremiumOptions} onClose={() => setShowPremiumOptions(false)} message="Your 30-day free trial has expired. Upgrade to download detailed reports." />
    </div>
  );
}
