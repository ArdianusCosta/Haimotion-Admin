import * as XLSX from 'xlsx';

export type AttendanceImportKind = 'summary_report' | 'abnormal_report' | 'daily_log';

export interface ParsedAttendanceWorkbook {
  kind: AttendanceImportKind;
  period: string;
  year: number;
  month: number;
  summaries: any[];
  dailyRecords: any[];
  detectedSheets: string[];
}

function extractPeriodFromRows(rows: any[][], fallbackPeriod?: string): { period: string; year: number; month: number } {
  for (let r = 0; r < Math.min(8, rows.length); r++) {
    const row = rows[r] || [];
    for (const cell of row) {
      const s = String(cell || '');
      // Matches "Tanggal Statistik:2026/11/01~2026/11/30" or "Tanggal Kehadiran:2026/11/01~2026/11/30"
      const m = s.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (m) {
        const year = Number(m[1]);
        const month = Number(m[2]);
        return {
          period: `${year}-${String(month).padStart(2, '0')}`,
          year,
          month,
        };
      }
    }
  }
  const fb = fallbackPeriod && /^\d{4}-\d{2}$/.test(fallbackPeriod)
    ? fallbackPeriod
    : new Date().toISOString().slice(0, 7);
  const [y, m] = fb.split('-').map(Number);
  return { period: fb, year: y, month: m };
}

