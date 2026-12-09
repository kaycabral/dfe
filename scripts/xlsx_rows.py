import json
import re
import sys
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
root = sys.argv[1]
shared = [
    "".join(t.text or "" for t in si.iter("{%s}t" % NS["m"]))
    for si in ET.parse(f"{root}/xl/sharedStrings.xml").getroot().findall("m:si", NS)
]


def column(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    index = 0
    for char in letters:
        index = index * 26 + ord(char) - 64
    return index - 1


def rows(sheet):
    out = []
    for row in ET.parse(f"{root}/xl/worksheets/{sheet}").getroot().iter("{%s}row" % NS["m"]):
        values = {}
        for cell in row.findall("m:c", NS):
            v = cell.find("m:v", NS)
            if v is None:
                inline = cell.find("m:is/m:t", NS)
                text = inline.text if inline is not None else ""
            elif cell.get("t") == "s":
                text = shared[int(v.text)]
            else:
                text = v.text
            values[column(cell.get("r"))] = (text or "").strip()
        if values:
            out.append([values.get(i, "") for i in range(max(values) + 1)])
    return out


sheet = sys.argv[2]
data = rows(sheet)
json.dump(data, open(sys.argv[3], "w"), ensure_ascii=False)
for line in data[:4]:
    print(line[:40])
print(len(data), "rows")
