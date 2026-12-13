package com.habib.apkextractor

import android.util.Log
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {
    private lateinit var status: TextView
    private lateinit var progress: ProgressBar
    private var selected: Uri? = null

    private val chooseApk = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            selected = uri
            status.text = "فایل انتخاب شد. برای شروع استخراج دکمه را بزن."
        }
    }
    private val saveZip = registerForActivityResult(ActivityResultContracts.CreateDocument("application/zip")) { uri ->
        val pending = pendingZip
        if (uri != null && pending != null) {
            lifecycleScope.launch {
                runCatching {
                    withContext(Dispatchers.IO) {
                        contentResolver.openOutputStream(uri)?.use { out -> FileInputStream(pending).use { it.copyTo(out) } }
                            ?: error("امکان نوشتن در مقصد وجود ندارد")
                    }
                }.onSuccess { status.text = "ZIP ذخیره شد." }
                 .onFailure { status.text = "خطا در ذخیره ZIP: ${it.message}" }
            }
        }
        pendingZip = null
    }
    private var pendingZip: File? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(28, 48, 28, 24)
            setBackgroundColor(0xFF080E19.toInt())
        }
        fun label(text: String, size: Float, color: Int = 0xFFFFFFFF.toInt()) =
            TextView(this).apply { this.text = text; textSize = size; setTextColor(color); gravity = Gravity.CENTER; setPadding(0, 12, 0, 12) }
        layout.addView(label("APK EXTRACTOR PRO", 24f))
        layout.addView(label("استخراج آفلاین با JADX و Apktool", 16f, 0xFF67E8F9.toInt()))
        status = label("ابتدا فایل APK را انتخاب کن.", 15f, 0xFFCBD5E1.toInt())
        layout.addView(status)
        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; progress = 0 }
        layout.addView(progress, LinearLayout.LayoutParams(-1, 12))
        val pick = Button(this).apply {
            text = "انتخاب فایل APK"
            setOnClickListener { chooseApk.launch(arrayOf("application/vnd.android.package-archive", "application/octet-stream")) }
        }
        layout.addView(pick)
        val extract = Button(this).apply {
            text = "استخراج کد و منابع و ساخت ZIP"
            setOnClickListener { startExtraction() }
        }
        layout.addView(extract)
        setContentView(layout)
    }

    private fun startExtraction() {
        val uri = selected ?: run { status.text = "اول یک APK انتخاب کن."; return }
        progress.progress = 0
        status.text = "در حال آماده‌سازی فایل..."
        lifecycleScope.launch {
            try {
                val zip = withContext(Dispatchers.IO) {
                    val work = File(cacheDir, "job_${System.currentTimeMillis()}").apply { mkdirs() }
                    val apk = File(work, "input.apk")
                    contentResolver.openInputStream(uri)!!.use { input -> FileOutputStream(apk).use { input.copyTo(it) } }
                    ApkExtraction.run(apk, work)
                }
                pendingZip = zip
                status.text = "استخراج پایان یافت. محل ذخیره ZIP را انتخاب کن."
                progress.progress = 100
                saveZip.launch("APK_EXTRACTOR_PRO_output.zip")
            } catch (e: Throwable) {
    Log.e("APK_EXTRACTOR", "Extraction failed", e)

    val details = generateSequence(e) { it.cause }
        .map {
            "${it.javaClass.simpleName}: ${it.message}"
        }
        .joinToString("\n")

    status.text = "خطای استخراج:\n$details"
        }
    }
}
}
