package com.connectdraw.widget

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.glance.unit.dp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.clickable
import androidx.glance.action.actionStartActivity
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.provideContent
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.text.Text
import androidx.glance.unit.ColorProvider
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.WorkManager
import androidx.work.OneTimeWorkRequestBuilder
import androidx.glance.appwidget.updateAll
import java.io.File
import java.net.URL

class PartnerDrawingWidget : GlanceAppWidget() {
  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val file = File(context.filesDir, "partner-drawing.png")
    provideContent {
      Column(GlanceModifier.fillMaxSize().padding(8.dp).clickable(actionStartActivity(Intent(Intent.ACTION_VIEW, Uri.parse("connectdraw://room/latest")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)))) {
        Text("Partner's latest drawing", color = ColorProvider(android.graphics.Color.DKGRAY))
        if (file.exists()) Image(ImageProvider(Uri.fromFile(file)), contentDescription = "Latest shared drawing", modifier = GlanceModifier.fillMaxSize())
        else Text("Open ConnectDraw to load a shared canvas")
      }
    }
  }
}

class PartnerDrawingWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget = PartnerDrawingWidget() }

class DrawingRefreshWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  override suspend fun doWork(): Result {
    val endpoint = inputData.getString("snapshotUrl") ?: return Result.failure()
    return try {
      val connection = URL(endpoint).openConnection(); connection.connectTimeout = 10000; connection.readTimeout = 15000
      val bitmap = BitmapFactory.decodeStream(connection.getInputStream()) ?: return Result.retry()
      val file = File(applicationContext.filesDir, "partner-drawing.png")
      file.outputStream().use { bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 95, it) }
      PartnerDrawingWidget().updateAll(applicationContext)
      Result.success()
    } catch (_: Exception) { Result.retry() }
  }
}
