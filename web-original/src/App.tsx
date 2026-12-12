import { useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive, ArrowDownToLine, AudioLines, Check, ChevronLeft, CircleAlert,
  CodeXml, FileArchive, FileCheck2, FileCode2, FileText, Folder, Image,
  Layers3, LoaderCircle, RotateCcw, ShieldCheck, Smartphone, UploadCloud,
  X,
} from 'lucide-react';

const FOLDERS = [
  { name: 'Decompiled_Source', label: 'کد بازیابی‌شده', icon: CodeXml },
  { name: 'Resources', label: 'منابع و فایل‌های دیگر', icon: Layers3 },
  { name: 'Assets', label: 'دارایی‌ها', icon: Folder },
  { name: 'Images', label: 'تصاویر', icon: Image },
  { name: 'Audio', label: 'فایل‌های صوتی', icon: AudioLines },
  { name: 'Fonts', label: 'فونت‌ها', icon: FileText },
  { name: 'Manifest', label: 'مانیفست', icon: FileCode2 },
  { name: 'Libraries', label: 'کتابخانه‌ها', icon: Layers3 },
  { name: 'Original_APK', label: 'فایل اصلی', icon: FileArchive },
  { name: 'Extraction_Report', label: 'گزارش استخراج', icon: FileCheck2 },
] as const;

type Stage = 'idle' | 'reading' | 'extracting' | 'packing' | 'done' | 'error';
type Counts = Record<(typeof FOLDERS)[number]['name'], number>;
type Result = { blob: Blob; url: string; name: string; size: number; count: number; counts: Counts };

const initialCounts = (): Counts => ({
  Decompiled_Source: 0, Resources: 0, Assets: 0, Images: 0, Audio: 0,
  Fonts: 0, Manifest: 0, Libraries: 0, Original_APK: 0, Extraction_Report: 0,
});

const fa = (n: number) => n.toLocaleString('fa-IR');
const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${fa(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('fa-IR', { maximumFractionDigits: 1 })} کیلوبایت`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toLocaleString('fa-IR', { maximumFractionDigits: 1 })} مگابایت`;
  return `${(bytes / 1024 / 1024 / 1024).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} گیگابایت`;
};

function destination(path: string): keyof Counts {
  const p = path.toLowerCase();
  if (p === 'androidmanifest.xml' || p.endsWith('/androidmanifest.xml')) return 'Manifest';
  if (p.startsWith('lib/') || p.startsWith('libs/') || p.startsWith('jni/')) return 'Libraries';
  if (/\.(png|jpe?g|webp|gif|bmp|svg|avif|heic|tiff?|ico)$/i.test(p)) return 'Images';
  if (/\.(mp3|wav|ogg|oga|aac|m4a|flac|mid|midi|opus|amr|3gp)$/i.test(p)) return 'Audio';
  if (/\.(ttf|otf|woff2?|eot)$/i.test(p)) return 'Fonts';
  if (p.startsWith('assets/')) return 'Assets';
  return 'Resources';
}

const readme = `APK EXTRACTOR PRO — راهنمای خروجی\n\nاین آرشیو از APK انتخاب‌شده استخراج شده است. فقط فایل‌هایی را بررسی یا ویرایش کنید که مجوز آن را دارید.\n\nDecompiled_Source/ : کد بازیابی‌شده؛ در این نسخه ابزار JADX در دسترس نیست و این پوشه فقط اعلان محدودیت دارد. هیچ سورسی جعل نشده است.\nResources/ : منابع بسته، XMLها، فایل‌های DEX، داده‌های ناشناخته و سایر فایل‌های باقی‌مانده. مسیر داخلی هر فایل حفظ شده است. XML باینری اندروید ممکن است در ویرایشگر متن خوانا نباشد.\nAssets/ : محتویات شاخه assets با مسیر داخلی اصلی.\nImages/ : فایل‌های تصویری قابل شناسایی، با مسیر اصلی داخل APK.\nAudio/ : فایل‌های صوتی قابل شناسایی، با مسیر اصلی داخل APK.\nFonts/ : فایل‌های فونت قابل شناسایی، با مسیر اصلی داخل APK.\nManifest/ : AndroidManifest.xml اصلی؛ ممکن است به فرمت باینری اندروید باشد.\nLibraries/ : کتابخانه‌های native در lib، libs یا jni.\nOriginal_APK/ : یک نسخه بدون تغییر از APK ورودی.\nExtraction_Report/ : فهرست تمام فایل‌ها، مسیرهای خروجی و وضعیت استخراج.\n\nفایل‌های متنی و برخی XMLهای متنی و دارایی‌های معمول را می‌توان با ابزار متناسب ویرایش کرد. تصاویر و صداها نیز با نرم‌افزار مربوط قابل ویرایش هستند. DEX، کتابخانه‌های .so، resources.arsc و XML باینری برای ویرایش مستقیم متنی مناسب نیستند. این خروجی سورس اصلی پروژه نیست؛ ویرایش فایل‌های استخراج‌شده به معنی ساخت مجدد یک APK معتبر نیست. فایل حذف‌شده یا محافظت‌شده بازیابی نمی‌شود.\n`;

