# Agenda de Reuniões

Aplicação web da Prefeitura de Boituva para reservar as salas de reunião.
Substitui o controle em papel: a pessoa consulta a semana, escolhe sala e
horário, e cancela a própria reserva com a senha que definiu ao agendar.

<p align="left">
<img src="https://img.shields.io/badge/cypress--axe-17202C?style=for-the-badge&logo=cypress&logoColor=white" alt="cypress-axe">
<img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
<img src="https://img.shields.io/badge/dotenv-ECD53F?style=for-the-badge&logo=dotenv&logoColor=black" alt="dotenv">
<img src="https://img.shields.io/badge/ESLint-4B32C3?style=for-the-badge&logo=eslint&logoColor=white" alt="ESLint">
<img src="https://img.shields.io/badge/lucide--react-F56565?style=for-the-badge&logo=lucide&logoColor=white" alt="lucide-react">
<img src="https://img.shields.io/badge/Neon-00E599?style=for-the-badge&logo=neon&logoColor=black" alt="Neon">
<img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js">
<img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
<img src="https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma">
<img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React">
<img src="https://img.shields.io/badge/react--focus--lock-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="react-focus-lock">
<img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel">
<img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest">
</p>

**Versão:** 0.1.0 · **Status:** em produção (Vercel + Neon)

## 🧭 Sumário

