package com.habib.apkextractor

import brut.androlib.ApkDecoder
import brut.androlib.Config
import brut.directory.ExtFile
import jadx.api.JadxArgs
import jadx.api.JadxDecompiler
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

object ApkExtraction {

    fun run(apk: File, work: File): File {
        require(apk.isFile && apk.length() > 0) {
            "فایل APK معتبر نیست."
        }

        val out = File(work, "output").apply { mkdirs() }

        val original = File(out, "Original_APK").apply { mkdirs() }
        apk.copyTo(File(original, apk.name), overwrite = true)

        val jadxOut = File(out, "Decompiled_Source").apply { mkdirs() }

        val args = JadxArgs().apply {
            inputFiles.add(apk)
            outDir = jadxOut
            threadsCount = 2
        }

        JadxDecompiler(args).use { jadx ->
            jadx.load()
            jadx.save()
        }

        val apktoolOut = File(out, "Apktool_Decoded")
        apktoolOut.mkdirs()

        ApkDecoder(ExtFile(apk), Config()).decode(apktoolOut)

        File(out, "README.txt").writeText(
            "APK EXTRACTOR PRO\n" +
            "Decompiled_Source: کد Java بازسازی‌شده با JADX؛ ممکن است دقیقاً سورس اصلی نباشد.\n" +
            "Apktool_Decoded: منابع decode شده، Manifest و smali.\n" +
            "Original_APK: نسخه ورودی بدون تغییر.\n" +
            "این خروجی سورس اصلی و کامنت‌های حذف‌شده را تضمین نمی‌کند.\n",
            Charsets.UTF_8
        )

        File(out, "Extraction_Report.txt").writeText(
            "Input: ${apk.name}\n" +
            "Size: ${apk.length()} bytes\n" +
            "JADX: اجرا شد (در صورت نبود خطا)\n" +
            "Apktool: اجرا شد (در صورت نبود خطا)\n",
            Charsets.UTF_8
        )

        val zip = File(work, "APK_EXTRACTOR_PRO_output.zip")

        ZipOutputStream(FileOutputStream(zip)).use { zos ->
            out.walkTopDown().filter { it.isFile }.forEach { file ->
                val name = file.relativeTo(out).invariantSeparatorsPath
                zos.putNextEntry(ZipEntry(name))
                FileInputStream(file).use { it.copyTo(zos) }
                zos.closeEntry()
            }
        }

        return zip
    }
}
