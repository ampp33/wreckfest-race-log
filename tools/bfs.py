"""Wreckfest BFS archives (NN__wreckfest__): decryption, as the game's filearchivebfs.cpp reads them.
Every 128 KB block is decoded with one round of an XXTEA-like step (FUN_140298080, key at 0x141227268); the index
(after its 0x18-byte header) is then decrypted with full XXTEA (FUN_140297f30, key at 0x141227258)."""
import struct

BLOCK_KEY_VA = 0x141227268
INDEX_KEY_VA = 0x141227258
BLOCK_BYTES = 0x20000
HEADER_BYTES = 0x18
DELTA = 0x9E3779B9
MASK = 0xFFFFFFFF
INDEX_ENCRYPTED_BIT = 0x80000000


def exe_bytes_at(exe, va, length):
    pe = struct.unpack_from('<I', exe, 0x3C)[0]
    sections = struct.unpack_from('<H', exe, pe + 6)[0]
    image_base = struct.unpack_from('<Q', exe, pe + 0x30)[0]
    first = pe + 0x18 + struct.unpack_from('<H', exe, pe + 0x14)[0]
    for s in range(sections):
        vsize, vaddr, rsize, raddr = struct.unpack_from('<IIII', exe, first + s * 40 + 8)
        if image_base + vaddr <= va < image_base + vaddr + max(vsize, rsize):
            off = raddr + va - image_base - vaddr
            return exe[off:off + length]
    raise ValueError(hex(va))


def keys(exe_path):
    exe = open(exe_path, 'rb').read()
    return [list(struct.unpack('<4I', exe_bytes_at(exe, va, 16))) for va in (BLOCK_KEY_VA, INDEX_KEY_VA)]


def mx(y, z, total, key, e):
    return ((((z >> 5) ^ (y << 2)) + ((y >> 3) ^ (z << 4))) ^ ((total ^ y) + (key[e] ^ z))) & MASK


