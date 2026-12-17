use serde_json::{json, Value};

pub const PART_NO_FORMAT: &str = "EGP-{MODEL}-{MODULE}-{NN}";

pub struct BomEntry {
    pub part_no: &'static str,
    pub name: &'static str,
    pub product: &'static str,
    pub module: &'static str,
    pub spec: &'static str,
    pub symptoms: &'static str,
}

pub const BOM: &[BomEntry] = &[
    BomEntry { part_no: "EGP-CMN-DPT-01", name: "压差管", product: "*", module: "DPT", spec: "φ8×1.0 不锈钢管，两端快插，耐温 650℃", symptoms: "压差 压差管 压差偏高 压差异常 结冰 接反 软管 管路 折断" },
    BomEntry { part_no: "EGP-CMN-DPS-01", name: "压差传感器", product: "*", module: "DPS", spec: "0–100 kPa，4–20 mA，IP67", symptoms: "压差 压差传感器 读数异常 漂移 信号 故障码" },
    BomEntry { part_no: "EGP-CMN-EGT-01", name: "排温传感器", product: "*", module: "EGT", spec: "K 型热电偶，耐温 800℃，M12 螺纹", symptoms: "排温 排温传感器 温度 温度异常 温度偏高 再生 传感器 故障码" },
    BomEntry { part_no: "EGP-CMN-NOX-01", name: "氮氧传感器", product: "*", module: "NOX", spec: "24V，CAN 2.0B，探头式", symptoms: "氮氧 NOx 氮氧传感器 报警 排放超标 排放 故障灯 超标" },
    BomEntry { part_no: "EGP-CMN-NOZ-01", name: "尿素喷嘴", product: "*", module: "NOZ", spec: "12 孔雾化，12V PWM 控制", symptoms: "尿素 喷嘴 尿素喷嘴 结晶 雾化 喷射 堵塞" },
    BomEntry { part_no: "EGP-CMN-PUM-01", name: "尿素泵", product: "*", module: "PUM", spec: "计量泵 24V，最大 6 bar", symptoms: "尿素泵 建压 压力不足 计量 尿素 不喷射" },
    BomEntry { part_no: "EGP-CMN-URH-01", name: "尿素加热器", product: "*", module: "URH", spec: "水暖/电加热，-30℃ 冷启动", symptoms: "加热 加热器 结冰 寒区 冷启动 尿素 解冻" },
    BomEntry { part_no: "EGP-CMN-HAR-01", name: "线束接插件", product: "*", module: "HAR", spec: "防水 IP67，耐温 125℃，镀锡铜", symptoms: "线束 插头 接插件 接触不良 断路 短路 电控 故障码" },
    BomEntry { part_no: "EGP-CMN-CLM-01", name: "卡箍+螺栓套件", product: "*", module: "CLM", spec: "304 不锈钢 V 型卡箍，M10 螺栓", symptoms: "卡箍 螺栓 漏气 异响 松动 断裂" },
    BomEntry { part_no: "EGP-CMN-GSK-01", name: "法兰垫片", product: "*", module: "GSK", spec: "石墨金属缠绕垫，DN80/DN100", symptoms: "垫片 法兰 密封 漏气 拆装" },
    BomEntry { part_no: "EGP-INLINE-HSG-01", name: "直筒壳体总成", product: "EGP-INLINE", module: "HSG", spec: "单筒轴向布置，304 不锈钢，壁厚 1.5 mm", symptoms: "壳体 筒体 外壳 开裂 变形 腐蚀" },
    BomEntry { part_no: "EGP-INLINE-DOC-01", name: "DOC 催化氧化单元", product: "EGP-INLINE", module: "DOC", spec: "堇青石载体 400 目，Pt/Pd 涂层，φ260×150", symptoms: "DOC 起燃 转化率 硫中毒 前级 氧化 碳氢 一氧化碳" },
    BomEntry { part_no: "EGP-INLINE-DPF-01", name: "DPF 滤芯总成", product: "EGP-INLINE", module: "DPF", spec: "碳化硅壁流式载体 300 目，φ286×305，带衬垫", symptoms: "DPF 滤芯 再生 再生灯 堵塞 碳载 动力发闷 动力不足 没劲 冒黑烟 背压 压差偏高 频繁再生 限扭" },
    BomEntry { part_no: "EGP-INLINE-MIX-01", name: "直筒混合器", product: "EGP-INLINE", module: "MIX", spec: "轴向旋流叶片，304 不锈钢，内置导流", symptoms: "混合器 混合 氨分布 不均匀" },
    BomEntry { part_no: "EGP-INLINE-SCR-01", name: "SCR 催化还原单元", product: "EGP-INLINE", module: "SCR", spec: "堇青石载体 400 目，Cu-Ze 涂层，φ286×305", symptoms: "SCR 转化率 尿素消耗 排放超标 氮氧" },
    BomEntry { part_no: "EGP-INLINE-ASC-01", name: "ASC 氨逃逸催化单元", product: "EGP-INLINE", module: "ASC", spec: "堇青石载体 400 目，Pt 涂层，φ286×152", symptoms: "ASC 氨逃逸 氨气 异味 泄漏 后级" },
    BomEntry { part_no: "EGP-U-HSG-01", name: "U 型双筒壳体", product: "EGP-U", module: "HSG", spec: "前后双筒折返，304 不锈钢，夹角可调 15°", symptoms: "壳体 筒体 外壳 开裂 变形 腐蚀 折返" },
    BomEntry { part_no: "EGP-U-DOC-01", name: "DOC 催化氧化单元（前筒）", product: "EGP-U", module: "DOC", spec: "前筒 φ240×120，400 目，Pt/Pd 涂层", symptoms: "DOC 起燃 转化率 硫中毒 前级 氧化 碳氢 一氧化碳" },
    BomEntry { part_no: "EGP-U-DPF-01", name: "DPF 滤芯总成（前筒）", product: "EGP-U", module: "DPF", spec: "前筒 φ260×254，碳化硅壁流式 300 目", symptoms: "DPF 滤芯 再生 再生灯 堵塞 碳载 动力发闷 动力不足 没劲 冒黑烟 背压 压差偏高 频繁再生 限扭" },
    BomEntry { part_no: "EGP-U-MIX-01", name: "U 型折返混合器", product: "EGP-U", module: "MIX", spec: "折返段旋流混合，304 不锈钢，夹角随车架", symptoms: "混合器 混合 氨分布 不均匀" },
    BomEntry { part_no: "EGP-U-SCR-01", name: "SCR 催化还原单元（后筒）", product: "EGP-U", module: "SCR", spec: "后筒 φ260×254，400 目，Cu-Ze 涂层", symptoms: "SCR 转化率 尿素消耗 排放超标 氮氧" },
    BomEntry { part_no: "EGP-U-ASC-01", name: "ASC 氨逃逸催化单元（后筒）", product: "EGP-U", module: "ASC", spec: "后筒 φ260×127，400 目，Pt 涂层", symptoms: "ASC 氨逃逸 氨气 异味 泄漏 后级" },
    BomEntry { part_no: "EGP-BOX-HSG-01", name: "侧抽式箱体", product: "EGP-BOX", module: "HSG", spec: "箱式封装，304 不锈钢，侧抽滑轨，维护免拆总成", symptoms: "壳体 箱体 外壳 开裂 变形 腐蚀 侧抽 卡滞 滑轨" },
    BomEntry { part_no: "EGP-BOX-DOC-01", name: "DOC 催化氧化单元", product: "EGP-BOX", module: "DOC", spec: "箱体内置，400 目，Pt/Pd 涂层，φ240×120", symptoms: "DOC 起燃 转化率 硫中毒 前级 氧化 碳氢 一氧化碳" },
    BomEntry { part_no: "EGP-BOX-DPF-01", name: "侧抽式 DPF 滤芯总成", product: "EGP-BOX", module: "DPF", spec: "箱体侧抽，碳化硅壁流式 300 目，φ260×254，带抽拉把手", symptoms: "DPF 滤芯 侧抽 再生 再生灯 堵塞 碳载 动力发闷 动力不足 没劲 冒黑烟 背压 压差偏高 频繁再生 限扭" },
    BomEntry { part_no: "EGP-BOX-MIX-01", name: "箱式混合器", product: "EGP-BOX", module: "MIX", spec: "箱内旋流混合，304 不锈钢，可单独拆检", symptoms: "混合器 混合 氨分布 不均匀" },
    BomEntry { part_no: "EGP-BOX-SCR-01", name: "SCR 催化还原单元", product: "EGP-BOX", module: "SCR", spec: "箱体内置，400 目，Cu-Ze 涂层，φ260×254", symptoms: "SCR 转化率 尿素消耗 排放超标 氮氧" },
    BomEntry { part_no: "EGP-BOX-ASC-01", name: "ASC 氨逃逸催化单元", product: "EGP-BOX", module: "ASC", spec: "箱体内置，400 目，Pt 涂层，φ260×127", symptoms: "ASC 氨逃逸 氨气 异味 泄漏 后级" },
];

