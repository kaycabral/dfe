/**
 * SEFAZ web service endpoints (layout 4.00) for every state, NF-e (model 55)
 * and NFC-e (model 65). Each state points to its authorizer: its own SEFAZ,
 * SVRS or SVAN. Compiled from nfephp-org/sped-nfe and cross-checked with ACBr;
 * AM NFC-e homologation and QR Code bases follow portalnfce.sefaz.am.gov.br.
 */
export const ENDPOINTS = {
  "authorizers": {
    "SVRS": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfe.svrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery": "https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status": "https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event": "https://nfe.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding": "https://nfe.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
        "homologation": {
          "authorization":
            "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status":
            "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event": "https://nfe-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding":
            "https://nfe-homologacao.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfce.svrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery": "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status": "https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event": "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding": "https://nfce.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
        "homologation": {
          "authorization":
            "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status":
            "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event": "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding":
            "https://nfce-homologacao.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
      },
    },
    "AM": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefaz.am.gov.br/services2/services/NfeAutorizacao4",
          "authorizationResult":
            "https://nfe.sefaz.am.gov.br/services2/services/NfeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefaz.am.gov.br/services2/services/NfeConsulta4",
          "status": "https://nfe.sefaz.am.gov.br/services2/services/NfeStatusServico4",
          "event": "https://nfe.sefaz.am.gov.br/services2/services/RecepcaoEvento4",
          "numberVoiding": "https://nfe.sefaz.am.gov.br/services2/services/NfeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homnfe.sefaz.am.gov.br/services2/services/NfeAutorizacao4",
          "authorizationResult":
            "https://homnfe.sefaz.am.gov.br/services2/services/NfeRetAutorizacao4",
          "protocolQuery": "https://homnfe.sefaz.am.gov.br/services2/services/NfeConsulta4",
          "status": "https://homnfe.sefaz.am.gov.br/services2/services/NfeStatusServico4",
          "event": "https://homnfe.sefaz.am.gov.br/services2/services/RecepcaoEvento4",
          "numberVoiding": "https://homnfe.sefaz.am.gov.br/services2/services/NfeInutilizacao4",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeAutorizacao4",
          "authorizationResult":
            "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeRetAutorizacao4",
          "protocolQuery": "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeConsulta4",
          "status": "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4",
          "event": "https://nfce.sefaz.am.gov.br/nfce-services/services/RecepcaoEvento4",
          "numberVoiding": "https://nfce.sefaz.am.gov.br/nfce-services/services/NfeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeAutorizacao4",
          "authorizationResult":
            "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeRetAutorizacao4",
          "protocolQuery": "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeConsulta4",
          "status": "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4",
          "event": "https://homnfce.sefaz.am.gov.br/nfce-services/services/RecepcaoEvento4",
          "numberVoiding":
            "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeInutilizacao4",
        },
      },
    },
    "BA": {
      "nfe": {
        "production": {
          "authorization":
            "https://nfe.sefaz.ba.gov.br/webservices/NFeAutorizacao4/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfe.sefaz.ba.gov.br/webservices/NFeRetAutorizacao4/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://nfe.sefaz.ba.gov.br/webservices/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx",
          "status":
            "https://nfe.sefaz.ba.gov.br/webservices/NFeStatusServico4/NFeStatusServico4.asmx",
          "event":
            "https://nfe.sefaz.ba.gov.br/webservices/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
          "numberVoiding":
            "https://nfe.sefaz.ba.gov.br/webservices/NFeInutilizacao4/NFeInutilizacao4.asmx",
        },
        "homologation": {
          "authorization":
            "https://hnfe.sefaz.ba.gov.br/webservices/NFeAutorizacao4/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://hnfe.sefaz.ba.gov.br/webservices/NFeRetAutorizacao4/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://hnfe.sefaz.ba.gov.br/webservices/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx",
          "status":
            "https://hnfe.sefaz.ba.gov.br/webservices/NFeStatusServico4/NFeStatusServico4.asmx",
          "event":
            "https://hnfe.sefaz.ba.gov.br/webservices/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
          "numberVoiding":
            "https://hnfe.sefaz.ba.gov.br/webservices/NFeInutilizacao4/NFeInutilizacao4.asmx",
        },
      },
    },
    "GO": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefaz.go.gov.br/nfe/services/NFeAutorizacao4",
          "authorizationResult": "https://nfe.sefaz.go.gov.br/nfe/services/NFeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4",
          "status": "https://nfe.sefaz.go.gov.br/nfe/services/NFeStatusServico4",
          "event": "https://nfe.sefaz.go.gov.br/nfe/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfe.sefaz.go.gov.br/nfe/services/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homolog.sefaz.go.gov.br/nfe/services/NFeAutorizacao4",
          "authorizationResult": "https://homolog.sefaz.go.gov.br/nfe/services/NFeRetAutorizacao4",
          "protocolQuery": "https://homolog.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4",
          "status": "https://homolog.sefaz.go.gov.br/nfe/services/NFeStatusServico4",
          "event": "https://homolog.sefaz.go.gov.br/nfe/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://homolog.sefaz.go.gov.br/nfe/services/NFeInutilizacao4",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfe.sefaz.go.gov.br/nfe/services/NFeAutorizacao4",
          "authorizationResult": "https://nfe.sefaz.go.gov.br/nfe/services/NFeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4",
          "status": "https://nfe.sefaz.go.gov.br/nfe/services/NFeStatusServico4",
          "event": "https://nfe.sefaz.go.gov.br/nfe/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfe.sefaz.go.gov.br/nfe/services/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homolog.sefaz.go.gov.br/nfe/services/NFeAutorizacao4",
          "authorizationResult": "https://homolog.sefaz.go.gov.br/nfe/services/NFeRetAutorizacao4",
          "protocolQuery": "https://homolog.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4",
          "status": "https://homolog.sefaz.go.gov.br/nfe/services/NFeStatusServico4",
          "event": "https://homolog.sefaz.go.gov.br/nfe/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://homolog.sefaz.go.gov.br/nfe/services/NFeInutilizacao4",
        },
      },
    },
    "SVAN": {
      "nfe": {
        "production": {
          "authorization":
            "https://www.sefazvirtual.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://www.sefazvirtual.fazenda.gov.br/NFeRetAutorizacao4/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://www.sefazvirtual.fazenda.gov.br/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx",
          "status":
            "https://www.sefazvirtual.fazenda.gov.br/NFeStatusServico4/NFeStatusServico4.asmx",
          "event":
            "https://www.sefazvirtual.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
          "numberVoiding":
            "https://www.sefazvirtual.fazenda.gov.br/NFeInutilizacao4/NFeInutilizacao4.asmx",
        },
        "homologation": {
          "authorization":
            "https://hom.sefazvirtual.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://hom.sefazvirtual.fazenda.gov.br/NFeRetAutorizacao4/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://hom.sefazvirtual.fazenda.gov.br/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx",
          "status":
            "https://hom.sefazvirtual.fazenda.gov.br/NFeStatusServico4/NFeStatusServico4.asmx",
          "event":
            "https://hom.sefazvirtual.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
          "numberVoiding":
            "https://hom.sefazvirtual.fazenda.gov.br/NFeInutilizacao4/NFeInutilizacao4.asmx",
        },
      },
    },
    "MG": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.fazenda.mg.gov.br/nfe2/services/NFeAutorizacao4",
          "authorizationResult": "https://nfe.fazenda.mg.gov.br/nfe2/services/NFeRetAutorizacao4",
          "protocolQuery": "https://nfe.fazenda.mg.gov.br/nfe2/services/NFeConsultaProtocolo4",
          "status": "https://nfe.fazenda.mg.gov.br/nfe2/services/NFeStatusServico4",
          "event": "https://nfe.fazenda.mg.gov.br/nfe2/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfe.fazenda.mg.gov.br/nfe2/services/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://hnfe.fazenda.mg.gov.br/nfe2/services/NFeAutorizacao4",
          "authorizationResult": "https://hnfe.fazenda.mg.gov.br/nfe2/services/NFeRetAutorizacao4",
          "protocolQuery": "https://hnfe.fazenda.mg.gov.br/nfe2/services/NFeConsultaProtocolo4",
          "status": "https://hnfe.fazenda.mg.gov.br/nfe2/services/NFeStatusServico4",
          "event": "https://hnfe.fazenda.mg.gov.br/nfe2/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://hnfe.fazenda.mg.gov.br/nfe2/services/NFeInutilizacao4",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.fazenda.mg.gov.br/nfce/services/NFeAutorizacao4",
          "authorizationResult": "https://nfce.fazenda.mg.gov.br/nfce/services/NFeRetAutorizacao4",
          "protocolQuery": "https://nfce.fazenda.mg.gov.br/nfce/services/NFeConsultaProtocolo4",
          "status": "https://nfce.fazenda.mg.gov.br/nfce/services/NFeStatusServico4",
          "event": "https://nfce.fazenda.mg.gov.br/nfce/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfce.fazenda.mg.gov.br/nfce/services/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeAutorizacao4",
          "authorizationResult": "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeRetAutorizacao4",
          "protocolQuery": "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeConsultaProtocolo4",
          "status": "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeStatusServico4",
          "event": "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://hnfce.fazenda.mg.gov.br/nfce/services/NFeInutilizacao4",
        },
      },
    },
    "MS": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefaz.ms.gov.br/ws/NFeAutorizacao4",
          "authorizationResult": "https://nfe.sefaz.ms.gov.br/ws/NFeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4",
          "status": "https://nfe.sefaz.ms.gov.br/ws/NFeStatusServico4",
          "event": "https://nfe.sefaz.ms.gov.br/ws/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfe.sefaz.ms.gov.br/ws/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://hom.nfe.sefaz.ms.gov.br/ws/NFeAutorizacao4",
          "authorizationResult": "https://hom.nfe.sefaz.ms.gov.br/ws/NFeRetAutorizacao4",
          "protocolQuery": "https://hom.nfe.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4",
          "status": "https://hom.nfe.sefaz.ms.gov.br/ws/NFeStatusServico4",
          "event": "https://hom.nfe.sefaz.ms.gov.br/ws/NFeRecepcaoEvento4",
          "numberVoiding": "https://hom.nfe.sefaz.ms.gov.br/ws/NFeInutilizacao4",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.sefaz.ms.gov.br/ws/NFeAutorizacao4",
          "authorizationResult": "https://nfce.sefaz.ms.gov.br/ws/NFeRetAutorizacao4",
          "protocolQuery": "https://nfce.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4",
          "status": "https://nfce.sefaz.ms.gov.br/ws/NFeStatusServico4",
          "event": "https://nfce.sefaz.ms.gov.br/ws/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfce.sefaz.ms.gov.br/ws/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://hom.nfce.sefaz.ms.gov.br/ws/NFeAutorizacao4",
          "authorizationResult": "https://hom.nfce.sefaz.ms.gov.br/ws/NFeRetAutorizacao4",
          "protocolQuery": "https://hom.nfce.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4",
          "status": "https://hom.nfce.sefaz.ms.gov.br/ws/NFeStatusServico4",
          "event": "https://hom.nfce.sefaz.ms.gov.br/ws/NFeRecepcaoEvento4",
          "numberVoiding": "https://hom.nfce.sefaz.ms.gov.br/ws/NFeInutilizacao4",
        },
      },
    },
    "MT": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefaz.mt.gov.br/nfews/v2/services/NfeAutorizacao4",
          "authorizationResult": "https://nfe.sefaz.mt.gov.br/nfews/v2/services/NfeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefaz.mt.gov.br/nfews/v2/services/NfeConsulta4",
          "status": "https://nfe.sefaz.mt.gov.br/nfews/v2/services/NfeStatusServico4",
          "event": "https://nfe.sefaz.mt.gov.br/nfews/v2/services/RecepcaoEvento4",
          "numberVoiding": "https://nfe.sefaz.mt.gov.br/nfews/v2/services/NfeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/NfeAutorizacao4",
          "authorizationResult":
            "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/NfeRetAutorizacao4",
          "protocolQuery": "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/NfeConsulta4",
          "status": "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/NfeStatusServico4",
          "event": "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/RecepcaoEvento4",
          "numberVoiding": "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/NfeInutilizacao4",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeAutorizacao4",
          "authorizationResult": "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeRetAutorizacao4",
          "protocolQuery": "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeConsulta4",
          "status": "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeStatusServico4",
          "event": "https://nfce.sefaz.mt.gov.br/nfcews/services/RecepcaoEvento4",
          "numberVoiding": "https://nfce.sefaz.mt.gov.br/nfcews/services/NfeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeAutorizacao4",
          "authorizationResult":
            "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeRetAutorizacao4",
          "protocolQuery": "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeConsulta4",
          "status": "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeStatusServico4",
          "event": "https://homologacao.sefaz.mt.gov.br/nfcews/services/RecepcaoEvento4",
          "numberVoiding": "https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeInutilizacao4",
        },
      },
    },
    "PE": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeAutorizacao4",
          "authorizationResult":
            "https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeConsultaProtocolo4",
          "status": "https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeStatusServico4",
          "event": "https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeInutilizacao4",
        },
        "homologation": {
          "authorization":
            "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeAutorizacao4",
          "authorizationResult":
            "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeRetAutorizacao4",
          "protocolQuery":
            "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeConsultaProtocolo4",
          "status": "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeStatusServico4",
          "event": "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeRecepcaoEvento4",
          "numberVoiding":
            "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeInutilizacao4",
        },
      },
    },
    "PR": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefa.pr.gov.br/nfe/NFeAutorizacao4",
          "authorizationResult": "https://nfe.sefa.pr.gov.br/nfe/NFeRetAutorizacao4",
          "protocolQuery": "https://nfe.sefa.pr.gov.br/nfe/NFeConsultaProtocolo4",
          "status": "https://nfe.sefa.pr.gov.br/nfe/NFeStatusServico4",
          "event": "https://nfe.sefa.pr.gov.br/nfe/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfe.sefa.pr.gov.br/nfe/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeAutorizacao4",
          "authorizationResult": "https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeRetAutorizacao4",
          "protocolQuery": "https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeConsultaProtocolo4",
          "status": "https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeStatusServico4",
          "event": "https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeRecepcaoEvento4",
          "numberVoiding": "https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeInutilizacao4",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.sefa.pr.gov.br/nfce/NFeAutorizacao4",
          "authorizationResult": "https://nfce.sefa.pr.gov.br/nfce/NFeRetAutorizacao4",
          "protocolQuery": "https://nfce.sefa.pr.gov.br/nfce/NFeConsultaProtocolo4",
          "status": "https://nfce.sefa.pr.gov.br/nfce/NFeStatusServico4",
          "event": "https://nfce.sefa.pr.gov.br/nfce/NFeRecepcaoEvento4",
          "numberVoiding": "https://nfce.sefa.pr.gov.br/nfce/NFeInutilizacao4",
        },
        "homologation": {
          "authorization": "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeAutorizacao4",
          "authorizationResult": "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeRetAutorizacao4",
          "protocolQuery": "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeConsultaProtocolo4",
          "status": "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeStatusServico4",
          "event": "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeRecepcaoEvento4",
          "numberVoiding": "https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeInutilizacao4",
        },
      },
    },
    "RS": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.sefazrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfe.sefazrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery": "https://nfe.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status": "https://nfe.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event": "https://nfe.sefazrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding": "https://nfe.sefazrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
        "homologation": {
          "authorization":
            "https://nfe-homologacao.sefazrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfe-homologacao.sefazrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://nfe-homologacao.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status":
            "https://nfe-homologacao.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event":
            "https://nfe-homologacao.sefazrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding":
            "https://nfe-homologacao.sefazrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.sefazrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfce.sefazrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery": "https://nfce.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status": "https://nfce.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event": "https://nfce.sefazrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding":
            "https://nfce.sefazrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
        "homologation": {
          "authorization":
            "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
          "status":
            "https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
          "event":
            "https://nfce-homologacao.sefazrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
          "numberVoiding":
            "https://nfce-homologacao.sefazrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
        },
      },
    },
    "SP": {
      "nfe": {
        "production": {
          "authorization": "https://nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx",
          "authorizationResult": "https://nfe.fazenda.sp.gov.br/ws/nferetautorizacao4.asmx",
          "protocolQuery": "https://nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx",
          "status": "https://nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx",
          "event": "https://nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx",
          "numberVoiding": "https://nfe.fazenda.sp.gov.br/ws/nfeinutilizacao4.asmx",
        },
        "homologation": {
          "authorization": "https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx",
          "authorizationResult":
            "https://homologacao.nfe.fazenda.sp.gov.br/ws/nferetautorizacao4.asmx",
          "protocolQuery":
            "https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx",
          "status": "https://homologacao.nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx",
          "event": "https://homologacao.nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx",
          "numberVoiding": "https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeinutilizacao4.asmx",
        },
      },
      "nfce": {
        "production": {
          "authorization": "https://nfce.fazenda.sp.gov.br/ws/NFeAutorizacao4.asmx",
          "authorizationResult": "https://nfce.fazenda.sp.gov.br/ws/NFeRetAutorizacao4.asmx",
          "protocolQuery": "https://nfce.fazenda.sp.gov.br/ws/NFeConsultaProtocolo4.asmx",
          "status": "https://nfce.fazenda.sp.gov.br/ws/NFeStatusServico4.asmx",
          "event": "https://nfce.fazenda.sp.gov.br/ws/NFeRecepcaoEvento4.asmx",
          "numberVoiding": "https://nfce.fazenda.sp.gov.br/ws/NFeInutilizacao4.asmx",
        },
        "homologation": {
          "authorization": "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeAutorizacao4.asmx",
          "authorizationResult":
            "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeRetAutorizacao4.asmx",
          "protocolQuery":
            "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeConsultaProtocolo4.asmx",
          "status": "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeStatusServico4.asmx",
          "event": "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeRecepcaoEvento4.asmx",
          "numberVoiding": "https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeInutilizacao4.asmx",
        },
      },
    },
  },
  "states": {
    "AC": {
      "code": 12,
      "utcOffsetMinutes": -300,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.sefaznet.ac.gov.br/nfce/qrcode",
          "homologation": "http://www.hml.sefaznet.ac.gov.br/nfce/qrcode",
        },
        "lookupUrl": {
          "production": "www.sefaznet.ac.gov.br/nfce/consulta",
          "homologation": "www.sefaznet.ac.gov.br/nfce/consulta",
        },
      },
    },
    "AL": {
      "code": 27,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://nfce.sefaz.al.gov.br/QRCode/consultarNFCe.jsp",
          "homologation": "http://nfce.sefaz.al.gov.br/QRCode/consultarNFCe.jsp",
        },
        "lookupUrl": {
          "production": "www.sefaz.al.gov.br/nfce/consulta",
          "homologation": "www.sefaz.al.gov.br/nfce/consulta",
        },
      },
    },
    "AM": {
      "code": 13,
      "utcOffsetMinutes": -240,
      "nfe": {
        "authorizer": "AM",
      },
      "nfce": {
        "authorizer": "AM",
        "qrCodeUrl": {
          "production": "https://sistemas.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp",
          "homologation": "https://sistemas.sefaz.am.gov.br/nfceweb-hom/consultarNFCe.jsp",
        },
        "lookupUrl": {
          "production": "www.sefaz.am.gov.br/nfce/consulta",
          "homologation": "www.sefaz.am.gov.br/nfce/consulta",
        },
      },
    },
    "AP": {
      "code": 16,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "https://www.sefaz.ap.gov.br/nfce/nfcep.php",
          "homologation": "https://www.sefaz.ap.gov.br/nfcehml/nfce.php",
        },
        "lookupUrl": {
          "production": "www.sefaz.ap.gov.br/nfce/consulta",
          "homologation": "www.sefaz.ap.gov.br/nfce/consulta",
        },
      },
    },
    "BA": {
      "code": 29,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "BA",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://nfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx",
          "homologation": "http://hnfe.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx",
        },
        "lookupUrl": {
          "production": "http://www.sefaz.ba.gov.br/nfce/consulta",
          "homologation": "http://hinternet.sefaz.ba.gov.br/nfce/consulta",
        },
      },
    },
    "CE": {
      "code": 23,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://nfce.sefaz.ce.gov.br/pages/ShowNFCe.html",
          "homologation": "http://nfceh.sefaz.ce.gov.br/pages/ShowNFCe.html",
        },
        "lookupUrl": {
          "production": "www.sefaz.ce.gov.br/nfce/consulta",
          "homologation": "www.sefaz.ce.gov.br/nfce/consulta",
        },
      },
    },
    "DF": {
      "code": 53,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.fazenda.df.gov.br/nfce/qrcode",
          "homologation": "http://dec.fazenda.df.gov.br/ConsultarNFCe.aspx",
        },
        "lookupUrl": {
          "production": "www.fazenda.df.gov.br/nfce/consulta",
          "homologation": "www.fazenda.df.gov.br/nfce/consulta",
        },
      },
    },
    "ES": {
      "code": 32,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://app.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx",
          "homologation": "http://homologacao.sefaz.es.gov.br/ConsultaNFCe/qrcode.aspx",
        },
        "lookupUrl": {
          "production": "www.sefaz.es.gov.br/nfce/consulta",
          "homologation": "www.sefaz.es.gov.br/nfce/consulta",
        },
      },
    },
    "GO": {
      "code": 52,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "GO",
      },
      "nfce": {
        "authorizer": "GO",
        "qrCodeUrl": {
          "production": "https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe",
          "homologation": "https://nfewebhomolog.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe",
        },
        "lookupUrl": {
          "production": "www.sefaz.go.gov.br/nfce/consulta",
          "homologation": "www.nfce.go.gov.br/post/ver/214413/consulta-nfc-e-homologacao",
        },
      },
    },
    "MA": {
      "code": 21,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVAN",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp",
          "homologation": "http://www.hom.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp",
        },
        "lookupUrl": {
          "production": "www.sefaz.ma.gov.br/nfce/consulta",
          "homologation": "www.sefaz.ma.gov.br/nfce/consulta",
        },
      },
    },
    "MG": {
      "code": 31,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "MG",
      },
      "nfce": {
        "authorizer": "MG",
        "qrCodeUrl": {
          "production": "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml",
          "homologation": "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml",
        },
        "lookupUrl": {
          "production": "https://portalsped.fazenda.mg.gov.br/portalnfce",
          "homologation": "https://hportalsped.fazenda.mg.gov.br/portalnfce",
        },
      },
    },
    "MS": {
      "code": 50,
      "utcOffsetMinutes": -240,
      "nfe": {
        "authorizer": "MS",
      },
      "nfce": {
        "authorizer": "MS",
        "qrCodeUrl": {
          "production": "http://www.dfe.ms.gov.br/nfce/qrcode",
          "homologation": "http://www.dfe.ms.gov.br/nfce/qrcode",
        },
        "lookupUrl": {
          "production": "http://www.dfe.ms.gov.br/nfce/consulta",
          "homologation": "http://www.dfe.ms.gov.br/nfce/consulta",
        },
      },
    },
    "MT": {
      "code": 51,
      "utcOffsetMinutes": -240,
      "nfe": {
        "authorizer": "MT",
      },
      "nfce": {
        "authorizer": "MT",
        "qrCodeUrl": {
          "production": "http://www.sefaz.mt.gov.br/nfce/consultanfce",
          "homologation": "http://homologacao.sefaz.mt.gov.br/nfce/consultanfce",
        },
        "lookupUrl": {
          "production": "http://www.sefaz.mt.gov.br/nfce/consultanfce",
          "homologation": "http://homologacao.sefaz.mt.gov.br/nfce/consultanfce",
        },
      },
    },
    "PA": {
      "code": 15,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "https://appnfc.sefa.pa.gov.br/portal/view/consultas/nfce/nfceForm.seam",
          "homologation":
            "https://appnfc.sefa.pa.gov.br/portal-homologacao/view/consultas/nfce/nfceForm.seam",
        },
        "lookupUrl": {
          "production": "www.sefa.pa.gov.br/nfce/consulta",
          "homologation": "www.sefa.pa.gov.br/nfce/consulta",
        },
      },
    },
    "PB": {
      "code": 25,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.sefaz.pb.gov.br/nfce",
          "homologation": "http://www.sefaz.pb.gov.br/nfcehom",
        },
        "lookupUrl": {
          "production": "www.sefaz.pb.gov.br/nfce/consulta",
          "homologation": "www.sefaz.pb.gov.br/nfcehom",
        },
      },
    },
    "PE": {
      "code": 26,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "PE",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://nfce.sefaz.pe.gov.br/nfce/consulta",
          "homologation": "http://nfcehomolog.sefaz.pe.gov.br/nfce/consulta",
        },
        "lookupUrl": {
          "production": "nfce.sefaz.pe.gov.br/nfce/consulta",
          "homologation": "nfce.sefaz.pe.gov.br/nfce/consulta",
        },
      },
    },
    "PI": {
      "code": 22,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.sefaz.pi.gov.br/nfce/qrcode",
          "homologation": "http://www.sefaz.pi.gov.br/nfce/qrcode",
        },
        "lookupUrl": {
          "production": "www.sefaz.pi.gov.br/nfce/consulta",
          "homologation": "www.sefaz.pi.gov.br/nfce/consulta",
        },
      },
    },
    "PR": {
      "code": 41,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "PR",
      },
      "nfce": {
        "authorizer": "PR",
        "qrCodeUrl": {
          "production": "http://www.fazenda.pr.gov.br/nfce/qrcode",
          "homologation": "http://www.fazenda.pr.gov.br/nfce/qrcode",
        },
        "lookupUrl": {
          "production": "http://www.fazenda.pr.gov.br/nfce/consulta",
          "homologation": "http://www.fazenda.pr.gov.br/nfce/consulta",
        },
      },
    },
    "RJ": {
      "code": 33,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode",
          "homologation": "http://www4.fazenda.rj.gov.br/consultaNFCe/QRCode",
        },
        "lookupUrl": {
          "production": "www.fazenda.rj.gov.br/nfce/consulta",
          "homologation": "www.fazenda.rj.gov.br/nfce/consulta",
        },
      },
    },
    "RN": {
      "code": 24,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://nfce.set.rn.gov.br/consultarNFCe.aspx",
          "homologation": "http://hom.nfce.set.rn.gov.br/consultarNFCe.aspx",
        },
        "lookupUrl": {
          "production": "www.set.rn.gov.br/nfce/consulta",
          "homologation": "www.set.rn.gov.br/nfce/consulta",
        },
      },
    },
    "RO": {
      "code": 11,
      "utcOffsetMinutes": -240,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp",
          "homologation": "http://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp",
        },
        "lookupUrl": {
          "production": "www.sefin.ro.gov.br/nfce/consulta",
          "homologation": "www.sefin.ro.gov.br/nfce/consulta",
        },
      },
    },
    "RR": {
      "code": 14,
      "utcOffsetMinutes": -240,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "https://www.sefaz.rr.gov.br/servlet/qrcode",
          "homologation": "http://200.174.88.103:8080/nfce/servlet/qrcode",
        },
        "lookupUrl": {
          "production": "www.sefaz.rr.gov.br/nfce/consulta",
          "homologation": "www.sefaz.rr.gov.br/nfce/consulta",
        },
      },
    },
    "RS": {
      "code": 43,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "RS",
      },
      "nfce": {
        "authorizer": "RS",
        "qrCodeUrl": {
          "production": "https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx",
          "homologation": "https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx",
        },
        "lookupUrl": {
          "production": "www.sefaz.rs.gov.br/nfce/consulta",
          "homologation": "www.sefaz.rs.gov.br/nfce/consulta",
        },
      },
    },
    "SC": {
      "code": 42,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "https://sat.sef.sc.gov.br/nfce/consulta",
          "homologation": "https://hom.sat.sef.sc.gov.br/nfce/consulta",
        },
        "lookupUrl": {
          "production": "https://sat.sef.sc.gov.br/nfce/consulta",
          "homologation": "https://hom.sat.sef.sc.gov.br/nfce/consulta",
        },
      },
    },
    "SE": {
      "code": 28,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.nfce.se.gov.br/nfce/qrcode",
          "homologation": "http://www.hom.nfe.se.gov.br/nfce/qrcode",
        },
        "lookupUrl": {
          "production": "http://www.nfce.se.gov.br/nfce/consulta",
          "homologation": "http://www.hom.nfe.se.gov.br/nfce/consulta",
        },
      },
    },
    "SP": {
      "code": 35,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SP",
      },
      "nfce": {
        "authorizer": "SP",
        "qrCodeUrl": {
          "production": "https://www.nfce.fazenda.sp.gov.br/qrcode",
          "homologation": "https://www.homologacao.nfce.fazenda.sp.gov.br/qrcode",
        },
        "lookupUrl": {
          "production": "https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica",
          "homologation": "https://www.homologacao.nfce.fazenda.sp.gov.br/NFCeConsultaPublica",
        },
      },
    },
    "TO": {
      "code": 17,
      "utcOffsetMinutes": -180,
      "nfe": {
        "authorizer": "SVRS",
      },
      "nfce": {
        "authorizer": "SVRS",
        "qrCodeUrl": {
          "production": "http://www.sefaz.to.gov.br/nfce/qrcode",
          "homologation": "http://homologacao.sefaz.to.gov.br/nfce/qrcode",
        },
        "lookupUrl": {
          "production": "www.sefaz.to.gov.br/nfce/consulta",
          "homologation": "http://homologacao.sefaz.to.gov.br/nfce/consulta.jsf",
        },
      },
    },
  },
  "contingency": {
    "SVC-AN": {
      "states": [
        "AC",
        "AL",
        "AP",
        "CE",
        "DF",
        "ES",
        "MG",
        "PA",
        "PB",
        "PI",
        "RJ",
        "RN",
        "RO",
        "RR",
        "RS",
        "SC",
        "SE",
        "SP",
        "TO",
      ],
      "production": {
        "authorization":
          "https://www.sefazvirtual.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx",
        "authorizationResult":
          "https://www.sefazvirtual.fazenda.gov.br/NFeRetAutorizacao4/NFeRetAutorizacao4.asmx",
        "protocolQuery":
          "https://www.sefazvirtual.fazenda.gov.br/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx",
        "status":
          "https://www.sefazvirtual.fazenda.gov.br/NFeStatusServico4/NFeStatusServico4.asmx",
        "event":
          "https://www.sefazvirtual.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
        "numberVoiding":
          "https://www.sefazvirtual.fazenda.gov.br/NFeInutilizacao4/NFeInutilizacao4.asmx",
      },
      "homologation": {
        "authorization":
          "https://hom.sefazvirtual.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx",
        "authorizationResult":
          "https://hom.sefazvirtual.fazenda.gov.br/NFeRetAutorizacao4/NFeRetAutorizacao4.asmx",
        "protocolQuery":
          "https://hom.sefazvirtual.fazenda.gov.br/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx",
        "status":
          "https://hom.sefazvirtual.fazenda.gov.br/NFeStatusServico4/NFeStatusServico4.asmx",
        "event":
          "https://hom.sefazvirtual.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
        "numberVoiding":
          "https://hom.sefazvirtual.fazenda.gov.br/NFeInutilizacao4/NFeInutilizacao4.asmx",
      },
    },
    "SVC-RS": {
      "states": [
        "AM",
        "BA",
        "GO",
        "MA",
        "MS",
        "MT",
        "PE",
        "PR",
      ],
      "production": {
        "authorization": "https://nfe.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
        "authorizationResult":
          "https://nfe.svrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
        "protocolQuery": "https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
        "status": "https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
        "event": "https://nfe.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
        "numberVoiding": "https://nfe.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
      },
      "homologation": {
        "authorization":
          "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
        "authorizationResult":
          "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeRetAutorizacao/NFeRetAutorizacao4.asmx",
        "protocolQuery": "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx",
        "status":
          "https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx",
        "event": "https://nfe-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
        "numberVoiding":
          "https://nfe-homologacao.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx",
      },
    },
  },
  "national": {
    "production": {
      "event": "https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
      "distribution": "https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx",
    },
    "homologation": {
      "event": "https://hom1.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
      "distribution": "https://hom1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx",
    },
  },
} as const;
