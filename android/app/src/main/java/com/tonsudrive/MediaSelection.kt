package com.tonsudrive

internal data class MediaCandidate(val id: String, val playing: Boolean, val relevance: Long)
internal fun selectMedia(candidates: List<MediaCandidate>, currentId: String?): String? {
  val current = candidates.find { it.id == currentId }
  val newest = candidates.filter { it.playing }.sortedWith(compareByDescending<MediaCandidate> { it.relevance }.thenBy { it.id }).firstOrNull()
  return if (newest != null) {
    if (current?.playing == true && newest.relevance <= current.relevance) current.id else newest.id
  } else current?.id ?: candidates.sortedWith(compareByDescending<MediaCandidate> { it.relevance }.thenBy { it.id }).firstOrNull()?.id
}