[Visão rápida](#-visão-rápida) <br>
[Descrição](#-descrição) <br>
[Arquitetura](#-arquitetura) <br>
[Governança](#-governança) <br>
[Regras de negócio](#-regras-de-negócio) <br>
[Diagramas](#-diagramas) <br>
[Instalação](#-instalação) <br>
[Scripts](#-scripts) <br>
[Variáveis de ambiente](#-variáveis-de-ambiente) <br>
[Docker](#-docker) <br>
[Testes e CI](#-testes-e-ci) <br>
[Segurança](#-segurança)

## ⚡ Visão rápida

| Quero... | Vá para |
|---|---|
| Entender o que o app faz | [Descrição](#-descrição) |
| Rodar na minha máquina | [Instalação](#-instalação) |
| Entender as regras de horário e conflito | [Regras de negócio](#-regras-de-negócio) |
| Fazer deploy | [Docker](#-docker) |
| Abrir meu primeiro PR | [Contribuição](#-contribuição) |

## 📋 Descrição

Antes, a reserva das salas era feita no papel: cada secretaria anotava à mão e
ninguém tinha uma visão confiável da ocupação da semana. A Agenda de Reuniões
resolve isso. Qualquer servidor abre a grade semanal das salas Azul, Verde e
Amarela, escolhe um bloco de 30 minutos entre 08:00 e 17:00 e registra a
reserva com nome, departamento e uma senha pessoal.

O app é simples de propósito: não há cadastro de usuários nem trilha de
auditoria. A senha definida na criação é a única prova de autoria — sem ela, a
reserva não pode ser editada nem cancelada (issues #74 e #95).

> [!TIP]
> Esqueceu a senha? A aplicação não tem recuperação de senha nem tela de
> administração. Nesse caso, fale com o mantenedor do projeto.

As reservas com mais de oito meses são reportadas por uma rota interna de
retenção que roda sempre em *dry-run*: apagar de verdade exige mudança explícita
no código.

**Fluxo:** abrir a grade → escolher sala, data e horário → reservar com senha →
editar ou cancelar com a mesma senha → retenção de 8 meses (dry-run).

## 🏗️ Arquitetura

O Next.js (App Router) serve as páginas e os Route Handlers em
`src/app/api/`. As regras de negócio (conflito, fuso, senha, validações) são
funções puras em `src/lib/`, então dá para testá-las sem subir servidor.

O banco é acessado pelo Prisma no modelo contract-first: o contrato
`src/prisma/contract.prisma` gera `contract.json` e `contract.d.ts`
(versionados), e o cliente de runtime fica em `src/prisma/db.ts`, usando
`DATABASE_URL` com pool do PgBouncer. No navegador, o TanStack Query cacheia a
grade, o TanStack Form valida os modais e o TanStack Virtual renderiza os slots
do dia.

### 📁 Estrutura de pastas

```
agenda-reuniao/
├── src/
│   ├── app/            # páginas (/ e /grade), layouts e API routes
│   ├── components/     # layout/, schedule/ (modais), ui/, providers/
│   ├── lib/            # regras de negócio: fuso, conflito, senha, validações
│   └── prisma/         # contract.prisma, artefatos gerados, db.ts
├── migrations/         # migrations do Prisma (app/) + snapshots/
├── cypress/e2e/        # testes de UI (inclui acessibilidade com cypress-axe)
├── docs/               # documentação de regras de negócio
├── validacao/          # relatórios de teste manual
├── scripts/            # next-app-port.mjs (porta via APP_PORT)
├── Dockerfile · docker-compose.yml · docker-compose.prod.yml
├── prisma.config.ts    # CLI do Prisma (DIRECT_URL para DDL)
└── package.json
```

### 🗄️ Modelo de dados

| Onde | O que guarda |
|---|---|
| `public."Agendamento"` | as reservas: `nome`, `departamento`, `sala`, `data`, `horaInicio`/`horaFim` (`VarChar(5)`), `cancelamentoSenha` (hash, opcional) e `@@unique([sala, data, horaInicio])` |
| `public` (CHECKs) | "enums" impostos por constraint: `Sala` (3 valores) e `Departamento` (lista oficial da Prefeitura) |
| `prisma_contract` | tabela `marker` do Prisma: registra o hash do contrato aplicado em cada space (ex.: `app`) |

Não existe coluna de status: **cancelar é um delete físico**. A grade mostra só
reservas vivas, e reuniões encerradas somem da listagem.

## 🔑 Governança

Este projeto **não tem RBAC nem login de usuários**: a leitura é pública por
decisão de produto. O controle de acesso acontece por reserva.

Fonte da verdade: `src/lib/senhaCancelamento.ts`, `src/lib/agendamentos.ts` e
`src/app/api/agendamentos/[id]/route.ts`.

| Ator | Escopo | Ler grade | Editar/Cancelar | Rota interna |
|---|---|---|---|---|
| Visitante anônimo | Global | ✔ GET público | — | ✖ |
| Autor da reserva | Por objeto (senha da criação) | ✔ | senha confere → PUT/DELETE aceitos | ✖ |
| Reserva legada (sem hash) | Por departamento | ✔ | `isMesmoDepartamento` normalizado | ✖ |
| Cron/sistema | Bearer token | — | — | `Authorization: Bearer $CRON_SECRET` |

**Quem define as credenciais?** O próprio autor, no modal de criação (senha de
4 a 64 caracteres). É ela que destrava a edição e o cancelamento depois.

### 🛡️ Guards e respostas de negação

| Função | Onde | Negada com |
|---|---|---|
| `confereSenha` | `src/lib/senhaCancelamento.ts` | `false` → 403 "Senha incorreta para editar/cancelar este agendamento." |
| `validarDepartamento` | `src/lib/agendamentos.ts` | `{ valido: false }` → 403 com mensagem genérica (não revela o departamento de outras reservas) |
| `isMesmoDepartamento` | `src/lib/validations.ts` | fallback legado no PUT → 403 |
| `erroDaSenha` | `src/lib/senhaCancelamento.ts` | senha fora de 4–64 → 400 na criação |
| `autorizado` | `/api/internal/retencao-agendamentos` | token ausente/incorreto → 401 |

Todas as guards devolvem `Response.json` com o status HTTP; nenhuma lança
exceção. A checagem de credencial roda **depois** da validação de formato e
**antes** da de conflito, preservando a ordem das mensagens de erro.

## 🌳 Regras de negócio

A numeração (RN12–RN16) está em `docs/doc-Inicial.md`; as decisões vêm das
issues #20, #86 e #95.

- **Janela:** segunda a sexta, 08:00–17:00, na grade de 30 min, com duração
  mínima de 30 min (RN15).
- **RN16** — data passada é bloqueada em qualquer horário. **RN12** — horário
  já passado só barra no dia corrente.
- **RN13 — sobreposição estrita:** `inicio < fim_alheio && fim > inicio_alheio`
  (`src/lib/conflict.ts`). Reservas consecutivas não conflitam. Se duas
  requisições disputarem o mesmo horário, quem decide é a unique constraint
  (SQLSTATE `23505` → 409, em `src/prisma/errors.ts`).
- **Sala Verde sem almoço** (issue #86): 11:00–14:00 é bloqueado por regra
  (`getErroAlmocoSalaVerde`), sem criar "agendamento fantasma" no banco.
- **Sala Azul pausada na UI** (`SALAS_PAUSADAS`, em `src/lib/rooms.ts`): some
  das listas, mas a API continua aceitando a sala, para não quebrar integrações
  nem reservas existentes.
- **Edição com senha** (issue #95): `sala` e `data` são imutáveis no PUT; só
  `nome`, `departamento` e horário mudam.
- **Cancelamento:** reunião em andamento pode ser cancelada; reunião encerrada
  não (400, issue #20).
- **Retenção:** `MESES_RETENCAO = 8`; a rota interna só reporta (dry-run).

### 🕒 O ponto mais delicado: o fuso

Toda decisão sobre "hoje" vem de um relógio ancorado em Boituva, nunca dos
getters locais do processo:

```ts
// src/lib/fuso.ts — o fuso da agenda é o de Boituva, não o do processo
export const FUSO_AGENDA = "America/Sao_Paulo";

// src/lib/validations.ts — por que não usar new Date() cru:
// "em servidor serverless (UTC) os getters locais adiantariam o dia três
// horas e, entre 21h e 24h de Boituva, fariam o dia corrente virar amanhã"
function indiceDiaDaAgenda(agora: Date): number {
  return relogioDaAgenda(agora).indiceDia;
}
```

**O que isso garante:** RN12, RN16 e a âncora da grade `/grade` sempre usam o
calendário de `America/Sao_Paulo`, não importa o fuso do container (Docker) ou
da região serverless (a Vercel roda em UTC).

## 📊 Diagramas

### Como uma reserva é criada

```mermaid
flowchart TD
    A["POST /api/agendamentos"] --> B{"slot na grade?<br/>08:00–17:00 · 30 min · RN12/RN16"}
    B -- inválido --> R400["400 · mensagem da regra violada"]
    B -- ok --> C{"senha 4–64 caracteres?"}
    C -- não --> R400
    C -- sim --> D{"Sala Verde no almoço 11–14?"}
    D -- sim --> R400
    D -- não --> E{"conflito de sobreposição? RN13"}
    E -- sim --> R409["409 · horário ocupado"]
    E -- não --> F["hash scrypt da senha"]
    F --> G["INSERT em Agendamento"]
    G -- "corrida: unique sala+data+hora" --> R409
    G --> H["201 · resposta pública sem a senha"]
```

### Camadas e modelo de dados

```mermaid
flowchart LR
    subgraph CLI["Cliente"]
        PG["Páginas App Router<br/>/ e /grade"]
        TS["TanStack Query · Form · Virtual"]
    end
    subgraph SRV["API (Route Handlers)"]
        RT["/api/agendamentos<br/>/api/internal/retencao-agendamentos"]
        LB["src/lib/<br/>regras puras: fuso, conflito, senha"]
        PR["Prisma contract-first"]
    end
    DB[("Neon Postgres<br/>Agendamento · Sala · Departamento<br/>CHECKs + unique sala, data, horaInicio")]
    PG --> RT
    TS --> RT
    RT --> LB
    LB --> PR
    PR --> DB
```

### Editar ou cancelar com a senha

```mermaid
sequenceDiagram
    actor V as Visitante
    participant A as API /agendamentos/:id
    participant B as Banco
    V->>A: PUT ou DELETE { id, senha }
    A->>B: carrega Agendamento
    alt reunião já encerrada (DELETE)
        A-->>V: 400 · "Não é possível cancelar reserva já encerrada."
    else reserva tem hash de senha
        A->>A: confereSenha (scrypt + timingSafeEqual)
        alt senha confere
            A-->>V: 200 · editada ou removida
        else senha incorreta ou ausente
            A-->>V: 403 · "Senha incorreta..."
        end
    else reserva legada sem hash
        A->>A: isMesmoDepartamento (trim, minúsculas, sem acentos)
        alt mesmo departamento
            A-->>V: 200 · editada ou removida
        else não confere
            A-->>V: 403 · mensagem genérica
        end
    end
```

## 🚀 Instalação

**Você vai precisar de:** Node.js 24 (fixado em `.nvmrc` e `engines.node`), um
banco Neon (PostgreSQL ≥ 15) ou Postgres local via Docker, e npm.

```bash
git clone https://github.com/Prefeitura-de-Boituva/agenda-reuniao && cd agenda-reuniao
npm install
cp .env.example .env       # preencha DATABASE_URL (com -pooler) e DIRECT_URL (sem)
npm run db:verify          # marker e schema do banco devem bater com o contrato
npm run dev                # http://localhost:3000 (ou APP_PORT do .env)
```

> [!TIP]
> O `next dev` só lê o `.env` ao subir. Criou ou editou o arquivo? Reinicie o
> servidor.

Não há seed de demonstração: as reservas vêm da própria aplicação ou dos
testes.

**Vai alterar o contrato do banco?** Siga esta ordem:
`npm run contract:emit` → `npm run db:plan` (revise o `migration.ts` gerado) →
`npm run db:migrate` → `npm run db:verify`.

## 🛠️ Scripts

| Script | Comando | Descrição |
|---|---|---|
| `dev` | `node scripts/next-app-port.mjs dev` | servidor de dev na porta `APP_PORT` (padrão 3000) |
| `build` | `next build` | build de produção (também valida os tipos) |
| `start` | `node scripts/next-app-port.mjs start` | serve o build com a mesma lógica de porta |
| `lint` | `eslint` | ESLint 9 flat config (core-web-vitals + TS) |
| `test` | `vitest` | testes unitários em modo watch |
| `test:run` | `vitest run` | testes unitários, uma vez |
| `test:e2e` / `cypress:run` | `cypress run` | e2e contra o `npm run dev` |
| `cypress:open` | `cypress open` | e2e interativo |
| `contract:emit` | `prisma contract emit` | regenera `contract.json` e `contract.d.ts` |
| `db:plan` | `prisma migration plan` | planeja a migration a partir do contrato |
| `db:migrate` | `prisma db migrate` | aplica migrations (usa `DIRECT_URL`) |
| `db:verify` | `prisma db verify` | confere marker e schema contra o contrato |

O `postinstall` roda `prisma skills sync` (tolerante a falha). Não há script
`typecheck` dedicado: os tipos são verificados no `next build`.

## 🔐 Variáveis de ambiente

| Variável | Obrigatória | Descrição | Exemplo |
|---|---|---|---|
| `DATABASE_URL` | Sim | conexão da aplicação: string **pooled** do Neon (host `-pooler`) | `postgresql://user:pass@ep-x-pooler.aws.neon.tech/db?sslmode=require` |
| `DIRECT_URL` | Para migrations | conexão da CLI do Prisma, **sem** `-pooler` (DDL não passa pelo PgBouncer) | `postgresql://user:pass@ep-x.aws.neon.tech/db?sslmode=require` |
| `CRON_SECRET` | Sim na Vercel | Bearer que protege `/api/internal/retencao-agendamentos` | segredo aleatório longo |
| `APP_PORT` | Não | porta da app no npm (3000) e no Docker (3001) | `3000` |
| `POSTGRES_USER/PASSWORD/DB` | Não | credenciais do Postgres local do `docker-compose.yml` (todas `agenda`) | `agenda` |
| `TAG` | Não | tag da imagem no `docker-compose.prod.yml` | `latest` |
| `DOCKER_BUILD` | — | definida pelo Dockerfile; liga `output: "standalone"` | `1` |
| `TZ` | Não | `America/Sao_Paulo` no container (o código não depende dela) | `America/Sao_Paulo` |

## 🐳 Docker

```bash
docker compose up -d          # dev: app + postgres:16-alpine, app em ${APP_PORT:-3001}
```

O `Dockerfile` tem 3 estágios sobre `node:24-alpine` e publica `output:
standalone` com usuário não-root. Em produção, o `docker-compose.prod.yml` sobe
a imagem do GHCR apontando para o Neon (`DATABASE_URL` obrigatória), com
healthcheck em `/api/health` e `no-new-privileges`.

> [!WARNING]
> **Atenção às migrations:** elas não rodam no build nem no container. Antes de
> cada deploy que mude o banco, aplique da sua máquina:
> `npx prisma db migrate --db "<DIRECT_URL>"` e confirme com
> `db verify --strict`. Se esquecer, o app sobe com o schema desatualizado.

## 🧪 Testes e CI

- **Unitários (Vitest):** ficam em `src/**/__tests__` e cobrem as regras
  principais: conflito (RN13), senha de cancelamento, edição, data passada
  (RN12/RN16), fuso, retenção, validações e a guarda `CRON_SECRET` da rota
  interna. `npm run test:run` não precisa de banco.
- **E2E (Cypress):** specs em `cypress/e2e/`, rodando contra a UI com
  `npm run dev` ativo e `DATABASE_URL` real (eles gravam e limpam reservas).
  Incluem acessibilidade (cypress-axe, WCAG2A/AA). *Aviso:* os specs
  `departamento-combobox`, `edicao-fuso`, `responsive` e `almoco-sala-verde` já
  falham no `main` desde o redesign mobile. Se só eles ficarem vermelhos, não é
  regressão do seu branch.
- **CI no GitHub:** o único workflow (`.github/workflows/release.yml`) roda no
  push da `main`: build da imagem, push para o GHCR, smoke test em
  `/api/health` e publicação do GitHub Release. Ele **não roda lint, tipos nem
  testes**, então confira tudo localmente antes do PR:

```bash
npm run lint && npm run test:run && npm run build
```

## 🔒 Segurança

- Os arquivos `.env*` estão no `.gitignore`: nunca commite credenciais. O Neon
  de desenvolvimento e o de produção são projetos separados.
- A senha do autor vira hash **scrypt** (N=16384, salt de 16 B), comparado com
  `timingSafeEqual`. O hash nunca sai da API (`respostaPublica` o omite) e a
  senha enviada numa edição não é persistida.
- A rota de retenção exige `Authorization: Bearer $CRON_SECRET` e força
  `{ dryRun: true }`; exclusão real só com mudança explícita no código.
- A negação de departamento responde com mensagem genérica de propósito, para
  não confirmar a quem pertence cada reserva.
- Container de produção: usuário não-root (`nextjs:1001`) e
  `security_opt: no-new-privileges:true`.

---

#### Prefeitura Municipal de Boituva/SP
Desenvolvido pelo Time de Tecnologia - Departamento de Governo e Planejamento Estratégico
