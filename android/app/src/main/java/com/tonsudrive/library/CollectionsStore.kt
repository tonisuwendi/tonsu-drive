package com.tonsudrive.library

import android.content.Context
import android.util.AtomicFile
import java.io.File

internal class CollectionsStore(context: Context) {
  private val file = AtomicFile(File(context.filesDir, "music-collections.v1.json"))

  fun read(): String {
    if (!file.baseFile.exists()) return EMPTY_JSON
    val raw = runCatching { String(file.readFully(), Charsets.UTF_8) }.getOrNull() ?: return EMPTY_JSON
    return if (isValidCollectionsJson(raw)) raw else EMPTY_JSON
  }

  fun write(raw: String) {
    require(isValidCollectionsJson(raw)) { "Invalid music collections payload." }
    val bytes = raw.toByteArray(Charsets.UTF_8)
    val stream = file.startWrite()
    try {
      stream.write(bytes)
      file.finishWrite(stream)
    } catch (error: Exception) {
      file.failWrite(stream)
      throw error
    }
  }

  internal companion object {
    const val EMPTY_JSON = """{"version":1,"favorites":[],"playlists":[]}"""

    fun isValidCollectionsJson(raw: String): Boolean {
      if (raw.length > 2_000_000) return false
      val root = parseJson(raw) as? Map<*, *> ?: return false
      val version = (root["version"] as? Number)?.toInt() ?: return false
      if (version != 1) return false
      val favorites = root["favorites"] as? List<*> ?: return false
      val playlists = root["playlists"] as? List<*> ?: return false
      if (favorites.size > 5000 || playlists.size > 500) return false
      return validateItems(favorites) && validatePlaylists(playlists)
    }

    private fun validateItems(items: List<*>): Boolean {
      for (entry in items) {
        val obj = entry as? Map<*, *> ?: return false
        val mediaId = obj["mediaId"] as? String ?: return false
        val sourceId = obj["sourceId"] as? String ?: return false
        if (mediaId.isBlank() || sourceId.isBlank()) return false
      }
      return true
    }

    private fun validatePlaylists(playlists: List<*>): Boolean {
      for (entry in playlists) {
        val obj = entry as? Map<*, *> ?: return false
        val id = obj["id"] as? String ?: return false
        val name = obj["name"] as? String ?: return false
        val items = obj["items"] as? List<*> ?: return false
        if (id.isBlank() || name.isBlank() || items.size > 5000) return false
        if (!validateItems(items)) return false
      }
      return true
    }

    /** Lightweight zero-dependency JSON parser so validation runs identically on Android and JVM tests. */
    private fun parseJson(input: String): Any? = runCatching {
      val reader = MiniJsonReader(input)
      val value = reader.readValue()
      reader.skipWhitespace()
      if (!reader.eof()) return null
      value
    }.getOrNull()
  }
}

private class MiniJsonReader(private val src: String) {
  private var pos = 0

  fun eof(): Boolean = pos >= src.length

  fun skipWhitespace() {
    while (pos < src.length && src[pos].isWhitespace()) pos++
  }

  fun readValue(): Any? {
    skipWhitespace()
    if (eof()) error("Unexpected EOF")
    return when (src[pos]) {
      '{' -> readObject()
      '[' -> readArray()
      '"' -> readString()
      't' -> consume("true", true)
      'f' -> consume("false", false)
      'n' -> consume("null", null)
      '-', in '0'..'9' -> readNumber()
      else -> error("Unexpected char ${src[pos]}")
    }
  }

  private fun readObject(): Map<String, Any?> {
    pos++ // '{'
    val map = LinkedHashMap<String, Any?>()
    skipWhitespace()
    if (!eof() && src[pos] == '}') {
      pos++
      return map
    }
    while (true) {
      skipWhitespace()
      if (eof() || src[pos] != '"') error("Expected string key")
      val key = readString()
      skipWhitespace()
      if (eof() || src[pos] != ':') error("Expected ':'")
      pos++
      map[key] = readValue()
      skipWhitespace()
      if (eof()) error("Unterminated object")
      when (src[pos]) {
        ',' -> pos++
        '}' -> {
          pos++
          return map
        }
        else -> error("Expected ',' or '}'")
      }
    }
  }

  private fun readArray(): List<Any?> {
    pos++ // '['
    val list = ArrayList<Any?>()
    skipWhitespace()
    if (!eof() && src[pos] == ']') {
      pos++
      return list
    }
    while (true) {
      list.add(readValue())
      skipWhitespace()
      if (eof()) error("Unterminated array")
      when (src[pos]) {
        ',' -> pos++
        ']' -> {
          pos++
          return list
        }
        else -> error("Expected ',' or ']'")
      }
    }
  }

  private fun readString(): String {
    pos++ // '"'
    val out = StringBuilder()
    while (pos < src.length) {
      val ch = src[pos++]
      when (ch) {
        '"' -> return out.toString()
        '\\' -> {
          if (eof()) error("Unterminated escape")
          when (val esc = src[pos++]) {
            '"', '\\', '/' -> out.append(esc)
            'b' -> out.append('\b')
            'f' -> out.append('\u000C')
            'n' -> out.append('\n')
            'r' -> out.append('\r')
            't' -> out.append('\t')
            'u' -> {
              if (pos + 4 > src.length) error("Invalid unicode escape")
              out.append(src.substring(pos, pos + 4).toInt(16).toChar())
              pos += 4
            }
            else -> error("Invalid escape \\$esc")
          }
        }
        else -> out.append(ch)
      }
    }
    error("Unterminated string")
  }

  private fun readNumber(): Number {
    val start = pos
    if (src[pos] == '-') pos++
    while (pos < src.length && src[pos] in "0123456789.eE+-") pos++
    val token = src.substring(start, pos)
    return token.toLongOrNull() ?: token.toDouble()
  }

  private fun <T> consume(expected: String, result: T): T {
    if (!src.startsWith(expected, pos)) error("Expected $expected")
    pos += expected.length
    return result
  }
}
