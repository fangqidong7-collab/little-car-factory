"""把 src/data.js 里的台词录成 audio/*.mp3（只录新增或改过的）。用 npm run voice 运行。"""
import asyncio
import hashlib
import json
import re
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio"
CACHE = OUT / "cache.json"


async def main():
    if not OUT.exists():
        OUT.mkdir()
    lines = json.loads((ROOT / "tools" / "lines.json").read_text("utf-8"))
    cache = json.loads(CACHE.read_text("utf-8")) if CACHE.exists() else {}
    gate = asyncio.Semaphore(6)
    failed = []

    async def record(key, line):
        # 文件名只允许小写字母、数字和下划线
        if not re.fullmatch(r"[a-z0-9_]+", key):
            raise ValueError("bad line id")
        digest = hashlib.sha256(json.dumps(line, sort_keys=True).encode()).hexdigest()
        path = OUT / f"{key}.mp3"
        if cache.get(key) == digest and path.exists():
            return
        async with gate:
            for attempt in range(4):
                try:
                    talk = edge_tts.Communicate(line["text"], line["voice"], rate=line["rate"], pitch=line["pitch"])
                    await talk.save(str(path))
                    if path.stat().st_size > 2000:
                        cache[key] = digest
                        return
                except Exception:  # 网络抖动，稍等重试
                    await asyncio.sleep(1.5 * (attempt + 1))
            failed.append(key)

    await asyncio.gather(*(record(k, v) for k, v in lines.items()))
    CACHE.write_text(json.dumps(cache), "utf-8")
    print(f"{len(lines)} lines, failed: {failed or 'none'}")


asyncio.run(main())
