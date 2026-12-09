"""Watches the official NF-e/NFC-e/NFS-e documentation and the deadline calendar.

    python3 scripts/watch_official.py            # report only
    python3 scripts/watch_official.py --issues   # open GitHub issues (needs gh and GH_TOKEN)
    python3 scripts/watch_official.py --baseline # rewrite official/known.txt

A document is new when its title is not in official/known.txt. Deadlines come from the
table in docs/prazos.md; reminders go out 30 and 7 days before each open date.
"""

import datetime
import html
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KNOWN = os.path.join(ROOT, "official", "known.txt")
DEADLINES = os.path.join(ROOT, "docs", "prazos.md")
EXTRA_CA = os.path.join(ROOT, "scripts", "certs", "isrg-root-yr.crt")
SYSTEM_CA = "/etc/ssl/certs/ca-certificates.crt"
LABEL = "fiscal-update"

PORTAL = "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo="
NFSE = "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/"

SOURCES = [
    ("NF-e: Notas Técnicas", PORTAL + "04BIflQt1aY=", "portal"),
    ("NF-e: Esquemas XML", PORTAL + "BMPFMBoln3w=", "portal"),
    ("NF-e: Informes Técnicos", PORTAL + "hXzemuyNHW4=", "portal"),
    ("NF-e: Diversos", PORTAL + "/NJarYc9nus=", "portal"),
    ("NFS-e: Documentação atual", NFSE + "documentacao-atual", "govbr"),
    ("NFS-e: Reforma tributária", NFSE + "rtc", "govbr"),
]


def ca_bundle():
    bundle = tempfile.NamedTemporaryFile("w", suffix=".pem", delete=False)
    for path in (SYSTEM_CA, EXTRA_CA):
        if os.path.exists(path):
            bundle.write(open(path).read() + "\n")
    bundle.close()
    return bundle.name


def fetch(url, ca, jar):
    result = subprocess.run(
        ["curl", "-sSL", "-m", "120", "--retry", "2", "-A", "Mozilla/5.0", "--cacert", ca,
         "-c", jar, "-b", jar, url],
        capture_output=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"{url}: curl exit {result.returncode}")
    return result.stdout.decode("utf-8", "replace")


def documents(page, kind, base):
    for match in re.finditer(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', page, re.S):
        href = html.unescape(match.group(1))
        title = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", match.group(2))).split())
        if not title:
            continue
        if kind == "portal" and "exibirArquivo" in href:
            yield title, "https://www.nfe.fazenda.gov.br/portal/" + href.lstrip("/")
        elif kind == "govbr" and re.search(r"\.(pdf|zip|xlsx|xsd)$", href, re.I):
            yield title, href if href.startswith("http") else base + href


def collect():
    ca = ca_bundle()
    jar = tempfile.NamedTemporaryFile(delete=False).name
    found, failures = [], []
    for name, url, kind in SOURCES:
        try:
            page = fetch(url, ca, jar)
        except RuntimeError as error:
            failures.append(f"{name}: {error}")
            continue
        items = list(documents(page, kind, url))
        if not items:
            failures.append(f"{name}: nenhum documento encontrado (layout mudou?)")
        found.extend((name, title, link) for title, link in items)
    return found, failures


def known():
    if not os.path.exists(KNOWN):
        return set()
    return {line.strip() for line in open(KNOWN, encoding="utf-8") if line.strip()}


def deadlines(today):
    """Rows of docs/prazos.md: | YYYY-MM-DD | what | source | issue | status |"""
    due = []
    for line in open(DEADLINES, encoding="utf-8"):
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) < 5 or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", cells[0]):
            continue
        if cells[4].lower() != "aberto":
            continue
        date = datetime.date.fromisoformat(cells[0])
        days = (date - today).days
        for window, floor in ((30, 23), (7, 0)):
            if floor < days <= window:
                due.append((window, date, cells[1], cells[2], cells[3]))
    return due


def issue_exists(title):
    result = subprocess.run(
        ["gh", "issue", "list", "--state", "all", "--search", f'"{title}" in:title',
         "--json", "title", "-q", ".[].title"],
        capture_output=True, text=True, check=True,
    )
    return title in result.stdout.splitlines()


def open_issue(title, body):
    if issue_exists(title):
        return False
    subprocess.run(["gh", "issue", "create", "--title", title, "--body", body, "--label", LABEL],
                   check=True)
    return True


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    found, failures = collect()

    if mode == "--baseline":
        if failures:
            sys.exit("Fontes com falha, baseline não gravado:\n" + "\n".join(failures))
        titles = sorted({f"{name} | {title}" for name, title, _ in found})
        open(KNOWN, "w", encoding="utf-8").write("\n".join(titles) + "\n")
        print(f"{len(titles)} documentos gravados em {KNOWN}")
        return

    seen = known()
    new = [(name, title, link) for name, title, link in found if f"{name} | {title}" not in seen]
    due = deadlines(datetime.date.today())

    for name, title, link in new:
        print(f"NOVO  {name}: {title}\n      {link}")
    for window, date, what, source, issue in due:
        print(f"PRAZO {date} (até {window} dias): {what} [{source}] {issue}")
    for failure in failures:
        print(f"FALHA {failure}")

    if mode != "--issues":
        return
    for name, title, link in new:
        open_issue(
            f"Novo documento oficial: {title[:180]}",
            f"Publicado em **{name}**.\n\n{link}\n\n"
            "Ler o documento, registrar prazos em `docs/prazos.md`, abrir a mudança no `dfe` "
            "se afetar a emissão e acrescentar o título a `official/known.txt`.",
        )
    for window, date, what, source, issue in due:
        open_issue(
            f"Prazo fiscal em {window} dias: {what[:150]} ({date.strftime('%d/%m/%Y')})",
            f"Data: **{date.strftime('%d/%m/%Y')}**\nOrigem: {source}\nIssue: {issue}\n\n"
            "Confirmar que a mudança está em produção no `dfe` e no Oilio antes da data.",
        )
    if failures:
        open_issue(
            f"Monitor fiscal: fonte indisponível em {datetime.date.today().isoformat()}",
            "As fontes abaixo falharam na leitura semanal:\n\n"
            + "\n".join(f"- {failure}" for failure in failures),
        )


if __name__ == "__main__":
    main()
