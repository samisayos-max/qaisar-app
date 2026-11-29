import ExcelJS from 'exceljs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { db } from './db.ts';

function gatherReportData() {
  const stats = {
    totalPlayers: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
    totalCoins: (db.prepare('SELECT COALESCE(SUM(mayar_coins), 0) as s FROM users').get() as { s: number }).s,
    totalSpins: (db.prepare('SELECT COUNT(*) as c FROM wheel_spins').get() as { c: number }).c,
    totalDraws: (db.prepare("SELECT COUNT(*) as c FROM daily_draws WHERE status = 'completed'").get() as { c: number }).c,
    totalLottoTickets: (db.prepare('SELECT COUNT(*) as c FROM lotto_tickets').get() as { c: number }).c,
    totalContests: (db.prepare('SELECT COUNT(*) as c FROM contests').get() as { c: number }).c,
    totalWinners: (db.prepare('SELECT COUNT(*) as c FROM winners').get() as { c: number }).c,
  };

  const players = db
    .prepare(
      `SELECT id, username, phone, role, mayar_coins, free_spins, is_active, created_at
       FROM users ORDER BY id DESC`
    )
    .all() as Array<{
    id: number;
    username: string;
    phone: string;
    role: string;
    mayar_coins: number;
    free_spins: number;
    is_active: number;
    created_at: string;
  }>;

  const transactions = db
    .prepare(
      `SELECT t.id, u.username, t.type, t.amount, t.spins_delta, t.balance_after, t.description, t.created_at
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       ORDER BY t.id DESC LIMIT 500`
    )
    .all() as Array<{
    id: number;
    username: string;
    type: string;
    amount: number;
    spins_delta: number;
    balance_after: number;
    description: string;
    created_at: string;
  }>;

  const winners = db
    .prepare(
      `SELECT id, source_type, source_title, username, prize_title, coins_awarded, created_at
       FROM winners ORDER BY id DESC LIMIT 300`
    )
    .all() as Array<{
    id: number;
    source_type: string;
    source_title: string;
    username: string;
    prize_title: string;
    coins_awarded: number;
    created_at: string;
  }>;

  const auditLogs = db
    .prepare(
      `SELECT id, actor_username, action, target_type, target_id, details, created_at
       FROM audit_logs ORDER BY id DESC LIMIT 300`
    )
    .all() as Array<{
    id: number;
    actor_username: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    details: string;
    created_at: string;
  }>;

  return { stats, players, transactions, winners, auditLogs };
}