pub fn numbering_rule() -> Value {
    json!({
        "format": PART_NO_FORMAT,
        "segments": [
            {"key": "EGP", "meaning": "清排智造后处理产品线固定前缀"},
            {"key": "MODEL", "meaning": "适用总成型号：INLINE / U / BOX；跨型号通用件为 CMN"},
            {"key": "MODULE", "meaning": "功能模块代码：HSG 壳体、DOC、DPF、MIX 混合器、SCR、ASC、DPT 压差管、DPS 压差传感器、EGT 排温传感器、NOX 氮氧传感器、NOZ 尿素喷嘴、PUM 尿素泵、URH 尿素加热器、HAR 线束、CLM 卡箍、GSK 垫片"},
            {"key": "NN", "meaning": "两位序号 01–99，同一型号同一模块下顺序编号"}
        ],
        "examples": [
            {"partNo": "EGP-BOX-DPF-01", "meaning": "箱式 / 侧抽总成的侧抽式 DPF 滤芯总成"},
            {"partNo": "EGP-U-SCR-01", "meaning": "U 型集成后筒的 SCR 催化还原单元"},
            {"partNo": "EGP-CMN-NOX-01", "meaning": "三款总成通用的氮氧传感器"}
        ],
        "legacy": "DEMO-* 与总成 SKU（EGP-INLINE / EGP-U / EGP-BOX）保留兼容；产品 BOM 明细统一使用上述规则"
    })
}

