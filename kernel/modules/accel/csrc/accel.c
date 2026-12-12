#include "accel.h"

#include <stdlib.h>
#include <string.h>

#define MA_MAX_PATTERNS 128u

struct ma_matcher {
    size_t count;
    char **pats;
    size_t *lens;
    /* 首字节分桶：bucket_start[b]..bucket_start[b+1] 是首字节为 b 的模式下标。 */
    uint32_t bucket_start[257];
    uint32_t *bucket_items;
};

static unsigned char ma_fold(unsigned char c) {
    return (c >= (unsigned char)'A' && c <= (unsigned char)'Z') ? (unsigned char)(c + 32) : c;
}

ma_matcher *ma_matcher_new(const char *const *patterns, const size_t *lengths, size_t count) {
    ma_matcher *m;
    uint32_t counts[256];
    uint32_t cursor[256];
    uint32_t total = 0;
    size_t i;
    int b;

    if (patterns == NULL || lengths == NULL || count == 0 || count > MA_MAX_PATTERNS) {
        return NULL;
    }

    m = (ma_matcher *)calloc(1, sizeof(struct ma_matcher));
    if (m == NULL) {
        return NULL;
    }
    m->count = count;
    m->pats = (char **)calloc(count, sizeof(char *));
    m->lens = (size_t *)calloc(count, sizeof(size_t));
    if (m->pats == NULL || m->lens == NULL) {
        ma_matcher_free(m);
        return NULL;
    }

    memset(counts, 0, sizeof(counts));
    for (i = 0; i < count; ++i) {
        size_t len = lengths[i];
        if (len == 0) {
            ma_matcher_free(m);
            return NULL;
        }
        m->pats[i] = (char *)malloc(len);
        if (m->pats[i] == NULL) {
            ma_matcher_free(m);
            return NULL;
        }
        memcpy(m->pats[i], patterns[i], len);
        m->lens[i] = len;
        counts[ma_fold((unsigned char)m->pats[i][0])]++;
    }

    for (b = 0; b < 256; ++b) {
        m->bucket_start[b] = total;
        total += counts[b];
    }
    m->bucket_start[256] = total;

    m->bucket_items = (uint32_t *)malloc(sizeof(uint32_t) * (total ? total : 1));
    if (m->bucket_items == NULL) {
        ma_matcher_free(m);
        return NULL;
    }
    memcpy(cursor, m->bucket_start, sizeof(cursor));
    for (i = 0; i < count; ++i) {
        unsigned char first = ma_fold((unsigned char)m->pats[i][0]);
        m->bucket_items[cursor[first]++] = (uint32_t)i;
    }

    return m;
}

void ma_matcher_free(ma_matcher *m) {
    size_t i;
    if (m == NULL) {
        return;
    }
    if (m->pats != NULL) {
        for (i = 0; i < m->count; ++i) {
            free(m->pats[i]);
        }
        free(m->pats);
    }
    free(m->lens);
    free(m->bucket_items);
    free(m);
}

size_t ma_matcher_pattern_count(const ma_matcher *m) {
    return m == NULL ? 0 : m->count;
}

uint32_t ma_matcher_hits(const ma_matcher *m, const char *hay, size_t len, ma_mask *out) {
    const unsigned char *h = (const unsigned char *)hay;
    uint32_t hits = 0;
    size_t i;

    if (out == NULL) {
        return 0;
    }
    out->lo = 0;
    out->hi = 0;
    if (m == NULL || hay == NULL || len == 0) {
        return 0;
    }

    for (i = 0; i < len; ++i) {
        unsigned char first = ma_fold(h[i]);
        uint32_t k = m->bucket_start[first];
        uint32_t end = m->bucket_start[first + 1];
        for (; k < end; ++k) {
            uint32_t idx = m->bucket_items[k];
            size_t plen = m->lens[idx];
            const unsigned char *pat = (const unsigned char *)m->pats[idx];
            size_t j = 1;
            uint64_t bit;
            int already;

            if (i + plen > len) {
                continue;
            }
            /* 首字节已在分桶阶段折叠比对过，从第 2 字节开始。 */
            while (j < plen && ma_fold(h[i + j]) == ma_fold(pat[j])) {
                ++j;
            }
            if (j != plen) {
                continue;
            }

            if (idx < 64u) {
                bit = (uint64_t)1 << idx;
                already = (out->lo & bit) != 0u;
                out->lo |= bit;
            } else {
                bit = (uint64_t)1 << (idx - 64u);
                already = (out->hi & bit) != 0u;
                out->hi |= bit;
            }
            if (!already) {
                ++hits;
            }
        }
    }
    return hits;
}

size_t ma_utf8_chars(const char *s, size_t len) {
    const unsigned char *p = (const unsigned char *)s;
    size_t count = 0;
    size_t i;
    if (s == NULL) {
        return 0;
    }
    for (i = 0; i < len; ++i) {
        if ((p[i] & 0xC0u) != 0x80u) {
            ++count;
        }
    }
    return count;
}

int ma_find_order_id(const char *s, size_t len, char *out, size_t out_cap) {
    size_t i;
    if (s == NULL || out == NULL || out_cap < 10u) {
        return 0;
    }
    for (i = 0; i + 9u <= len; ++i) {
        size_t j;
        size_t digits;
        size_t span;
        unsigned char c = (unsigned char)s[i];
        if (c != (unsigned char)'P' && c != (unsigned char)'p') {
            continue;
        }
        j = i + 1u;
        while (j < len && s[j] >= '0' && s[j] <= '9') {
            ++j;
        }
        digits = j - (i + 1u);
        if (digits < 8u) {
            continue;
        }
        span = j - i;
        if (span + 1u > out_cap) {
            return 0;
        }
        memcpy(out, s + i, span);
        out[0] = 'P';
        out[span] = '\0';
        return (int)span;
    }
    return 0;
}

const char *ma_accel_version(void) {
    return "ma-accel/1.0 (C11, first-byte bucket + single pass)";
}
