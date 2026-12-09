"""Regenerates src/nfce/classification-data.ts from the official spreadsheet.

Download "Tabela de Classificacao Tributaria do IBS e CBS" (Portal Nacional da NF-e,
Documentos > Diversos), unzip it into <dir>/x, then:

    python3 scripts/xlsx_rows.py <dir>/x sheet1.xml <dir>/cclass.json
    python3 scripts/xlsx_rows.py <dir>/x sheet2.xml <dir>/cst.json
    python3 scripts/classification_table.py <dir> src/nfce/classification-data.ts
    deno fmt

Update the version in the generated header.
"""
import datetime
import json
import sys

src, out = sys.argv[1], sys.argv[2]
rows = json.load(open(f"{src}/cclass.json"))
head = rows[0]
col = {name: i for i, name in enumerate(head)}


def date(value):
    if not value:
        return None
    return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(value)))).isoformat()


def num(value):
    return float(value) if value else 0


codes = []
for r in rows[1:]:
    if not r or not r[col["cClassTrib"]].isdigit():
        continue
    get = lambda name: r[col[name]] if col[name] < len(r) else ""
    codes.append({
        "code": get("cClassTrib"),
        "cst": get("CST-IBS/CBS"),
        "name": get("Nome cClassTrib"),
        "rateType": get("Tipo de Alíquota"),
        "ibsReduction": num(get("pRedIBS")),
        "cbsReduction": num(get("pRedCBS")),
        "regularGroup": get("ind_gTribRegular") == "1",
        "presumedCredit": get("ind_gCredPresOper") == "1",
        "nfe": get("indNFe") == "1",
        "nfce": get("indNFCe") == "1",
        "nfse": get("indNFSe") == "1",
        "validFrom": date(get("dIniVig")),
        "validTo": date(get("dFimVig")),
    })

cst_rows = json.load(open(f"{src}/cst.json"))
ch = {name.replace(" ", ""): i for i, name in enumerate(cst_rows[0]) if name}
csts = []
for r in cst_rows[1:]:
    if not r or not r[0].isdigit():
        continue
    flag = lambda name: r[ch[name]] == "1" if ch[name] < len(r) else False
    csts.append({
        "cst": r[0],
        "description": r[1],
        "regular": flag("ind_gIBSCBS"),
        "monophasic": flag("ind_gIBSCBSMono"),
        "reduction": flag("ind_gRed"),
        "deferral": flag("ind_gDif"),
    })

body = json.dumps({"csts": csts, "classifications": codes}, ensure_ascii=False, indent=2)
open(out, "w").write(
    "/**\n"
    " * IBS/CBS classification tables (CST-IBS/CBS and cClassTrib), Informe\n"
    " * Técnico 2025.002 v1.71, published on the Portal Nacional da NF-e on\n"
    " * 2026-10-30. Generated from the official spreadsheet; do not edit by hand.\n"
    " */\n"
    "export const CLASSIFICATION_TABLE_VERSION = \"1.71\";\n\n"
    f"export const CLASSIFICATION_DATA = {body} as const;\n"
)
print(len(csts), "csts,", len(codes), "codes")
