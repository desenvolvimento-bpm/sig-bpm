-- A chave de rateio Logística (20/12/2026, base teste 3600, pedido do Adão: "quero criar o tipo de Rateio 'Logística', que rateia entre
-- matriz e filial conforme o volume expedido"). Só o valor novo do tipo: a regra vem na migração seguinte (o valor novo de um tipo
-- só se usa depois de gravado).
ALTER TYPE "BaldeAlocacao" ADD VALUE IF NOT EXISTS 'LOGISTICA';
