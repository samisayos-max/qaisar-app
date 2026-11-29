import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { initDatabase } from './server/db.ts';
import { apiRouter } from './server/routes.ts';
import { refreshTvCatalog } from './server/tv.ts';
import { ensureVodSeeded } from './server/vod.ts';

async function startServer() {
  initDatabase();
  ensureVodSeeded();
  void refreshTvCatalog(false).catch(() => {});

  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  app.use('/api', apiRouter);

  app.get('/privacy-policy', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>سياسة الخصوصية — قيصر | CAESAR</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#071B33;color:#F8FAFC;margin:0;padding:24px;line-height:1.8}
    main{max-width:760px;margin:0 auto;background:#0C335C;border:1px solid rgba(251,191,36,.35);border-radius:16px;padding:28px}
    h1,h2{color:#FBBF24;margin-top:0}
    p,li{color:#E2E8F0}
  </style>
</head>
<body>
  <main>
    <h1>سياسة الخصوصية — منصة قيصر | CAESAR</h1>
    <p>نحترم خصوصية مستخدمي تطبيق قيصر ونلتزم بحماية بياناتهم الشخصية واستخدامها فقط لتشغيل الحسابات والمسابقات والمحفظة داخل المنصة.</p>
    <h2>البيانات التي نجمعها</h2>
    <ul>
      <li>الاسم الثلاثي ورقم الهاتف واسم المستخدم لإنشاء الحساب وتوثيقه.</li>
      <li>سجلات المشاركة في المسابقات والسحوبات والمحفظة وطلبات الإيداع والسحب.</li>
    </ul>
    <h2>استخدام البيانات وحمايتها</h2>
    <ul>
      <li>لا نبيع أو نشارك بيانات المستخدمين الشخصية مع أي طرف ثالث لأغراض إعلانية.</li>
      <li>تُشفّر كلمات المرور ورموز الجلسات، ويمكن للمستخدم طلب حذف أو تعطيل حسابه عبر التواصل مع الإدارة.</li>
    </ul>
  </main>
</body>
</html>`);
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`CAESAR server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CAESAR server:', err);
  process.exit(1);
});