pub fn validate_part_no(code: &str) -> Result<(), String> {
    let code = code.trim();
    if !code.starts_with("EGP-") || matches!(code, "EGP-INLINE" | "EGP-U" | "EGP-BOX") {
        return Ok(());
    }
    let parts: Vec<&str> = code.split('-').collect();
    if parts.len() != 4 {
        return Err(format!("零件编号 {code} 不符合规则 {PART_NO_FORMAT}"));
    }
    let model = parts[1];
    let module = parts[2];
    let seq = parts[3];
    if !matches!(model, "INLINE" | "U" | "BOX" | "CMN") {
        return Err(format!("零件编号 {code} 的型号段必须是 INLINE、U、BOX 或 CMN"));
    }
    let module_ok = (3..=4).contains(&module.len()) && module.chars().all(|c| c.is_ascii_uppercase());
    if !module_ok {
        return Err(format!("零件编号 {code} 的模块段必须是 3–4 位大写字母"));
    }
    let seq_ok = seq.len() == 2 && seq.chars().all(|c| c.is_ascii_digit()) && seq != "00";
    if !seq_ok {
        return Err(format!("零件编号 {code} 的序号段必须是 01–99 的两位数字"));
    }
    Ok(())
}

pub fn canonical_sku(value: &str) -> String {
    let raw = value.trim();
    if raw.is_empty() {
        return String::new();
    }
    let upper = raw.to_uppercase();
    for sku in ["EGP-INLINE", "EGP-U", "EGP-BOX"] {
        if upper == sku {
            return sku.to_string();
        }
    }
    if upper.contains("INLINE") || raw.contains("筒式") || raw.contains("直筒") || raw.contains("直排") {
        return "EGP-INLINE".into();
    }
    if upper.contains("EGP-U") || raw.contains("U 型") || raw.contains("U型") || raw.contains("u 型") || raw.contains("u型") {
        return "EGP-U".into();
    }
    if upper.contains("BOX") || raw.contains("箱式") || raw.contains("侧抽") {
        return "EGP-BOX".into();
    }
    String::new()
}

