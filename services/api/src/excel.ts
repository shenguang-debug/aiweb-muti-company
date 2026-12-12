import { addMoney, parseMoney } from "./money.ts";

export function renderCostWorkbook(input: { material: string; labor: string; overhead: string }): string {
  parseMoney(input.material);
  parseMoney(input.labor);
  parseMoney(input.overhead);
  const total = addMoney(addMoney(input.material, input.labor), input.overhead);
  const rows = [
    ["项目", "金额（十进制文本）"],
    ["材料", input.material],
    ["人工", input.labor],
    ["制造费用", input.overhead],
    ["合计", total],
    ["说明", "合成演示。固定三行。服务端求和。无宏，无用户公式。"],
  ];
  const body = rows.map((row) => `   <Row>
    <Cell><Data ss:Type="String">${escapeXml(row[0] ?? "")}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(row[1] ?? "")}</Data></Cell>
   </Row>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="成本">
  <Table>
${body}
  </Table>
 </Worksheet>
</Workbook>
`;
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const escaped: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;" };
    return escaped[char] ?? char;
  });
}
