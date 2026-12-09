# Prazos fiscais

Calendário das mudanças oficiais que afetam a emissão. O monitor semanal
(`scripts/watch_official.py`, workflow `official-watch`) lê esta tabela e abre uma issue com o
rótulo `fiscal-update` 30 e 7 dias antes de cada data com status `aberto`.

Para cada novidade: issue, mudança no `dfe` com teste, release, atualização da versão no Oilio e
deploy, antes da data de homologação.

| Data       | Mudança                                                  | Origem                    | Issue           | Status |
| ---------- | -------------------------------------------------------- | ------------------------- | --------------- | ------ |
| 2026-12-14 | Tabela de preenchimento IBS/CBS por regime em produção   | NT 2026.005 v1.01         | kaycabral/dfe#3 | aberto |
| 2027-01-01 | IBS/CBS na NFS-e dos serviços gerais do Simples Nacional | NT SE/CGNFS-e 009 v1.02   | oilio#316       | aberto |
| 2027-03-01 | IBS/CBS obrigatório na NF-e/NFC-e do Simples Nacional    | NT 2025.002 / NT 2026.005 | oilio#305       | aberto |