pub fn infer_sku(product_number: &str, product_name: &str) -> String {
    let by_number = canonical_sku(product_number);
    if !by_number.is_empty() {
        return by_number;
    }
    canonical_sku(product_name)
}

pub fn sku_label(sku: &str) -> &'static str {
    match sku {
        "EGP-INLINE" => "筒式集成",
        "EGP-U" => "U 型集成",
        "EGP-BOX" => "箱式 / 侧抽",
        _ => "",
    }
}

#[derive(Debug, Clone, Default)]
pub struct Candidate {
    pub part_no: String,
    pub name: String,
    pub product: String,
    pub module: String,
    pub spec: String,
    pub symptoms: String,
}

impl From<&BomEntry> for Candidate {
    fn from(b: &BomEntry) -> Self {
        Candidate {
            part_no: b.part_no.into(),
            name: b.name.into(),
            product: b.product.into(),
            module: b.module.into(),
            spec: b.spec.into(),
            symptoms: b.symptoms.into(),
        }
    }
}

pub fn static_candidates(sku: &str) -> Vec<Candidate> {
    BOM.iter()
        .filter(|b| b.product == sku || b.product == "*")
        .map(Candidate::from)
        .collect()
}

fn part_value(c: &Candidate, sku: &str, reason: &str) -> Value {
    json!({
        "partNo": c.part_no,
        "name": c.name,
        "module": c.module,
        "product": if c.product == "*" { sku } else { c.product.as_str() },
        "scope": if c.product == "*" { "common" } else { "product" },
        "spec": c.spec,
        "reason": reason,
    })
}

fn split_terms(s: &str) -> Vec<String> {
    s.split(|c: char| "，,。；;、！!？? \t\r\n".contains(c))
        .map(|x| x.trim().to_string())
        .filter(|x| x.chars().count() >= 2)
        .collect()
}

fn score_part(c: &Candidate, sku: &str, symptom: &str) -> (i32, Vec<String>) {
    let low = symptom.to_lowercase();
    let compact: String = low.chars().filter(|c| !c.is_whitespace()).collect();
    let mut score = 0;
    let mut hits: Vec<String> = Vec::new();
    for kw in c.symptoms.split_whitespace() {
        let k = kw.to_lowercase();
        if k.is_empty() {
            continue;
        }
        let hit = compact.contains(&k) || (k.chars().count() >= 3 && low.contains(&k));
        if hit && !hits.iter().any(|h| h.eq_ignore_ascii_case(kw)) {
            score += 10 + kw.chars().count() as i32;
            hits.push(kw.to_string());
        }
    }
    for token in split_terms(symptom) {
        let t = token.to_lowercase();
        let long_enough = t.chars().count() >= 3;
        if long_enough
            && !t.starts_with("故障")
            && c.symptoms.to_lowercase().contains(&t)
            && !hits.iter().any(|h| h.to_lowercase() == t)
        {
            score += 6 + t.chars().count() as i32;
            hits.push(token);
        }
    }
    if c.product == sku && !hits.is_empty() {
        score += 1;
    }
    (score, hits)
}

pub fn lock(candidates: &[Candidate], sku: &str, symptom: &str) -> Value {
    let symptom = symptom.trim();
    let mut scored: Vec<(i32, bool, String, &Candidate, Vec<String>)> = candidates
        .iter()
        .filter_map(|c| {
            if symptom.is_empty() {
                return None;
            }
            let (score, hits) = score_part(c, sku, symptom);
            if score <= 0 || hits.is_empty() {
                return None;
            }
            Some((score, c.product == sku, c.part_no.clone(), c, hits))
        })
        .collect();
    scored.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| b.1.cmp(&a.1))
            .then_with(|| a.2.cmp(&b.2))
    });
    let mut bom: Vec<&Candidate> = candidates.iter().collect();
    bom.sort_by(|a, b| {
        let ap = a.product == sku;
        let bp = b.product == sku;
        bp.cmp(&ap).then_with(|| a.part_no.cmp(&b.part_no))
    });
    let locked_part = scored.first().map(|(_, _, _, c, hits)| part_value(c, sku, &format!("命中：{}", hits.join(" / "))));
    let related: Vec<Value> = scored
        .iter()
        .skip(1)
        .take(2)
        .map(|(_, _, _, c, hits)| part_value(c, sku, &format!("命中：{}", hits.join(" / "))))
        .collect();
    json!({
        "matched": locked_part.is_some(),
        "rule": PART_NO_FORMAT,
        "lockedPart": locked_part.unwrap_or(Value::Null),
        "relatedParts": related,
        "bom": bom.iter().map(|c| part_value(c, sku, "")).collect::<Vec<_>>(),
    })
}

