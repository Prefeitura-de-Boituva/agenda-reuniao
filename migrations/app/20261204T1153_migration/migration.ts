#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/803a9a0f3a939df625987fc8f89872ced4562df6549ac8009e51eb61cbe5baa2/contract';
import endContract from '../../snapshots/803a9a0f3a939df625987fc8f89872ced4562df6549ac8009e51eb61cbe5baa2/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/eeb525f4604698103fccffc85c1f42d4cd7567d0df1a75d4bcdb2b7b7ad264f9/contract';
import startContract from '../../snapshots/eeb525f4604698103fccffc85c1f42d4cd7567d0df1a75d4bcdb2b7b7ad264f9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'agendamento',
        constraint: 'agendamento_departamento_check_86dea612',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'agendamento',
        constraint: 'agendamento_departamento_check_b8430444',
        expression:
          "\"departamento\" IN ('Chefia de Gabinete', 'Secretaria Municipal Governo e Planejamento Estratégico', 'Secretaria Municipal de Assuntos Jurídicos', 'Secretaria Municipal Administração, Gestão e Equipe Públicos', 'Secretaria Municipal Fazenda, Desenvolvimento Econômico e Finanças', 'Secretaria Municipal Turismo, Juventude e Empreendedorismo', 'Secretaria Municipal Obras Públicas', 'Secretaria Municipal Planejamento Urbano e Habitação', 'Dívida Ativa', 'Comitê')",
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