def decode_block(data, key):
    """FUN_140298080: one round over the block's words"""
    w = list(struct.unpack(f'<{len(data) // 4}I', data[: len(data) // 4 * 4]))
    n = len(w)
    z = w[n - 1]
    for p in range(n - 1):
        y = w[p + 1]
        e = (p ^ 0xFFFFFFFE) & 3
        m = ((((y << 4) ^ (z >> 3)) + ((y >> 5) ^ (z << 2))) ^ ((key[e] ^ y) + (z ^ DELTA))) & MASK
        z = w[p] = (w[p] - m) & MASK
    y = w[0]
    e = ((n - 1) ^ 0xFFFFFFFE) & 3
    m = ((((y << 4) ^ (z >> 3)) + ((y >> 5) ^ (z << 2))) ^ ((key[e] ^ y) + (z ^ DELTA))) & MASK
    w[n - 1] = (w[n - 1] - m) & MASK
    return struct.pack(f'<{n}I', *w) + data[n * 4:]


def xxtea_decrypt(data, key):
    """FUN_140297f30: standard XXTEA decryption"""
    w = list(struct.unpack(f'<{len(data) // 4}I', data))
    n = len(w)
    rounds = 6 + 52 // n
    total = (rounds * DELTA) & MASK
    y = w[0]
    while total:
        e = (total >> 2) & 3
        for p in range(n - 1, 0, -1):
            z = w[p - 1]
            w[p] = (w[p] - ((((z >> 5) ^ (y << 2)) + ((y >> 3) ^ (z << 4))) ^ ((total ^ y) + (key[(p & 3) ^ e] ^ z)))) & MASK
            y = w[p]
        z = w[n - 1]
        w[0] = (w[0] - ((((z >> 5) ^ (y << 2)) + ((y >> 3) ^ (z << 4))) ^ ((total ^ y) + (key[e] ^ z)))) & MASK
        y = w[0]
        total = (total - DELTA) & MASK
    return struct.pack(f'<{n}I', *w)


class Archive:
    def __init__(self, path, block_key, index_key):
        self.file = open(path, 'rb')
        self.block_key, self.index_key = block_key, index_key
        self.cache = {}
        magic, version, index_size, self.file_count, self.flags, _ = struct.unpack('<4sIIIII', self.read(0, HEADER_BYTES))
        assert magic == b'bbfs' and version == 0x20200427, (magic, hex(version))
        size = index_size & ~INDEX_ENCRYPTED_BIT
        index = self.read(0, (size + 3) & ~3)
        if index_size & INDEX_ENCRYPTED_BIT:
            index = index[:HEADER_BYTES] + xxtea_decrypt(index[HEADER_BYTES:], index_key)
        self.index = index

    def block(self, k):
        if k not in self.cache:
            self.file.seek(k * BLOCK_BYTES)
            self.cache[k] = decode_block(self.file.read(BLOCK_BYTES), self.block_key)
        return self.cache[k]

    def read(self, offset, length):
        out = b''
        while length > 0:
            k, inside = divmod(offset, BLOCK_BYTES)
            piece = self.block(k)[inside:inside + length]
            if not piece:
                break
            out += piece
            offset += len(piece)
            length -= len(piece)
        return out


# ---------------------------------------------------------------- finding and reading files (bfsmanager.cpp, filebfs.cpp)
CRC32_TABLE_VA = 0x141229280      # bucket hash: table-driven, init 0, no final xor
CRC64_TABLE_VA = 0x140FC0DD0      # entry hash at +0x20: MSB-first, init ~0, final ~
BUCKETS = 0x3E5
BUCKETS_OFF = 0x1C                # index + this: BUCKETS x {u32 entry offset in the index, u32 entry count}
ENTRY_FIXED_BYTES = 0x28          # then u16 [+2] x u64 offsets of extra copies
RC4_DROP = 0x300                  # FUN_140298180: RC4 keyed by the file's path, first 768 bytes dropped
ZLIB_FLAG = 1


def tables(exe_path):
    exe = open(exe_path, 'rb').read()
    crc32 = struct.unpack('<256I', exe_bytes_at(exe, CRC32_TABLE_VA, 1024))
    crc64 = struct.unpack('<256Q', exe_bytes_at(exe, CRC64_TABLE_VA, 2048))
    return crc32, crc64


def bucket_hash(path, crc32):
    h = 0
    for b in path.encode():
        h = crc32[(h ^ b) & 0xFF] ^ (h >> 8)
    return h


def name_hash(path, crc64):
    h = (1 << 64) - 1
    for b in path.encode():
        h = crc64[(b ^ (h >> 56)) & 0xFF] ^ ((h << 8) & ((1 << 64) - 1))
    return ~h & ((1 << 64) - 1)


def rc4(data, key):
    s = list(range(256))
    j = 0
    for i in range(256):
        j = (j + s[i] + key[i % len(key)]) & 0xFF
        s[i], s[j] = s[j], s[i]
    i = j = 0
    for _ in range(RC4_DROP):
        i = (i + 1) & 0xFF
        j = (j + s[i]) & 0xFF
        s[i], s[j] = s[j], s[i]
    out = bytearray(len(data))
    for k, byte in enumerate(data):
        i = (i + 1) & 0xFF
        j = (j + s[i]) & 0xFF
        s[i], s[j] = s[j], s[i]
        out[k] = byte ^ s[(s[i] + s[j]) & 0xFF]
    return bytes(out)


NAME_TABLE_OFF = 0x1F44           # index + this: {i32 size, i32 offsets off, i32 lengths off, i32 tree off, i32 data off}
ENTRY_DIR_NAME_OFF = 0x18         # entry + this: u32 index of its directory's name; + 0x1c its file name
ENTRY_FILE_NAME_OFF = 0x1C


def names(archive):
    """every entry's path, as FUN_140295920 decodes them: each name is Huffman coded, LSB-first bits; from tree node
    i a 0 bit goes to node tree[i], a 1 bit to node i + 1; a negative node value is a leaf, its low byte the char"""
    idx = archive.index
    size, offsets_off, lengths_off, tree_off, data_off = struct.unpack_from('<5i', idx, NAME_TABLE_OFF)
    count = (lengths_off - offsets_off) // 4
    offsets = struct.unpack_from(f'<{count}i', idx, NAME_TABLE_OFF + offsets_off)
    lengths = struct.unpack_from(f'<{count}h', idx, NAME_TABLE_OFF + lengths_off)
    tree = struct.unpack_from(f'<{(data_off - tree_off) // 2}h', idx, NAME_TABLE_OFF + tree_off)
    data = idx[NAME_TABLE_OFF + data_off:NAME_TABLE_OFF + size]

    def name(k):
        out, bit = [], 0
        for _ in range(lengths[k]):
            node, value = 0, tree[0]
            while value >= 0:
                set_ = data[offsets[k] + (bit >> 3)] >> (bit & 7) & 1
                bit += 1
                node = node + 1 if set_ else value
                value = tree[node]
            out.append(chr(value & 0xFF))
        return ''.join(out)

    entries = []
    offset = struct.unpack_from('<i', idx, NAME_TABLE_OFF)[0] + NAME_TABLE_OFF
    for _ in range(archive.file_count):
        copies = struct.unpack_from('<H', idx, offset + 2)[0]
        dir_k, file_k = struct.unpack_from('<II', idx, offset + ENTRY_DIR_NAME_OFF)
        flags = idx[offset]
        size_, data_offset, stored = struct.unpack_from('<IQI', idx, offset + 4)
        entries.append({'path': name(dir_k) + '/' + name(file_k), 'flags': flags, 'size': size_,
                        'offset': data_offset, 'stored': stored})
        offset += ENTRY_FIXED_BYTES + copies * 8
    return entries


def find_entry(archive, path, crc32, crc64):
    offset, count = struct.unpack_from('<II', archive.index, BUCKETS_OFF + (bucket_hash(path, crc32) % BUCKETS) * 8)
    want = name_hash(path, crc64)
    for _ in range(count):
        copies = struct.unpack_from('<H', archive.index, offset + 2)[0]
        if struct.unpack_from('<Q', archive.index, offset + 0x20)[0] == want:
            flags = archive.index[offset]
            size, data_offset, stored = struct.unpack_from('<IQI', archive.index, offset + 4)
            return {'flags': flags, 'size': size, 'offset': data_offset, 'stored': stored, 'copies': copies,
                    'raw': archive.index[offset:offset + ENTRY_FIXED_BYTES + copies * 8]}
        offset += ENTRY_FIXED_BYTES + copies * 8
    return None
