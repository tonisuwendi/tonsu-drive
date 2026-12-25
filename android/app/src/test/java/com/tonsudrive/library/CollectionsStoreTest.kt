package com.tonsudrive.library

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CollectionsStoreTest {
  @Test
  fun validatesEmptyAndPopulatedV1Payloads() {
    assertTrue(CollectionsStore.isValidCollectionsJson(CollectionsStore.EMPTY_JSON))
    val populated = """
      {
        "version": 1,
        "favorites": [
          {"mediaId": "m1", "sourceId": "usb-1", "title": "Track 1", "kind": "audio"}
        ],
        "playlists": [
          {
            "id": "pl-1",
            "name": "Road Trip",
            "createdAt": 100,
            "updatedAt": 100,
            "items": [
              {"mediaId": "m1", "sourceId": "usb-1", "title": "Track 1", "kind": "audio"}
            ]
          }
        ]
      }
    """.trimIndent()
    assertTrue(CollectionsStore.isValidCollectionsJson(populated))
  }

  @Test
  fun rejectsInvalidSchemaVersionOrMalformedEntries() {
    assertFalse(CollectionsStore.isValidCollectionsJson("{not json"))
    assertFalse(CollectionsStore.isValidCollectionsJson("""{"version":2,"favorites":[],"playlists":[]}"""))
    assertFalse(CollectionsStore.isValidCollectionsJson("""{"version":1,"favorites":[{"mediaId":"","sourceId":"s"}],"playlists":[]}"""))
    assertFalse(CollectionsStore.isValidCollectionsJson("""{"version":1,"favorites":[],"playlists":[{"id":"p1","name":"","items":[]}]}"""))
  }
}
