#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/25de9c851d55d78991dcdae251cf4be115de4d066731a443a0998c832d831dfa/contract';
import endContract from '../../snapshots/25de9c851d55d78991dcdae251cf4be115de4d066731a443a0998c832d831dfa/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/803a9a0f3a939df625987fc8f89872ced4562df6549ac8009e51eb61cbe5baa2/contract';
import startContract from '../../snapshots/803a9a0f3a939df625987fc8f89872ced4562df6549ac8009e51eb61cbe5baa2/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, rawSql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'agendamento',
        constraint: 'agendamento_departamento_check_b8430444',
      }),
      // Renomeia os departamentos antigos nas reservas já gravadas. Precisa
      // rodar depois do DROP do CHECK antigo (que ainda lista os nomes velhos)
      // e antes do ADD do novo CHECK (que só aceita os nomes novos), senão o
      // ADD falha ao validar as linhas históricas. `rawSql` porque os valores
      // antigos já não existem no enum do contrato de destino — o builder
      // tipado não os expressaria.
      rawSql({
        id: 'agendamento.departamento.rename_88',
        label:
          'Renomeia departamentos antigos (Governo e Administração) nas reservas existentes',
        operationClass: 'data',
        target: {
          id: 'postgres',
          details: {
            schema: 'public',
            objectType: 'table',
            name: 'agendamento',
            table: 'agendamento',
          },
        },
        precheck: [],
        execute: [
          {
            description:
              'renomeia "Secretaria Municipal Governo e Planejamento Estratégico"',
            sql: 'UPDATE "public"."agendamento" SET "departamento" = $1 WHERE "departamento" = $2',
            params: [
              'Secretaria Municipal de Governo e Planejamento Estratégico',
              'Secretaria Municipal Governo e Planejamento Estratégico',
            ],
          },
          {
            description:
              'renomeia "Secretaria Municipal Administração, Gestão e Equipe Públicos"',
            sql: 'UPDATE "public"."agendamento" SET "departamento" = $1 WHERE "departamento" = $2',
            params: [
              'Secretaria Municipal de Administração, Gestão e Equipamentos Públicos',
              'Secretaria Municipal Administração, Gestão e Equipe Públicos',
            ],
          },
        ],
        postcheck: [],
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'agendamento',
        constraint: 'agendamento_departamento_check_3aec0075',
        expression:
          "\"departamento\" IN ('Chefia de Gabinete', 'Secretaria Municipal de Governo e Planejamento Estratégico', 'Secretaria Municipal de Assuntos Jurídicos', 'Secretaria Municipal de Administração, Gestão e Equipamentos Públicos', 'Secretaria Municipal Fazenda, Desenvolvimento Econômico e Finanças', 'Secretaria Municipal Turismo, Juventude e Empreendedorismo', 'Secretaria Municipal Obras Públicas', 'Secretaria Municipal Planejamento Urbano e Habitação', 'Dívida Ativa', 'Comitê', 'Secretaria Municipal de Assistência Social, Cidadania e Inclusão', 'Secretaria Municipal de Cultura e Economia Criativa', 'Secretaria Municipal da Educação', 'Secretaria Municipal de Esportes', 'Secretaria de Meio Ambiente, Parques e Bem-Estar Animal', 'Secretaria Municipal de Comunicação', 'Secretaria Municipal de Saúde', 'Secretaria Municipal de Serviços', 'Secretaria Municipal de Segurança Pública', 'Secretaria Municipal de Trânsito e Mobilidade Urbana')",
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
