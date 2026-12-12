/* ma_accel —— 关键加速层（C11）
 *
 * 只做内核里最热的三个纯函数：
 *   1. 多模式子串扫描（一条消息里要判几十组关键词，原网页是逐组 includes）
 *   2. 订单号 P+8 位以上数字的识别（每条消息都会扫一次）
 *   3. UTF-8 字符计数（150,000 字符 / 4 KiB 这类上限校验）
 *
 * 约定：ASCII 大小写不敏感（A-Z 折叠为 a-z），非 ASCII 字节原样比较，
 * 因此对中文关键词等价于逐字节子串匹配，对 "10L"/"10l" 这类拉丁词不区分大小写。
 */
#ifndef MA_ACCEL_H
#define MA_ACCEL_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct ma_matcher ma_matcher;

/* 最多 128 个模式：lo 位图装 0..63，hi 位图装 64..127。 */
typedef struct ma_mask {
    uint64_t lo;
    uint64_t hi;
} ma_mask;

/* 构建器：内部拷贝模式串，调用方可以立刻释放入参。
 * 返回 NULL 表示入参非法（count == 0、count > 128、空模式、内存不足）。 */
ma_matcher *ma_matcher_new(const char *const *patterns, const size_t *lengths, size_t count);

void ma_matcher_free(ma_matcher *m);

size_t ma_matcher_pattern_count(const ma_matcher *m);

/* 单遍扫描 hay[0..len)，返回命中的不同模式数量，命中位图写入 out。 */
uint32_t ma_matcher_hits(const ma_matcher *m, const char *hay, size_t len, ma_mask *out);

/* UTF-8 码点计数：统计非延续字节 (b & 0xC0) != 0x80。 */
size_t ma_utf8_chars(const char *s, size_t len);

/* 找第一个 P/p + 至少 8 位数字；找到后把 "P..." 写进 out（大写 P）并返回长度。
 * 返回 0 表示没有命中。out_cap 不足时返回 0，不写越界。 */
int ma_find_order_id(const char *s, size_t len, char *out, size_t out_cap);

/* 版本串，供 /api/v1/health 展示加速层是否真的链进来了。 */
const char *ma_accel_version(void);

#ifdef __cplusplus
}
#endif

#endif /* MA_ACCEL_H */
