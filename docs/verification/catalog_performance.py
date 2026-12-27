"""Measure the catalog SQL against generated rows, without touching device files."""
import argparse
import re
import sqlite3
import statistics
import time
from pathlib import Path


def fixture(source):
    catalog = sqlite3.connect(":memory:")
    for sql in re.findall(r'db\.execSQL\("""\s*(CREATE TABLE .*?)"""', source, re.S):
        catalog.execute(sql)
    for sql in re.findall(r'db\.execSQL\("(CREATE INDEX [^"]+)"\)', source):
        catalog.execute(sql)
    catalog.executemany(
        "INSERT INTO sources(id,name,type,strategy) VALUES (?,?,?,?)",
        [(name, name, "fixture", "fixture") for name in ("store", "tree", "other")],
    )
    rows = []
    for i in range(6000):
        kind = "audio" if i < 5000 else "video"
        title = None if i % 3 == 0 else f"Original fixture title {i:05d}"
        filename = f"{'Coastal' if i % 11 == 0 else 'Landscape'} fixture with a long title {i:05d}"
        folder = f"media/volume{i % 7}/section{i % 12}"
        source_id = "store" if i % 5 else "other"
        for occurrence in (source_id, "tree") if i % 4 == 0 else (source_id,):
            rows.append((
                occurrence, f"track{i:05d}", f"content://{occurrence}/{i}",
                filename, kind, 300_000, 1_700_000_000 + i, folder,
                None if occurrence == "tree" else i, title,
                None if i % 7 == 0 else "Synthetic artist", 90_000 + i * 13, "fixture",
            ))
    catalog.executemany(
        """INSERT INTO media(source,id,uri,filename,kind,size,modified,folder,
           row_id,title,artist,duration,scan) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        rows,
    )
    return catalog


def measure(catalog, query, args=()):
    expected = catalog.execute(query, args).fetchall()
    for _ in range(10):
        catalog.execute(query, args).fetchall()
    samples = []
    for _ in range(101):
        start = time.perf_counter_ns()
        actual = catalog.execute(query, args).fetchall()
        samples.append((time.perf_counter_ns() - start) / 1_000_000)
        assert actual == expected
    return expected, statistics.median(samples), sorted(samples)[95]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog_source", type=Path)
    args = parser.parse_args()
    source = args.catalog_source.read_text()
    rank = re.search(r'(SELECT (?:m\.\*|\$columns), MIN.*?GROUP BY m\.id)', source, re.S)[1]
    rank = rank.replace("$where", "m.source IN ('store','tree','other')")
    count_projection = "m.kind" if 'rankedEntries(access.sql, "m.kind")' in source else "m.*"
    catalog = fixture(source)
    counts, p50, p95 = measure(
        catalog,
        f"SELECT kind, COUNT(*) FROM ({rank.replace('$columns', count_projection)}) GROUP BY kind",
    )
    assert counts == [("audio", 5000), ("video", 1000)]
    print(f"SQLite {sqlite3.sqlite_version}, 6,000 identities, 7,500 occurrences")
    print(f"Counts: median {p50:.3f} ms, p95 {p95:.3f} ms")
    rank = rank.replace("$columns", "m.*")
    for label, kind, where, order, params, offset in (
        ("Audio page 1", "audio", "", "COALESCE(title, filename) COLLATE NOCASE", (), 0),
        ("Audio page 30", "audio", "", "COALESCE(title, filename) COLLATE NOCASE", (), 1740),
        ("Video page 1", "video", "", "modified DESC, filename COLLATE NOCASE", (), 0),
        ("Video search", "video", "AND (title LIKE ? OR filename LIKE ? OR artist LIKE ? OR album LIKE ?)",
         "duration DESC, filename COLLATE NOCASE", ("%Coastal%",) * 4, 0),
    ):
        results, p50, p95 = measure(
            catalog,
            f"SELECT id, source, uri, filename, kind, mime, size, modified, folder, title, artist, album, duration, artwork, has_audio, width, height FROM ({rank}) WHERE kind = ? {where} ORDER BY {order}, id LIMIT 60 OFFSET {offset}",
            (kind, *params),
        )
        assert len(results) == len({row[0] for row in results}) == 60
        print(f"{label}: median {p50:.3f} ms, p95 {p95:.3f} ms")


if __name__ == "__main__":
    main()
