package expo.modules.finpilot

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.LongBuffer
import java.text.Normalizer
import java.util.Locale

class FinPilotModelModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  private val env by lazy { OrtEnvironment.getEnvironment() }
  private val vocab by lazy {
    context.assets.open("vocab.txt").bufferedReader().useLines { lines ->
      lines.withIndex().associate { it.value to it.index.toLong() }
    }
  }
  private val session by lazy {
    val root = File(context.noBackupFilesDir, "finbert-0bc2ac10-v1").apply { mkdirs() }
    for (name in listOf("model.safetensors", "finbert.onnx")) {
      val target = File(root, name)
      if (!target.exists()) {
        val temp = File(root, name + ".partial")
        context.assets.open(name).use { input -> temp.outputStream().use { input.copyTo(it, 65536) } }
        check(temp.renameTo(target))
      }
    }
    OrtSession.SessionOptions().use { options ->
      options.setIntraOpNumThreads(2)
      options.addConfigEntry("session.disable_prepacking", "1")
      env.createSession(File(root, "finbert.onnx").absolutePath, options)
    }
  }
  // Lowercase WordPiece for the bundled uncased English vocabulary.
  private fun encode(text: String): LongArray {
    val words = Normalizer.normalize(text.lowercase(Locale.ROOT), Normalizer.Form.NFD)
      .replace(Regex("\\p{Mn}"), "")
    val ids = mutableListOf(101L)
    for (token in Regex("[\\p{L}\\p{N}]+|[^\\p{L}\\p{N}\\s\\p{C}]").findAll(words)) {
      val word = token.value
      val parts = mutableListOf<Long>()
      var start = 0
      while (start < word.length && word.length <= 100) {
        var stop = word.length
        while (stop > start) {
          val key = (if (start > 0) "##" else "") + word.substring(start, stop)
          val id = vocab[key]
          if (id != null) { parts.add(id); break }
          stop--
        }
        if (start == stop) break
        start = stop
      }
      if (start < word.length) ids.add(100L) else ids.addAll(parts)
      if (ids.size >= 511) break
    }
    return (ids.take(511) + 102L).toLongArray()
  }
  private fun tensor(values: LongArray) = OnnxTensor.createTensor(
    env, LongBuffer.wrap(values), longArrayOf(values.size.toLong())
  )
  private fun classify(text: String): List<Double> {
    val ids = encode(text)
    tensor(ids).use { input ->
      tensor(LongArray(ids.size) { it.toLong() }).use { positions ->
        session.run(mapOf("ids" to input, "positions" to positions)).use { output ->
          val scores = (output[0].value as Array<*>)[0] as FloatArray
          return scores.map { it.toDouble() }
        }
      }
    }
  }
  // Reject an incorrectly packaged graph, vocabulary or label order.
  private val verified by lazy {
    val values = classify("Company reports severe losses and cuts outlook after a sharp decline in sales")
    val reference = listOf(0.01044547, 0.97245526, 0.01709926)
    values.size == 3 && reference.indices.all { kotlin.math.abs(values[it] - reference[it]) < 0.001 }
  }

  override fun definition() = ModuleDefinition {
    Name("FinPilotModel")
    AsyncFunction("score") { texts: List<String> ->
      require(texts.size <= 20 && texts.all { it.length <= 512 })
      check(verified)
      texts.map { classify(it) }
    }
  }
}