function excelSerialToIsoDate(val: any): string | null {
  if (val == null || val === '') return null;
  if (typeof val === 'number' && val > 20000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const str = String(val).trim();
  // MM/DD/YYYY or DD/MM/YYYY or YYYY/MM/DD
  const ymd = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  const mdy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy) {
    const a = Number(mdy[1]);
    const b = Number(mdy[2]);
    const yyyy = mdy[3];
    // FingerPrint exports use MM/DD/YYYY when a <= 12
    const mm = a <= 12 ? String(a).padStart(2, '0') : String(b).padStart(2, '0');
    const dd = a <= 12 ? String(b).padStart(2, '0') : String(a).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export function parseAttendanceExcelBuffer(
  buffer: ArrayBuffer,
  fallbackPeriod?: string
): ParsedAttendanceWorkbook {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetNames = wb.SheetNames || [];

  // 1. Detect Format 1: Lapora_Kehadiran.xls (has "Analisa Kehadiran" or "Pengaturan Shift Kehadiran Kary")
  const analisaSheetName = sheetNames.find(n => n.toLowerCase().includes('analisa kehadiran'));
  const shiftSheetName = sheetNames.find(n => n.toLowerCase().includes('pengaturan shift'));

  if (analisaSheetName) {
    const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[analisaSheetName], { header: 1, defval: '' });
    const { period, year, month } = extractPeriodFromRows(rows, fallbackPeriod);

    // Optional shift map keyed by userId or normalized name
    const shiftByUser = new Map<string, string>();
    if (shiftSheetName) {
      const shiftRows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[shiftSheetName], { header: 1, defval: '' });
      for (let r = 4; r < shiftRows.length; r++) {
        const row = shiftRows[r] || [];
        const uid = String(row[0] ?? '').trim();
        const nama = String(row[1] ?? '').trim();
        if (!uid && !nama) continue;
        const schedule: Record<string, string> = {};
        for (let c = 3; c < Math.min(row.length, 34); c++) {
          const val = String(row[c] ?? '').trim();
          if (val) schedule[String(c - 2)] = val;
        }
        const json = JSON.stringify(schedule);
        if (uid) shiftByUser.set(`id:${uid}`, json);
        if (nama) shiftByUser.set(`name:${nama.toLowerCase()}`, json);
      }
    }

    const summaries: any[] = [];
    for (let r = 4; r < rows.length; r++) {
      const row = rows[r] || [];
      const uid = String(row[0] ?? '').trim();
      const nama = String(row[1] ?? '').trim();
      if (!nama) continue;

      const dept = String(row[2] ?? '').trim();
      const workStd = Number(row[3] || 0) || 0;
      const workAct = Number(row[4] || 0) || 0;
      const lateHrs = parseInt(String(row[5] || '0'), 10) || 0;
      const lateMins = parseInt(String(row[6] || '0'), 10) || 0;
      const earlyHrs = parseInt(String(row[7] || '0'), 10) || 0;
      const earlyMins = parseInt(String(row[8] || '0'), 10) || 0;
      const otNormal = Number(row[9] || 0) || 0;
      const otSpecial = Number(row[10] || 0) || 0;

      const daysRaw = String(row[11] ?? '').trim(); // e.g. "21/18"
      let stdDays = 22;
      let actDays = 0;
      if (daysRaw.includes('/')) {
        const [sPart, aPart] = daysRaw.split('/').map(x => parseFloat(x.trim()));
        if (!isNaN(sPart)) stdDays = sPart;
        if (!isNaN(aPart)) actDays = aPart;
      }

      const tripDays = parseInt(String(row[12] || '0'), 10) || 0;
      const absentDays = parseInt(String(row[13] || '0'), 10) || 0;
      const leaveDays = parseInt(String(row[14] || '0'), 10) || 0;
      const pctRaw = row[15] !== '' && row[15] != null ? parseFloat(String(row[15]).replace('%', '')) : NaN;
      const percentage = !isNaN(pctRaw)
        ? pctRaw
        : stdDays > 0
          ? Math.round((actDays / stdDays) * 1000) / 10
          : 0;

      const shiftSchedule =
        shiftByUser.get(`id:${uid}`) ||
        shiftByUser.get(`name:${nama.toLowerCase()}`) ||
        null;

      summaries.push({
        fingerprint_user_id: uid || null,
        employee_name: nama,
        period,
        year,
        month,
        department: dept || null,
        work_hours_standard: workStd,
        work_hours_actual: Math.round(workAct * 100) / 100,
        late_hours: lateHrs,
        late_minutes: lateMins,
        early_leave_hours: earlyHrs,
        early_leave_minutes: earlyMins,
        overtime_normal: otNormal,
        overtime_special: otSpecial,
        attendance_days_standard: stdDays,
        attendance_days_actual: actDays,
        business_trip_days: tripDays,
        absent_days: absentDays,
        leave_days: leaveDays,
        percentage,
        shift_schedule: shiftSchedule,
        status: 'Approved',
      });
    }

    return {
      kind: 'summary_report',
      period,
      year,
      month,
      summaries,
      dailyRecords: [],
      detectedSheets: sheetNames,
    };
  }

  // 2. Detect Format 2: Kehadiran Tidak Normal
  const abnormalSheetName = sheetNames.find(n => n.toLowerCase().includes('tidak normal'));
  if (abnormalSheetName) {
    const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[abnormalSheetName], { header: 1, defval: '' });
    const { period, year, month } = extractPeriodFromRows(rows, fallbackPeriod);
    const dailyRecords: any[] = [];

    for (let r = 4; r < rows.length; r++) {
      const row = rows[r] || [];
      const uid = String(row[0] ?? '').trim();
      const nama = String(row[1] ?? '').trim();
      const dept = String(row[2] ?? '').trim();
      const isoDate = excelSerialToIsoDate(row[3]);
      if (!nama || !isoDate) continue;

      const pagiIn = String(row[4] ?? '').trim();
      const pagiOut = String(row[5] ?? '').trim();
      const siangIn = String(row[6] ?? '').trim();
      const siangOut = String(row[7] ?? '').trim();
      const rawCol8 = String(row[8] ?? '').trim();
      const rawCol9 = String(row[9] ?? '').trim();
      const rawCol10 = String(row[10] ?? '').trim();
      const rawCol11 = String(row[11] ?? '').trim();

      const combinedText = `${pagiIn} ${pagiOut} ${siangIn} ${siangOut} ${rawCol8} ${rawCol9} ${rawCol10} ${rawCol11}`.toLowerCase();
      const isTidakHadir = combinedText.includes('tidak hadir') || (!pagiIn && !pagiOut && !siangIn && !siangOut);

      const lateMinutes = /^\d+$/.test(rawCol8) ? parseInt(rawCol8, 10) : 0;
      const earlyLeaveMinutes = /^\d+$/.test(rawCol9) ? parseInt(rawCol9, 10) : 0;
      const totalAbnormalMinutes = /^\d+$/.test(rawCol10) ? parseInt(rawCol10, 10) : lateMinutes + earlyLeaveMinutes;

      const timeIn = pagiIn || siangIn || null;
      const timeOut = siangOut || pagiOut || null;
      const status = isTidakHadir ? 'Absent' : lateMinutes > 0 || earlyLeaveMinutes > 0 ? 'Late' : 'Present';

      const notesParts: string[] = [];
      if (isTidakHadir) notesParts.push('Tidak hadir');
      if (lateMinutes > 0) notesParts.push(`Terlambat ${lateMinutes} menit`);
      if (earlyLeaveMinutes > 0) notesParts.push(`Pulang awal ${earlyLeaveMinutes} menit`);
      if (rawCol11) notesParts.push(rawCol11);

      dailyRecords.push({
        fingerprint_user_id: uid || null,
        employee_name: nama,
        department: dept || null,
        period,
        year,
        month,
        date: isoDate,
        time_in: timeIn,
        time_out: timeOut,
        late_minutes: lateMinutes,
        early_leave_minutes: earlyLeaveMinutes,
        total_abnormal_minutes: totalAbnormalMinutes,
        is_abnormal: true,
        source_format: 'abnormal_report',
        status,
        approval_status: 'Approved',
        notes: notesParts.join(' | ') || 'Kehadiran Tidak Normal',
      });
    }

    return {
      kind: 'abnormal_report',
      period,
      year,
      month,
      summaries: [],
      dailyRecords,
      detectedSheets: sheetNames,
    };
  }

  // 3. Format 3: Catatan Kehadiran Karyawan (stacked blocks per employee)
  const logSheetName = sheetNames.find(n => n.toLowerCase().includes('catatan kehadiran')) || sheetNames[0];
  const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[logSheetName], { header: 1, defval: '' });
  const { period, year, month } = extractPeriodFromRows(rows, fallbackPeriod);
  const dailyRecords: any[] = [];

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || [];
    const rowJoined = row.map(c => String(c ?? '')).join(' ');
    if (!rowJoined.toLowerCase().includes('user id')) continue;

    // Extract User ID, Nama, Departemen from this header row
    let uid = '';
    let nama = '';
    let dept = '';
    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] ?? '').trim();
      const lower = cell.toLowerCase();
      if (lower.includes('user id')) {
        uid = String(row[c + 1] ?? '').trim();
      } else if (lower.startsWith('nama')) {
        nama = String(row[c + 1] ?? '').trim();
      } else if (lower.includes('departemen')) {
        dept = String(row[c + 1] ?? '').trim();
      }
    }
    if (!nama) continue;

    const dayRow = rows[r + 1] || [];
    const timeRow = rows[r + 2] || [];

    for (let c = 0; c < dayRow.length; c++) {
      const dayNum = parseInt(String(dayRow[c] ?? '').trim(), 10);
      if (isNaN(dayNum) || dayNum < 1 || dayNum > 31) continue;

      const rawTimes = String(timeRow[c] ?? '').trim();
      if (!rawTimes) continue;

      const lines = rawTimes
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => /\d{1,2}:\d{2}/.test(l));

      if (lines.length === 0) continue;

      const timeIn = lines[0] || null;
      const timeOut = lines.length > 1 ? lines[lines.length - 1] : null;
      const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

      dailyRecords.push({
        fingerprint_user_id: uid || null,
        employee_name: nama,
        department: dept || null,
        period,
        year,
        month,
        date: isoDate,
        time_in: timeIn,
        time_out: timeOut,
        late_minutes: 0,
        early_leave_minutes: 0,
        total_abnormal_minutes: 0,
        is_abnormal: false,
        source_format: 'daily_log',
        status: 'Present',
        approval_status: 'Approved',
        notes: 'Catatan Kehadiran Fingerprint',
      });
    }
  }

  return {
    kind: 'daily_log',
    period,
    year,
    month,
    summaries: [],
    dailyRecords,
    detectedSheets: sheetNames,
  };
}
