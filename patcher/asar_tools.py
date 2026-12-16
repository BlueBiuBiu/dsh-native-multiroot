import hashlib
import json
import os
import struct
import sys


def read_asar_header(path):
    """Return (header_dict, data_start)."""
    with open(path, "rb") as f:
        first = struct.unpack("<4I", f.read(16))
        assert first[0] == 4, first
        header_buf_len = first[1]
        # bytes 8.. are the header pickle: payloadSize, stringLen, json
        payload_size = first[2]
        json_len = first[3]
        raw = f.read(json_len)
        header = json.loads(raw.decode("utf-8"))
        data_start = 8 + header_buf_len
    return header, data_start


def walk_files(header):
    """Yield (relative_path, node) for every leaf node."""
    def walk(node, prefix):
        files = node.get("files")
        if files is None:
            return
        for name, child in files.items():
            p = prefix + "/" + name if prefix else name
            if "files" in child:
                yield from walk(child, p)
            else:
                yield p, child
    yield from walk(header, "")


def file_integrity(data):
    block_size = 4194304
    blocks = []
    for i in range(0, len(data), block_size):
        blocks.append(hashlib.sha256(data[i:i + block_size]).hexdigest())
    hash_of_hashes = hashlib.sha256(b"".join(bytes.fromhex(h) for h in blocks)).hexdigest()
    return {
        "algorithm": "SHA256",
        "hash": hash_of_hashes,
        "blockSize": block_size,
        "blocks": blocks,
    }


def build_asar(orig_path, out_path, replacements):
    """Copy orig_path to out_path, replacing file contents by relative path.

    replacements: dict relative_path -> bytes (new content).
    """
    header, data_start = read_asar_header(orig_path)
    with open(orig_path, "rb") as f:
        f.seek(0)
        payload = f.read()

    # Read all leaf file bytes in header order and rebuild data section.
    new_data = bytearray()
    changed = []
    for rel, node in list(walk_files(header)):
        if node.get("unpacked"):
            continue
        if "link" in node and "size" not in node:
            continue
        if "size" not in node or "offset" not in node:
            continue
        old_off = data_start + int(node["offset"])
        old_size = int(node["size"])
        if rel in replacements:
            data = replacements[rel]
            changed.append(rel)
        else:
            data = payload[old_off:old_off + old_size]
            if len(data) != old_size:
                raise RuntimeError(f"short read {rel}")
        node["offset"] = str(len(new_data))
        node["size"] = len(data)
        if rel in replacements:
            node["integrity"] = file_integrity(data)
        new_data.extend(data)

    # Rebuild header pickle.
    new_json = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    pad = (4 - (len(new_json) % 4)) % 4
    payload_size = 4 + len(new_json) + pad
    header_buf = struct.pack("<II", payload_size, len(new_json)) + new_json + b"\0" * pad
    # header_buf length includes its leading payload-size field (4 + payload_size)
    with open(out_path, "wb") as out:
        out.write(struct.pack("<II", 4, len(header_buf)))
        out.write(header_buf)
        out.write(new_data)
    return changed


def read_file(path, rel):
    header, data_start = read_asar_header(path)
    for p, node in walk_files(header):
        if p == rel:
            with open(path, "rb") as f:
                f.seek(data_start + int(node["offset"]))
                return f.read(int(node["size"]))
    raise KeyError(rel)


if __name__ == "__main__":
    # Self test: rebuild an asar with no changes.
    if len(sys.argv) < 3:
        print("usage: asar_tools.py <orig.app.asar> <out.app.asar>")
        raise SystemExit(2)
    orig = sys.argv[1]
    out = sys.argv[2]
    changed = build_asar(orig, out, {})
    print("rebuilt", out, os.path.getsize(out), "changed", changed)