export async function generateExcelReport(): Promise<Buffer> {
  const { stats, players, transactions, winners, auditLogs } = gatherReportData();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CAESAR Platform';
  workbook.created = new Date();

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD4AF37' },
  };
  const headerFont: Partial<ExcelJS.Font> = {
    bold: true,
    color: { argb: 'FF09090B' },
    size: 11,
  };

  const styleSheetHeader = (sheet: ExcelJS.Worksheet) => {
    sheet.views = [{ rightToLeft: true }];
    const row = sheet.getRow(1);
    row.eachCell((cell) => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    });
    row.height = 24;
  };

  // Sheet 1: Summary
  const summarySheet = workbook.addWorksheet('ملخص المنصة');
  summarySheet.columns = [
    { header: 'المؤشر', key: 'metric', width: 35 },
    { header: 'القيمة', key: 'value', width: 25 },
  ];
  summarySheet.addRows([
    { metric: 'تاريخ إصدار التقرير', value: new Date().toISOString().slice(0, 19).replace('T', ' ') },
    { metric: 'إجمالي الحسابات المسجلة', value: stats.totalPlayers },
    { metric: 'إجمالي مايار كوينز المتداولة', value: stats.totalCoins },
    { metric: 'إجمالي دورات عجلة قيصر', value: stats.totalSpins },
    { metric: 'السحوبات اليومية المكتملة', value: stats.totalDraws },
    { metric: 'تذاكر لوتو قيصر المسجلة', value: stats.totalLottoTickets },
    { metric: 'عدد المسابقات', value: stats.totalContests },
    { metric: 'إجمالي الفائزين الموثقين', value: stats.totalWinners },
  ]);
  styleSheetHeader(summarySheet);

  // Sheet 2: Players
  const playersSheet = workbook.addWorksheet('اللاعبون');
  playersSheet.columns = [
    { header: 'المعرف', key: 'id', width: 10 },
    { header: 'اسم المستخدم', key: 'username', width: 24 },
    { header: 'رقم الهاتف', key: 'phone', width: 20 },
    { header: 'الصلاحية', key: 'role', width: 14 },
    { header: 'رصيد مايار كوينز', key: 'mayar_coins', width: 20 },
    { header: 'الفرص المجانية', key: 'free_spins', width: 16 },
    { header: 'الحالة', key: 'status', width: 14 },
    { header: 'تاريخ التسجيل', key: 'created_at', width: 22 },
  ];
  for (const p of players) {
    playersSheet.addRow({
      id: p.id,
      username: p.username,
      phone: p.phone,
      role: p.role === 'admin' ? 'مدير' : 'لاعب',
      mayar_coins: p.mayar_coins,
      free_spins: p.free_spins,
      status: p.is_active === 1 ? 'نشط' : 'موقوف',
      created_at: p.created_at,
    });
  }
  styleSheetHeader(playersSheet);

  // Sheet 3: Winners
  const winnersSheet = workbook.addWorksheet('الفائزون');
  winnersSheet.columns = [
    { header: 'المعرف', key: 'id', width: 10 },
    { header: 'النوع', key: 'source_type', width: 18 },
    { header: 'المسابقة / السحب', key: 'source_title', width: 32 },
    { header: 'اسم الفائز', key: 'username', width: 22 },
    { header: 'الجائزة', key: 'prize_title', width: 30 },
    { header: 'الكوينز الممنوحة', key: 'coins_awarded', width: 18 },
    { header: 'التاريخ', key: 'created_at', width: 22 },
  ];
  for (const w of winners) {
    winnersSheet.addRow(w);
  }
  styleSheetHeader(winnersSheet);

  // Sheet 4: Transactions
  const txSheet = workbook.addWorksheet('المعاملات');
  txSheet.columns = [
    { header: 'المعرف', key: 'id', width: 10 },
    { header: 'اسم المستخدم', key: 'username', width: 22 },
    { header: 'النوع', key: 'type', width: 18 },
    { header: 'التغير بالكوينز', key: 'amount', width: 16 },
    { header: 'تغير الفرص', key: 'spins_delta', width: 14 },
    { header: 'الرصيد بعد العملية', key: 'balance_after', width: 18 },
    { header: 'الوصف', key: 'description', width: 40 },
    { header: 'التاريخ', key: 'created_at', width: 22 },
  ];
  for (const t of transactions) {
    txSheet.addRow(t);
  }
  styleSheetHeader(txSheet);

  // Sheet 5: Audit Logs
  const auditSheet = workbook.addWorksheet('سجل التدقيق');
  auditSheet.columns = [
    { header: 'المعرف', key: 'id', width: 10 },
    { header: 'المنفذ', key: 'actor_username', width: 22 },
    { header: 'الإجراء', key: 'action', width: 24 },
    { header: 'الهدف', key: 'target_type', width: 18 },
    { header: 'التفاصيل', key: 'details', width: 46 },
    { header: 'التاريخ', key: 'created_at', width: 22 },
  ];
  for (const a of auditLogs) {
    auditSheet.addRow(a);
  }
  styleSheetHeader(auditSheet);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateWordReport(): Promise<Buffer> {
  const { stats, players, winners, auditLogs } = gatherReportData();

  const rtlParagraph = (text: string, options?: { bold?: boolean; size?: number; heading?: typeof HeadingLevel[keyof typeof HeadingLevel] }) =>
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      heading: options?.heading,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text,
          bold: options?.bold,
          size: options?.size ?? 22,
          rightToLeft: true,
        }),
      ],
    });

  const makeTable = (headers: string[], rows: string[][]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: true,
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1, color: 'D4AF37' },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: 'D4AF37' },
        left: { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' },
        right: { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E5E5E5' },
        insideVertical: { style: BorderStyle.SINGLE, size: 1, color: 'E5E5E5' },
      },
      rows: [
        new TableRow({
          tableHeader: true,
          children: headers.map(
            (h) =>
              new TableCell({
                shading: { fill: '141418' },
                children: [
                  new Paragraph({
                    bidirectional: true,
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({ text: h, bold: true, color: 'D4AF37', size: 20, rightToLeft: true }),
                    ],
                  }),
                ],
              })
          ),
        }),
        ...rows.map(
          (r) =>
            new TableRow({
              children: r.map(
                (cellText) =>
                  new TableCell({
                    children: [
                      new Paragraph({
                        bidirectional: true,
                        alignment: AlignmentType.RIGHT,
                        children: [new TextRun({ text: cellText, size: 19, rightToLeft: true })],
                      }),
                    ],
                  })
              ),
            })
        ),
      ],
    });

  const doc = new Document({
    sections: [
      {
        children: [
          rtlParagraph('تقرير منصة قيصر (CAESAR) الإداري الرسمي', {
            bold: true,
            size: 32,
            heading: HeadingLevel.HEADING_1,
          }),
          rtlParagraph(`تاريخ التصدير: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`, {
            size: 20,
          }),
          rtlParagraph('أولاً: الملخص الإحصائي للمنصة', {
            bold: true,
            size: 26,
            heading: HeadingLevel.HEADING_2,
          }),
          makeTable(
            ['المؤشر', 'القيمة'],
            [
              ['إجمالي المستخدمين المسجلين', String(stats.totalPlayers)],
              ['إجمالي مايار كوينز في الأرصدة', String(stats.totalCoins)],
              ['إجمالي دورات عجلة قيصر', String(stats.totalSpins)],
              ['السحوبات اليومية المكتملة', String(stats.totalDraws)],
              ['تذاكر لوتو قيصر المسجلة', String(stats.totalLottoTickets)],
              ['إجمالي المسابقات', String(stats.totalContests)],
              ['إجمالي الفائزين الموثقين', String(stats.totalWinners)],
            ]
          ),
          rtlParagraph(' '),
          rtlParagraph('ثانياً: سجل اللاعبين (أحدث 50 حساب)', {
            bold: true,
            size: 26,
            heading: HeadingLevel.HEADING_2,
          }),
          players.length > 0
            ? makeTable(
                ['اسم المستخدم', 'الهاتف', 'مايار كوينز', 'الفرص', 'الحالة'],
                players.slice(0, 50).map((p) => [
                  p.username,
                  p.phone,
                  String(p.mayar_coins),
                  String(p.free_spins),
                  p.is_active === 1 ? 'نشط' : 'موقوف',
                ])
              )
            : rtlParagraph('لا توجد حسابات مسجلة حتى الآن.'),
          rtlParagraph(' '),
          rtlParagraph('ثالثاً: الفائزون الموثقون (أحدث 50 فائز)', {
            bold: true,
            size: 26,
            heading: HeadingLevel.HEADING_2,
          }),
          winners.length > 0
            ? makeTable(
                ['الحدث', 'الفائز', 'الجائزة', 'الكوينز', 'التاريخ'],
                winners.slice(0, 50).map((w) => [
                  w.source_title,
                  w.username,
                  w.prize_title,
                  String(w.coins_awarded),
                  w.created_at,
                ])
              )
            : rtlParagraph('لا توجد نتائج فوز موثقة حتى الآن.'),
          rtlParagraph(' '),
          rtlParagraph('رابعاً: أحدث سجلات التدقيق الإدارية', {
            bold: true,
            size: 26,
            heading: HeadingLevel.HEADING_2,
          }),
          auditLogs.length > 0
            ? makeTable(
                ['المنفذ', 'الإجراء', 'التفاصيل', 'التاريخ'],
                auditLogs.slice(0, 40).map((a) => [a.actor_username, a.action, a.details, a.created_at])
              )
            : rtlParagraph('لا توجد سجلات تدقيق حتى الآن.'),
        ],
      },
    ],
  });

  return await Packer.toBuffer(doc);
}