pub fn resolve_with_candidates(
    candidates: &[Candidate],
    sku: &str,
    symptom: &str,
) -> Value {
    lock(candidates, sku, symptom)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbering_rule_validates_codes() {
        assert!(validate_part_no("EGP-BOX-DPF-01").is_ok());
        assert!(validate_part_no("EGP-CMN-NOX-01").is_ok());
        assert!(validate_part_no("EGP-INLINE-URH-01").is_ok());
        assert!(validate_part_no("EGP-INLINE").is_ok());
        assert!(validate_part_no("EGP-U").is_ok());
        assert!(validate_part_no("DEMO-DPF-CORE").is_ok());
        assert!(validate_part_no("EGP-XX-DPF-01").is_err());
        assert!(validate_part_no("EGP-BOX-DPF-1").is_err());
        assert!(validate_part_no("EGP-BOX-DPF-00").is_err());
        assert!(validate_part_no("EGP-BOX-dpf-01").is_err());
    }

    #[test]
    fn catalog_covers_all_models_and_common_parts() {
        for sku in ["EGP-INLINE", "EGP-U", "EGP-BOX"] {
            let rows: Vec<&BomEntry> = BOM.iter().filter(|b| b.product == sku).collect();
            assert_eq!(rows.len(), 6, "{sku} 应有 6 个专属模块件");
            let common = BOM.iter().filter(|b| b.product == "*").count();
            assert!(common >= 10);
            for row in rows {
                assert!(validate_part_no(row.part_no).is_ok(), "{}", row.part_no);
                assert!(row.part_no.contains(sku.trim_start_matches("EGP-")));
            }
        }
    }

    #[test]
    fn locks_primary_part_by_model_and_symptom() {
        let box_parts = static_candidates("EGP-BOX");
        let v = lock(&box_parts, "EGP-BOX", "再生灯常亮，动力发闷，压差偏高");
        assert_eq!(v["lockedPart"]["partNo"], "EGP-BOX-DPF-01");
        let related: Vec<&str> = v["relatedParts"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|x| x["partNo"].as_str())
            .collect();
        assert!(related.contains(&"EGP-CMN-DPS-01") || related.contains(&"EGP-CMN-DPT-01"));
        assert!(v["bom"].as_array().unwrap().iter().all(|p| {
            let no = p["partNo"].as_str().unwrap_or("");
            no.starts_with("EGP-BOX-") || no.starts_with("EGP-CMN-")
        }));

        let u_parts = static_candidates("EGP-U");
        let v = lock(&u_parts, "EGP-U", "氮氧传感器报警，NOx 故障灯亮");
        assert_eq!(v["lockedPart"]["partNo"], "EGP-CMN-NOX-01");

        let inline = static_candidates("EGP-INLINE");
        let v = lock(&inline, "EGP-INLINE", "尿素喷嘴周围有白色结晶");
        assert_eq!(v["lockedPart"]["partNo"], "EGP-CMN-NOZ-01");

        let v = lock(&box_parts, "EGP-BOX", "侧抽卡滞，箱体开裂");
        assert_eq!(v["lockedPart"]["partNo"], "EGP-BOX-HSG-01");

        let v = lock(&box_parts, "EGP-BOX", "例行保养检查");
        assert_eq!(v["matched"], false);
        assert!(v["lockedPart"].is_null());
    }

    #[test]
    fn sku_inference_handles_catalog_names() {
        assert_eq!(infer_sku("EGP-BOX", "箱式 / 侧抽"), "EGP-BOX");
        assert_eq!(infer_sku("", "筒式集成（直筒）"), "EGP-INLINE");
        assert_eq!(infer_sku("", "U 型集成"), "EGP-U");
        assert_eq!(infer_sku("", "箱式 / 侧抽"), "EGP-BOX");
        assert_eq!(infer_sku("未知", "未知产品"), "");
    }
}