function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<Result | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const [processed, setProcessed] = useState(0);
  const [total, setTotal] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const isWorking = stage === 'reading' || stage === 'extracting' || stage === 'packing';

  function clearResult() {
    if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    resultRef.current = null;
    setResult(null);
  }

  function selectFile(next?: File) {
    if (!next || isWorking) return;
    clearResult();
    setError('');
    setProgress(0);
    setProcessed(0);
    setTotal(0);
    setStage('idle');
    if (!next.name.toLowerCase().endsWith('.apk')) {
      setFile(null);
      setError('فایل انتخاب‌شده APK نیست. یک فایل با پسوند apk انتخاب کنید.');
      return;
    }
    if (next.size === 0) {
      setFile(null);
      setError('فایل انتخاب‌شده خالی است.');
      return;
    }
    setFile(next);
  }

  async function extract() {
    if (!file || isWorking) return;
    clearResult();
    setError('');
    setProgress(0);
    setStage('reading');
    try {
      // An APK is a ZIP container. Keep every entry's original relative path
      // under its category; never discard an entry based on its extension.
      const sourceBytes = await file.arrayBuffer();
      const source = await JSZip.loadAsync(sourceBytes, { checkCRC32: false });
      const entries = Object.values(source.files).filter((entry) => !entry.dir);
      if (entries.length === 0) throw new Error('هیچ فایلی داخل این APK پیدا نشد. ممکن است فایل خراب باشد.');
      setTotal(entries.length);
      setStage('extracting');
      const output = new JSZip();
      const counts = initialCounts();
      FOLDERS.forEach(({ name }) => output.folder(name));
      const mapping: string[] = ['مسیر اصلی\tمسیر در خروجی\tحجم (بایت)'];
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const folder = destination(entry.name);
        const bytes = await entry.async('uint8array');
        const target = `${folder}/${entry.name}`;
        output.file(target, bytes, { binary: true, date: entry.date });
        counts[folder]++;
        mapping.push(`${entry.name.replace(/[\t\r\n]/g, ' ')}\t${target.replace(/[\t\r\n]/g, ' ')}\t${bytes.byteLength}`);
        if (i % 5 === 0 || i === entries.length - 1) {
          setProcessed(i + 1);
          setProgress(Math.round(((i + 1) / entries.length) * 75));
        }
      }
      output.file('Decompiled_Source/NOTICE.txt', 'JADX and Apktool are not available in this offline app. No source code has been reconstructed. See README.txt.\n');
      output.file(`Original_APK/${file.name.replace(/[\\/]/g, '_')}`, sourceBytes, { binary: true });
      counts.Original_APK = 1;
      output.file('Extraction_Report/file_list.tsv', mapping.join('\n') + '\n');
      output.file('Extraction_Report/report.txt', `نام ورودی: ${file.name}\nحجم ورودی (بایت): ${file.size}\nتعداد فایل‌های داخل APK: ${entries.length}\nوضعیت: استخراج آرشیو انجام شد.\nتوجه: Apktool و JADX اجرا نشده‌اند؛ کد قابل خواندن یا XML رمزگشایی‌شده در این خروجی تضمین یا ارائه نشده است.\nفایل‌های ناشناخته در Resources با مسیر اصلی نگهداری شده‌اند.\n`);
      counts.Extraction_Report = 2;
      output.file('README.txt', readme);
      setStage('packing');
      setProgress(76);
      const blob = await output.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 }, streamFiles: true }, (meta) => {
        setProgress(75 + Math.round(meta.percent * 0.25));
      });
      const name = `${file.name.replace(/\.apk$/i, '').replace(/[^\w\-.\u0600-\u06FF]/g, '_')}_extracted.zip`;
      const url = URL.createObjectURL(blob);
      const completed = { blob, url, name, size: blob.size, count: entries.length, counts };
      resultRef.current = completed;
      setResult(completed);
      setProgress(100);
      setStage('done');
    } catch (cause) {
      console.error('APK extraction failed', cause);
      setError(cause instanceof Error && cause.message.startsWith('هیچ فایلی') ? cause.message : 'استخراج انجام نشد. فایل ممکن است خراب، رمزدار یا برای حافظهٔ این دستگاه بیش از حد بزرگ باشد. یک APK دیگر امتحان کنید.');
      setStage('error');
    }
  }

  function download() {
    if (!result) return;
    const anchor = document.createElement('a');
    anchor.href = result.url;
    anchor.download = result.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  function reset() {
    if (isWorking) return;
    clearResult();
    setFile(null);
    setStage('idle');
    setError('');
    setProgress(0);
    setProcessed(0);
    setTotal(0);
    if (inputRef.current) inputRef.current.value = '';
  }

  const status = stage === 'reading' ? 'در حال خواندن ساختار APK…' : stage === 'extracting' ? 'در حال استخراج فایل‌ها…' : stage === 'packing' ? 'در حال ساخت فایل ZIP…' : stage === 'done' ? 'استخراج به پایان رسید' : 'آمادهٔ استخراج';

  return (
    <div className="min-h-screen bg-[#080e19] text-slate-100 selection:bg-cyan-400/30" dir="rtl">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[620px] overflow-hidden" aria-hidden="true">
        <div className="absolute -top-48 left-[15%] h-[540px] w-[540px] rounded-full bg-cyan-500/[0.07] blur-[110px]" />
        <div className="absolute right-[-120px] top-[260px] h-[360px] w-[360px] rounded-full bg-blue-600/[0.06] blur-[100px]" />
      </div>
      <header className="relative border-b border-white/[0.07] bg-[#080e19]/80">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300"><Archive size={21} strokeWidth={1.8} /></div>
            <div className="min-w-0"><div className="truncate text-sm font-extrabold tracking-wide text-white sm:text-base" dir="ltr">APK EXTRACTOR <span className="text-cyan-400">PRO</span></div><div className="text-[11px] text-slate-500 sm:text-xs">استخراج‌گر آفلاین فایل‌های APK</div></div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400 sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> پردازش روی همین دستگاه</div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:px-8">
        <div className="mb-10 max-w-3xl sm:mb-14">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/[0.06] px-3 py-1.5 text-xs font-medium text-cyan-300"><ShieldCheck size={14} /> بدون بارگذاری فایل روی اینترنت</div>
          <h1 className="text-3xl font-extrabold leading-[1.5] text-white sm:text-4xl lg:text-5xl">محتوای APK را <span className="text-cyan-400">استخراج کنید.</span></h1>
          <p className="mt-4 max-w-2xl text-sm leading-8 text-slate-400 sm:text-base">فایل APK را از دستگاه انتخاب کنید؛ تمام فایل‌های داخل آن با مسیر اصلی‌شان دسته‌بندی می‌شوند و یک خروجی ZIP قابل دانلود تحویل می‌گیرید.</p>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,1fr)]">
          <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#101a2a] shadow-[0_24px_80px_rgba(0,0,0,0.18)]" aria-label="استخراج APK">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-5 sm:px-7"><div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-300"><UploadCloud size={18} /></span><h2 className="font-bold text-white">فایل ورودی</h2></div><span className="text-xs text-slate-500">فرمت APK</span></div>
            <div className="p-5 sm:p-7">
              <input ref={inputRef} type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" data-testid="apk-input" onChange={(e) => selectFile(e.target.files?.[0])} />
              {!file ? (
                <div data-testid="drop-zone" onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); selectFile(e.dataTransfer.files[0]); }} className={`flex min-h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-9 text-center transition-colors ${dragging ? 'border-cyan-400 bg-cyan-400/10' : 'border-slate-600/60 bg-[#0c1523] hover:border-cyan-400/40'}`}>
                  <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/15 bg-cyan-400/[0.07] text-cyan-300"><Smartphone size={29} strokeWidth={1.5} /></div>
                  <p className="font-bold text-white">فایل APK خود را انتخاب کنید</p><p className="mt-2 text-sm text-slate-500">یا فایل را اینجا رها کنید</p>
                  <button type="button" data-testid="choose-apk" onClick={() => inputRef.current?.click()} className="mt-6 min-h-11 rounded-xl bg-cyan-400 px-6 py-2.5 text-sm font-bold text-[#07131c] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">انتخاب فایل APK</button>
                </div>
              ) : (
                <div data-testid="selected-file" className="flex min-w-0 items-center gap-3 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-4 sm:gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300"><FileArchive size={24} /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white" dir="ltr" title={file.name}>{file.name}</p><p data-testid="input-size" className="mt-1 text-xs text-slate-400">{formatSize(file.size)} · آماده برای پردازش</p></div>{!isWorking && <button type="button" data-testid="remove-apk" aria-label="حذف فایل انتخاب‌شده" onClick={reset} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"><X size={18} /></button>}</div>
              )}
              {error && <div data-testid="extraction-error" role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] px-4 py-3 text-sm leading-7 text-rose-200"><CircleAlert className="mt-1 shrink-0" size={17} />{error}</div>}
              {file && !result && <button type="button" data-testid="start-extraction" disabled={isWorking} onClick={extract} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 font-bold text-[#07131c] transition-colors hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">{isWorking ? <LoaderCircle className="animate-spin" size={19} /> : <Archive size={19} />}{isWorking ? 'در حال پردازش…' : stage === 'error' ? 'تلاش دوباره برای استخراج' : 'شروع استخراج و ساخت ZIP'}</button>}
              {isWorking && <div className="mt-6" data-testid="extraction-progress"><div className="mb-3 flex items-center justify-between gap-2 text-sm"><span className="text-slate-300">{status}</span><span className="font-bold text-cyan-300">{fa(progress)}٪</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-700"><div className="h-full rounded-full bg-cyan-400 transition-[width] duration-300" style={{ width: `${progress}%` }} /></div><p className="mt-3 text-xs text-slate-500">{stage === 'extracting' ? `${fa(processed)} از ${fa(total)} فایل بررسی شده` : stage === 'packing' ? 'لطفاً تا آماده‌شدن آرشیو صبر کنید.' : 'در حال بررسی فایل انتخاب‌شده…'}</p></div>}
              {result && <div data-testid="extraction-result" className="mt-6 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-5"><div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-400 text-[#07131c]"><Check size={20} strokeWidth={3} /></span><div className="min-w-0"><h3 className="font-bold text-white">ZIP آمادهٔ دانلود است</h3><p className="mt-1 text-sm leading-7 text-slate-400">{fa(result.count)} فایل از APK استخراج شد · حجم ZIP: {formatSize(result.size)}</p></div></div><button type="button" data-testid="download-zip" onClick={download} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 font-bold text-[#07131c] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"><ArrowDownToLine size={19} />دانلود فایل ZIP</button><p className="mt-3 text-center text-xs leading-6 text-slate-400">فایل در پوشهٔ دانلود دستگاه ذخیره می‌شود.</p></div>}
              {result && <button type="button" data-testid="extract-another" onClick={reset} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-sm text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"><RotateCcw size={16} /> استخراج فایل دیگر</button>}
            </div>
          </section>

          <aside className="min-w-0 space-y-5">
            <section className="rounded-2xl border border-white/10 bg-[#101a2a] p-5 sm:p-6"><div className="mb-5 flex items-center justify-between gap-2"><h2 className="font-bold text-white">ساختار خروجی</h2><span className="rounded-md bg-white/5 px-2 py-1 text-xs text-slate-400">ZIP</span></div><div className="space-y-0.5">{FOLDERS.map(({ name, label, icon: Icon }) => <div key={name} data-testid={`folder-${name}`} className="flex min-w-0 items-center gap-3 border-b border-white/[0.05] py-2.5 last:border-0"><Icon size={16} className="shrink-0 text-cyan-400/75" strokeWidth={1.8} /><div className="min-w-0 flex-1"><div className="truncate text-xs font-medium text-slate-200" dir="ltr" title={name}>{name}/</div><div className="text-[11px] text-slate-500">{label}</div></div>{result && <span className="shrink-0 text-xs text-slate-400">{fa(result.counts[name])}</span>}</div>)}</div><div className="mt-3 flex items-center gap-2 border-t border-white/[0.07] pt-4 text-xs text-slate-400"><FileText size={15} className="text-cyan-400/75" /> README.txt <ChevronLeft size={13} className="text-slate-600" /> راهنمای محتوا و ویرایش</div></section>
            <section className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.04] p-5 sm:p-6"><div className="mb-3 flex items-center gap-2 font-bold text-amber-200"><CircleAlert size={18} /> محدودهٔ استخراج</div><p className="text-sm leading-7 text-slate-400">این نسخه فایل‌های داخل APK را واقعاً باز و مرتب می‌کند، اما Apktool و JADX را اجرا نمی‌کند. بنابراین XML باینری رمزگشایی نمی‌شود و سورس خوانا تولید نمی‌شود؛ فایل‌های DEX اصلی بدون تغییر در خروجی می‌مانند.</p></section>
          </aside>
        </div>
        <div className="mt-8 flex flex-col gap-3 border-t border-white/[0.07] pt-6 text-xs leading-6 text-slate-500 sm:flex-row sm:items-center sm:justify-between"><span>فقط فایل‌هایی را بررسی کنید که اجازهٔ بررسی آن‌ها را دارید.</span><span>همهٔ پردازش‌ها روی دستگاه شما انجام می‌شود.</span></div>
      </main>
    </div>
  );
}

export default App;
