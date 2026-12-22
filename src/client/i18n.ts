import type { Locale } from "@shared/types";

export const LOCALES: Array<{ code: Locale; short: string; flag: string }> = [
  { code: "pt-BR", short: "PT", flag: "br" },
  { code: "en", short: "EN", flag: "us" },
  { code: "es", short: "ES", flag: "es" },
];

export interface Dictionary {
  brandTagline: string;
  nav: {
    inbox: string;
    pipeline: string;
    contacts: string;
    tasks: string;
    reports: string;
    team: string;
    channels: string;
    integrations: string;
    settings: string;
    more: string;
    collapseRail: string;
    expandRail: string;
    logout: string;
  };
  landing: {
    login: string;
    createAccount: string;
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    routingLabel: string;
    channelsTitle: string;
    nodeTitle: string;
    nodeSubtitle: string;
    departmentsTitle: string;
    pipelineTitle: string;
    pipelineSubtitle: string;
    reportsTitle: string;
    reportsSubtitle: string;
    sampleBadge: string;
    metricSla: string;
    metricFirstResp: string;
    metricConversion: string;
    metricDeals: string;
    footerNote: string;
    marquee: { items: string[] };
    how: {
      kicker: string;
      title: string;
      subtitle: string;
      steps: Array<{ title: string; body: string }>;
    };
    bento: {
      kicker: string;
      title: string;
      subtitle: string;
      items: Array<{ title: string; body: string }>;
    };
    finalCta: { kicker: string; title: string; body: string; cta: string };
    sample: {
      assigned: string;
      won: string;
      webchat: string;
      departments: { commercial: string; sales: string; support: string };
      strategies: { roundRobin: string; leastLoad: string };
      previews: [string, string, string, string];
      stages: { qualification: string; proposal: string; closing: string };
      deals: { atlas: string; expansion: string };
    };
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    registerTitle: string;
    registerSubtitle: string;
    companyName: string;
    fullName: string;
    email: string;
    password: string;
    signIn: string;
    signUp: string;
    switchToRegister: string;
    switchToLogin: string;
    backToHome: string;
    errorInvalid: string;
    errorGeneric: string;
  };
  common: {
    searchGlobal: string;
    save: string;
    cancel: string;
    create: string;
    edit: string;
    delete: string;
    confirm: string;
    close: string;
    back: string;
    loading: string;
    empty: string;
    noResults: string;
    all: string;
    active: string;
    inactive: string;
    status: string;
    actions: string;
    open: string;
    pending: string;
    resolved: string;
    won: string;
    lost: string;
    done: string;
    canceled: string;
    copy: string;
    copied: string;
    uploadPhoto: string;
    clearFilters: string;
  };
  inbox: {
    title: string;
    searchPlaceholder: string;
    channelFilter: string;
    departmentFilter: string;
    statusFilter: string;
    agentFilter: string;
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
    selectConversation: string;
    replyPlaceholder: string;
    notePlaceholder: string;
    sendReply: string;
    saveNote: string;
    modeReply: string;
    modeNote: string;
    transfer: string;
    claim: string;
    returnQueue: string;
    resolve: string;
    reopen: string;
    contextToggle: string;
    cannedResponses: string;
    aiSuggest: string;
    aiNotConfigured: string;
    deliveryFailed: string;
    deliverySent: string;
    identities: string;
    linkedDeals: string;
    linkedTasks: string;
    newDeal: string;
    newTask: string;
    transferTitle: string;
    transferReason: string;
    department: string;
    assignee: string;
    unassigned: string;
    slaOnTrack: string;
  };
  onboarding: {
    title: string;
    stepChannel: string;
    stepTeam: string;
    stepConversation: string;
    goToChannels: string;
    goToTeam: string;
    openWebchat: string;
  };
  pipeline: {
    title: string;
    newDeal: string;
    newStage: string;
    stageName: string;
    dealTitle: string;
    value: string;
    probability: string;
    contact: string;
    openConversation: string;
    moveTo: string;
    markWon: string;
    markLost: string;
    lossReason: string;
    emptyDeals: string;
    integrationThread: string;
    integrationPublished: string;
    integrationFailed: string;
    integrationPaused: string;
    integrationQueued: string;
    integrationNone: string;
    integrationToastPublished: string;
    integrationToastFailed: string;
    integrationToastPaused: string;
    integrationEmptyThread: string;
    summaryOpenDeals: string;
    summaryOpenValue: string;
    summaryWonValue: string;
  };
  contacts: {
    title: string;
    newContact: string;
    mergeContacts: string;
    mergeSource: string;
    mergeTarget: string;
    phone: string;
    email: string;
    tags: string;
    notes: string;
    identities: string;
    emptyContacts: string;
  };
  tasks: {
    title: string;
    newTask: string;
    bucketAll: string;
    bucketToday: string;
    bucketOverdue: string;
    bucketUpcoming: string;
    dueDate: string;
    assignee: string;
    complete: string;
    reschedule: string;
    cancelTask: string;
    emptyTasks: string;
  };
  reports: {
    title: string;
    exportCsv: string;
    exportBackup: string;
    conversionRate: string;
    wonValue: string;
    avgFirstResponse: string;
    slaCompliance: string;
    byChannel: string;
    byDepartment: string;
    byAgent: string;
    conversations: string;
    slaMet: string;
    slaBreached: string;
    minutes: string;
    resolvedCount: string;
    noPermission: string;
  };
  team: {
    title: string;
    usersTab: string;
    departmentsTab: string;
    cannedTab: string;
    newUser: string;
    newDepartment: string;
    newCanned: string;
    roleAdmin: string;
    roleSupervisor: string;
    roleAgent: string;
    strategyRoundRobin: string;
    strategyLeastLoad: string;
    maxCapacity: string;
    slaMinutes: string;
    businessHours: string;
    members: string;
    shortcut: string;
    responseBody: string;
  };
  channels: {
    title: string;
    newChannel: string;
    type: string;
    externalId: string;
    defaultDepartment: string;
    verifyToken: string;
    webhookEndpoint: string;
    webchatLink: string;
    embedSnippet: string;
    metaWarning: string;
    emptyChannels: string;
  };
  settings: {
    title: string;
    companyTab: string;
    planTab: string;
    aiTab: string;
    companyName: string;
    companySlug: string;
    planLimitsTitle: string;
    planNoPriceNote: string;
    usersUsage: string;
    channelsUsage: string;
    conversationsUsage: string;
    aiStatusConfigured: string;
    aiStatusMissing: string;
    aiEnabledLabel: string;
    aiKeywordsLabel: string;
  };
  integrations: {
    title: string;
    subtitle: string;
    connectCta: string;
    editCta: string;
    noPermission: string;
    supervisorReadOnly: string;
    encryptionWarning: string;
    publicBaseUrlNote: string;
    envSandbox: string;
    envProduction: string;
    statusNotConfigured: string;
    statusActive: string;
    statusPaused: string;
    baseUrlLabel: string;
    baseUrlPlaceholderSandbox: string;
    baseUrlPlaceholderProd: string;
    environmentLabel: string;
    apiKeyLabel: string;
    apiKeyWriteOnlyHint: string;
    apiKeyConfiguredMask: string;
    scopeLabel: string;
    callbackUrlLabel: string;
    callbackSecretLabel: string;
    callbackSecretHint: string;
    callbackSecretModalTitle: string;
    callbackSecretModalWarning: string;
    testConnection: string;
    testDisclaimer: string;
    lastTestOk: string;
    lastTestFailed: string;
    lastTestNever: string;
    pause: string;
    pauseConfirm: string;
    resume: string;
    resumeConfirm: string;
    logTitle: string;
    publicationsTab: string;
    callbacksTab: string;
    emptyIntegrationsTitle: string;
    emptyIntegrationsBody: string;
    emptyPublications: string;
    emptyCallbacks: string;
    colEvent: string;
    colDeal: string;
    colEnvironment: string;
    colStatus: string;
    colAttempts: string;
    colDetail: string;
    colTime: string;
    statusPublished: string;
    statusFailed: string;
    statusPausedPub: string;
    statusQueued: string;
    resend: string;
    orphanDeal: string;
    toastSaved: string;
    toastTestOk: string;
    toastTestFailed: string;
    toastPaused: string;
    toastResumed: string;
    toastResentOk: string;
    toastResentFailed: string;
    toastAlreadyPublished: string;
    moduleKeysTitle: string;
    moduleKeysSubtitle: string;
    moduleKeysCreateCta: string;
    moduleKeysEmpty: string;
    moduleKeyNameLabel: string;
    moduleKeyNamePlaceholder: string;
    moduleKeyColName: string;
    moduleKeyColKey: string;
    moduleKeyColScope: string;
    moduleKeyColLastUsed: string;
    moduleKeyStatusActive: string;
    moduleKeyStatusRevoked: string;
    moduleKeyNeverUsed: string;
    moduleKeyRevoke: string;
    moduleKeyRevokeConfirm: string;
    moduleKeyModalTitle: string;
    moduleKeyOnceModalTitle: string;
    moduleKeyOnceModalWarning: string;
    moduleKeyToastCreated: string;
    moduleKeyToastRevoked: string;
  };
  webchat: {
    title: string;
    subtitle: string;
    nameLabel: string;
    emailLabel: string;
    messagePlaceholder: string;
    send: string;
    startChat: string;
    unavailable: string;
  };
}

export const dictionaries: Record<Locale, Dictionary> = {
  "pt-BR": {
    brandTagline: "Central de roteamento omnichannel",
    nav: {
      inbox: "Inbox",
      pipeline: "Pipeline",
      contacts: "Contatos",
      tasks: "Tarefas",
      reports: "Relatórios",
      team: "Equipe",
      channels: "Canais",
      integrations: "Integrações",
      settings: "Ajustes",
      more: "Mais",
      collapseRail: "Recolher menu",
      expandRail: "Expandir menu",
      logout: "Sair",
    },
    landing: {
      login: "Entrar",
      createAccount: "Criar conta",
      eyebrow: "CRM OMNICHANNEL DE OPERAÇÃO",
      headline: "Todos os canais entram em uma fila. Cada departamento recebe na hora.",
      subheadline:
        "WhatsApp, Instagram, Messenger e chat web convergem em um inbox único, distribuem por capacidade e ligam cada conversa ao negócio no pipeline.",
      primaryCta: "Criar espaço da empresa",
      secondaryCta: "Acessar conta",
      routingLabel: "ROTEAMENTO EM TEMPO REAL",
      channelsTitle: "Canais de entrada",
      nodeTitle: "Núcleo Ostiva",
      nodeSubtitle: "Webhook assinado + unificação de contato",
      departmentsTitle: "Departamentos e atendentes",
      pipelineTitle: "Pipeline ligado à conversa real",
      pipelineSubtitle:
        "Cada card do funil abre o histórico completo do atendimento, com valor, probabilidade e registro de ganho ou perda.",
      reportsTitle: "SLA e conversão sem planilhas",
      reportsSubtitle:
        "Tempo de primeira resposta, cumprimento de SLA por canal e taxa de fechamento por departamento.",
      sampleBadge: "Dados de exemplo",
      metricSla: "SLA cumprido",
      metricFirstResp: "1ª resposta média",
      metricConversion: "Conversão do funil",
      metricDeals: "Negócios fechados",
      footerNote: "Ostiva CRM Omnichannel — operação multiempresa com dados isolados.",
      marquee: {
        items: [
          "Roteamento por departamento",
          "Round-robin e menor carga",
          "SLA de 1ª resposta",
          "Pipeline ligado à conversa",
          "Tarefas vinculadas",
          "Relatórios em CSV e JSON",
          "Webhooks assinados",
        ],
      },
      how: {
        kicker: "COMO FUNCIONA",
        title: "Do primeiro contato ao negócio fechado",
        subtitle:
          "Três passos sem trocar de ferramenta: o caminho de toda conversa dentro da Ostiva.",
        steps: [
          {
            title: "Chega pelo canal",
            body: "WhatsApp, Instagram, Messenger e chat web entram no inbox único com webhook assinado e contato unificado.",
          },
          {
            title: "Roteia por departamento e capacidade",
            body: "Round-robin ou menor carga distribui entre atendentes, respeitando capacidade individual e SLA de 1ª resposta.",
          },
          {
            title: "Vira negócio no pipeline com SLA medido",
            body: "A conversa vira negócio com valor e probabilidade, e os relatórios mostram SLA cumprido e taxa de conversão.",
          },
        ],
      },
      bento: {
        kicker: "RECURSOS",
        title: "Tudo que a operação precisa em um só lugar",
        subtitle: "Recursos que já rodam no produto, do inbox ao relatório.",
        items: [
          {
            title: "Inbox único",
            body: "WhatsApp, Instagram, Messenger e chat web em uma fila só, com histórico completo por contato.",
          },
          {
            title: "Roteamento por departamento",
            body: "Cada conversa chega ao time certo, com transferência e motivo registrados.",
          },
          {
            title: "Distribuição por capacidade",
            body: "Round-robin ou menor carga, com limite de conversas simultâneas por atendente.",
          },
          {
            title: "SLA de 1ª resposta",
            body: "Prazo configurado por departamento e acompanhamento do cumprimento.",
          },
          {
            title: "Pipeline ligado à conversa",
            body: "Negócios com valor, probabilidade e o fio da conversa que originou cada etapa.",
          },
          {
            title: "Tarefas vinculadas",
            body: "Follow-up com prazo, responsável e retorno direto à conversa de origem.",
          },
          {
            title: "Relatórios CSV e JSON",
            body: "SLA por canal, conversão por departamento e exportação em um clique.",
          },
          {
            title: "Webhooks assinados",
            body: "Verificação Meta, callback com segredo whsec_ e reenvio controlado.",
          },
        ],
      },
      finalCta: {
        kicker: "COMECE AGORA",
        title: "Abra o espaço da empresa e veja o roteamento funcionando",
        body: "Primeiro canal conectado, primeiro departamento montado e a primeira conversa chegando com o SLA no relógio.",
        cta: "Criar espaço da empresa",
      },
      sample: {
        assigned: "Atribuído",
        won: "Ganho",
        webchat: "Chat web",
        departments: { commercial: "Comercial", sales: "Venda", support: "Suporte" },
        strategies: { roundRobin: "Round-robin", leastLoad: "Menor carga" },
        previews: [
          "Cotação para 3 filas comerciais",
          "Dúvida sobre 2 times de venda",
          "Exportação mensal CSV e JSON",
          "Ajuste de horário de SLA",
        ],
        stages: { qualification: "Qualificação", proposal: "Proposta", closing: "Fechamento" },
        deals: { atlas: "Atlas — 3 filas", expansion: "Expansão 2 times" },
      },
    },
    auth: {
      loginTitle: "Acessar operação",
      loginSubtitle: "Informe e-mail e senha cadastrados na empresa.",
      registerTitle: "Criar empresa na Ostiva",
      registerSubtitle: "A conta inicial nasce como administradora com pipeline pronto.",
      companyName: "Nome da empresa",
      fullName: "Nome completo",
      email: "E-mail corporativo",
      password: "Senha (mínimo 6 caracteres)",
      signIn: "Entrar",
      signUp: "Criar empresa",
      switchToRegister: "Não há conta cadastrada? Criar empresa",
      switchToLogin: "Já existe conta ativa? Entrar",
      backToHome: "Voltar ao inicio",
      errorInvalid: "Credenciais inválidas ou usuário inativo.",
      errorGeneric: "Não foi possível concluir a operação.",
    },
    common: {
      searchGlobal: "Buscar conversas, contatos ou negócios...",
      save: "Salvar",
      cancel: "Cancelar",
      create: "Criar",
      edit: "Editar",
      delete: "Excluir",
      confirm: "Confirmar",
      close: "Fechar",
      back: "Voltar",
      loading: "Carregando dados...",
      empty: "Nenhum registro encontrado.",
      noResults: "Nenhum resultado para o filtro aplicado.",
      all: "Todos",
      active: "Ativo",
      inactive: "Inativo",
      status: "Status",
      actions: "Ações",
      open: "Aberta",
      pending: "Pendente",
      resolved: "Resolvida",
      won: "Ganho",
      lost: "Perdido",
      done: "Concluída",
      canceled: "Cancelada",
      copy: "Copiar",
      copied: "Copiado",
      uploadPhoto: "Enviar foto",
      clearFilters: "Limpar filtros",
    },
    inbox: {
      title: "Inbox unificado",
      searchPlaceholder: "Filtrar por contato, tag ou mensagem...",
      channelFilter: "Canal",
      departmentFilter: "Departamento",
      statusFilter: "Status",
      agentFilter: "Atendente",
      emptyTitle: "Nenhuma conversa na fila",
      emptyBody: "Conecte um canal ou envie uma mensagem no chat web para iniciar o roteamento.",
      emptyCta: "Configurar canais",
      selectConversation: "Selecione uma conversa na lista para visualizar o histórico.",
      replyPlaceholder: "Escreva a resposta para o cliente...",
      notePlaceholder: "Escreva uma nota interna (use @nome para mencionar)...",
      sendReply: "Enviar resposta",
      saveNote: "Registrar nota",
      modeReply: "Resposta",
      modeNote: "Nota interna",
      transfer: "Transferir",
      claim: "Assumir",
      returnQueue: "Devolver à fila",
      resolve: "Resolver",
      reopen: "Reabrir",
      contextToggle: "Contexto",
      cannedResponses: "Respostas rápidas",
      aiSuggest: "Sugerir com IA",
      aiNotConfigured: "IA não configurada nas variáveis de ambiente.",
      deliveryFailed: "Falha no envio externo",
      deliverySent: "Enviada",
      identities: "Identidades por canal",
      linkedDeals: "Negócios no pipeline",
      linkedTasks: "Tarefas vinculadas",
      newDeal: "Criar negócio",
      newTask: "Agendar tarefa",
      transferTitle: "Transferir conversa",
      transferReason: "Motivo (opcional)",
      department: "Departamento",
      assignee: "Atendente",
      unassigned: "Sem atendente",
      slaOnTrack: "SLA no prazo",
    },
    onboarding: {
      title: "Primeiros passos da operação",
      stepChannel: "Conectar pelo menos um canal",
      stepTeam: "Montar departamento com atendentes",
      stepConversation: "Receber a primeira conversa",
      goToChannels: "Ir para Canais",
      goToTeam: "Ir para Equipe",
      openWebchat: "Abrir chat web",
    },
    pipeline: {
      title: "Pipeline comercial",
      newDeal: "Novo negócio",
      newStage: "Nova etapa",
      stageName: "Nome da etapa",
      dealTitle: "Título do negócio",
      value: "Valor (R$)",
      probability: "Probabilidade (%)",
      contact: "Contato",
      openConversation: "Abrir conversa",
      moveTo: "Mover etapa",
      markWon: "Fechar ganho",
      markLost: "Fechar perdido",
      lossReason: "Motivo da perda",
      emptyDeals: "Nenhum negócio nesta etapa.",
      integrationThread: "Fio de integração",
      integrationPublished: "Publicado",
      integrationFailed: "Falhou",
      integrationPaused: "Pausado",
      integrationQueued: "Na fila",
      integrationNone: "Sem integração",
      integrationToastPublished: "Negócio ganho. Evento lead.ganho publicado no Nuncia.",
      integrationToastFailed:
        "Negócio ganho, mas a publicação no Nuncia falhou. Abra Integrações ou o fio do negócio para reenviar.",
      integrationToastPaused:
        "Negócio ganho. Publicação registrada como pausada; será enviada ao retomar a integração.",
      integrationEmptyThread: "Nenhuma publicação ou retorno registrado para este negócio.",
      summaryOpenDeals: "Negócios abertos",
      summaryOpenValue: "Valor em aberto",
      summaryWonValue: "Valor ganho",
    },
    contacts: {
      title: "Contatos unificados",
      newContact: "Novo contato",
      mergeContacts: "Unificar contatos",
      mergeSource: "Contato origem (será incorporado)",
      mergeTarget: "Contato destino (permanece)",
      phone: "Telefone",
      email: "E-mail",
      tags: "Tags (separadas por vírgula)",
      notes: "Observações",
      identities: "Canais vinculados",
      emptyContacts: "Nenhum contato cadastrado.",
    },
    tasks: {
      title: "Tarefas e follow-up",
      newTask: "Nova tarefa",
      bucketAll: "Todas",
      bucketToday: "Hoje",
      bucketOverdue: "Atrasadas",
      bucketUpcoming: "Próximas",
      dueDate: "Prazo",
      assignee: "Responsável",
      complete: "Concluir",
      reschedule: "Remarcar",
      cancelTask: "Cancelar",
      emptyTasks: "Nenhuma tarefa nesta visão.",
    },
    reports: {
      title: "Relatórios de operação",
      exportCsv: "Exportar CSV",
      exportBackup: "Backup JSON",
      conversionRate: "Taxa de conversão",
      wonValue: "Valor ganho",
      avgFirstResponse: "Média 1ª resposta",
      slaCompliance: "Cumprimento SLA",
      byChannel: "Por canal",
      byDepartment: "Por departamento",
      byAgent: "Por atendente",
      conversations: "Conversas",
      slaMet: "SLA cumprido",
      slaBreached: "SLA estourado",
      minutes: "min",
      resolvedCount: "Resolvidas",
      noPermission: "Relatórios disponíveis para perfis supervisor e administrador.",
    },
    team: {
      title: "Equipe e departamentos",
      usersTab: "Usuários",
      departmentsTab: "Departamentos",
      cannedTab: "Respostas rápidas",
      newUser: "Adicionar usuário",
      newDepartment: "Novo departamento",
      newCanned: "Nova resposta rapida",
      roleAdmin: "Administrador",
      roleSupervisor: "Supervisor",
      roleAgent: "Atendente",
      strategyRoundRobin: "Rodízio (round-robin)",
      strategyLeastLoad: "Menor carga",
      maxCapacity: "Capacidade por atendente",
      slaMinutes: "SLA 1ª resposta (min)",
      businessHours: "Horário de operação",
      members: "Membros",
      shortcut: "Atalho (ex: proposta)",
      responseBody: "Texto da resposta",
    },
    channels: {
      title: "Canais e webhooks",
      newChannel: "Conectar canal",
      type: "Tipo de canal",
      externalId: "ID externo (Phone Number ID / Page ID / slug)",
      defaultDepartment: "Departamento padrão",
      verifyToken: "Token de verificação (opcional)",
      webhookEndpoint: "Endpoint Webhook Meta",
      webchatLink: "Link público do chat web",
      embedSnippet: "Trecho de incorporação",
      metaWarning:
        "META_ACCESS_TOKEN não configurado no ambiente: envios em WhatsApp/Instagram/Messenger registrarão falha explícita.",
      emptyChannels: "Nenhum canal conectado.",
    },
    settings: {
      title: "Ajustes da empresa",
      companyTab: "Empresa",
      planTab: "Plano e limites",
      aiTab: "Assistente de IA",
      companyName: "Nome da empresa",
      companySlug: "Identificador público (slug)",
      planLimitsTitle: "Limites operacionais do plano",
      planNoPriceNote: "Limites configuráveis por operação, sem precificação fixa embutida.",
      usersUsage: "Usuários ativos",
      channelsUsage: "Canais ativos",
      conversationsUsage: "Conversas no mês",
      aiStatusConfigured: "Provedor de IA configurado via ambiente.",
      aiStatusMissing: "IA desligada: defina AI_API_URL, AI_API_KEY e AI_MODEL para habilitar.",
      aiEnabledLabel: "Ativar resposta assistida por IA nas conversas",
      aiKeywordsLabel: "Palavras-chave de handoff humano (separadas por vírgula)",
    },
    integrations: {
      title: "Integrações do ecossistema",
      subtitle:
        "Publicação de negócios ganhos (lead.ganho) no Nuncia e recebimento de retornos assinados.",
      connectCta: "Conectar Nuncia",
      editCta: "Editar",
      noPermission: "Integrações disponíveis apenas para supervisores e administradores.",
      supervisorReadOnly:
        "Modo leitura: apenas administradores podem alterar credenciais, pausar ou reenviar.",
      encryptionWarning:
        "INTEGRATIONS_ENCRYPTION_KEY não configurada no servidor: não é possível salvar credenciais até definir uma chave AES-256-GCM válida.",
      publicBaseUrlNote:
        "PUBLIC_BASE_URL não definida: o endereço de callback usa a origem da requisição. Produção exige URL pública HTTPS.",
      envSandbox: "Sandbox",
      envProduction: "Produção",
      statusNotConfigured: "Não configurada",
      statusActive: "Ativa",
      statusPaused: "Pausada",
      baseUrlLabel: "URL base do Nuncia",
      baseUrlPlaceholderSandbox: "http://127.0.0.1:4100",
      baseUrlPlaceholderProd: "https://nuncia.empresa.com.br",
      environmentLabel: "Ambiente",
      apiKeyLabel: "API key (escopo events:publish)",
      apiKeyWriteOnlyHint:
        "Campo somente escrita. Deixe vazio ao editar para manter a chave atual.",
      apiKeyConfiguredMask: "Configurada",
      scopeLabel: "Escopo",
      callbackUrlLabel: "URL de retorno (callback)",
      callbackSecretLabel: "Segredo de assinatura do callback (opcional)",
      callbackSecretHint:
        "Deixe vazio ao criar para gerar whsec_ automaticamente. Ao editar, deixe vazio para manter o atual.",
      callbackSecretModalTitle: "Segredo de callback gerado",
      callbackSecretModalWarning:
        "Guarde este segredo agora. O valor não será exibido novamente em nenhuma tela, log ou exportação.",
      testConnection: "Testar descoberta",
      testDisclaimer:
        "O teste consulta /.well-known/ecossistema.json para validar alcance; a validade da API key só é confirmada na publicação.",
      lastTestOk: "Descoberta alcançada",
      lastTestFailed: "Falha no teste",
      lastTestNever: "Sem teste registrado",
      pause: "Pausar",
      pauseConfirm: "Confirmar pausa",
      resume: "Retomar",
      resumeConfirm: "Confirmar retomada",
      logTitle: "Publicações e retornos",
      publicationsTab: "Publicações",
      callbacksTab: "Retornos (callbacks)",
      emptyIntegrationsTitle: "Nenhuma integração Nuncia conectada",
      emptyIntegrationsBody:
        "Conecte um ambiente sandbox ou produção para publicar eventos lead.ganho quando negócios forem fechados.",
      emptyPublications:
        "Nenhuma publicação registrada. Feche um negócio como ganho no Pipeline para disparar lead.ganho.",
      emptyCallbacks:
        "Nenhum retorno assinado recebido. Configure o callback e o segredo whsec_ no destino.",
      colEvent: "Evento",
      colDeal: "Negócio",
      colEnvironment: "Ambiente",
      colStatus: "Estado",
      colAttempts: "Tentativas",
      colDetail: "Detalhe",
      colTime: "Horário",
      statusPublished: "Publicado",
      statusFailed: "Falhou",
      statusPausedPub: "Pausado",
      statusQueued: "Na fila",
      resend: "Reenviar",
      orphanDeal: "Sem vínculo",
      toastSaved:
        "Integração salva. Teste a descoberta ou feche um negócio ganho para validar o envio.",
      toastTestOk: "Descoberta do Nuncia alcançada com sucesso.",
      toastTestFailed: "Falha na descoberta do Nuncia. Verifique a URL base e a conectividade.",
      toastPaused: "Integração pausada. Novos ganhos ficarão na fila até a retomada.",
      toastResumed: "Integração retomada.",
      toastResentOk: "Evento republicado com o mesmo idempotency_key.",
      toastResentFailed: "Reenvio falhou. Verifique o motivo no log e tente novamente.",
      toastAlreadyPublished: "Evento já publicado anteriormente; nenhum envio duplicado foi feito.",
      moduleKeysTitle: "Chaves de módulo (API da casca)",
      moduleKeysSubtitle:
        "Credenciais de leitura (module:read) para a casca externa consultar negócios ganhos, leads e estado das integrações. Guardadas apenas com hash SHA-256.",
      moduleKeysCreateCta: "Nova chave de módulo",
      moduleKeysEmpty:
        "Nenhuma chave de módulo criada. Gere uma chave para permitir leitura pela casca externa via Authorization: Bearer.",
      moduleKeyNameLabel: "Nome da chave",
      moduleKeyNamePlaceholder: "Ex.: Casca unificada — produção",
      moduleKeyColName: "Nome",
      moduleKeyColKey: "Chave",
      moduleKeyColScope: "Escopo",
      moduleKeyColLastUsed: "Último uso",
      moduleKeyStatusActive: "Ativa",
      moduleKeyStatusRevoked: "Revogada",
      moduleKeyNeverUsed: "Nunca usada",
      moduleKeyRevoke: "Revogar",
      moduleKeyRevokeConfirm: "Confirmar revogação",
      moduleKeyModalTitle: "Criar chave de módulo",
      moduleKeyOnceModalTitle: "Chave de módulo gerada",
      moduleKeyOnceModalWarning:
        "Copie e guarde esta chave agora. O valor completo é exibido uma única vez e armazenado apenas como hash SHA-256.",
      moduleKeyToastCreated: "Chave de módulo criada. Copie o valor antes de fechar o modal.",
      moduleKeyToastRevoked: "Chave de módulo revogada. Requisições com ela receberão 401.",
    },
    webchat: {
      title: "Atendimento online",
      subtitle: "Envie uma mensagem para iniciar o atendimento com a equipe.",
      nameLabel: "Nome",
      emailLabel: "E-mail (opcional)",
      messagePlaceholder: "Digite a mensagem...",
      send: "Enviar",
      startChat: "Iniciar conversa",
      unavailable: "Chat web indisponível para esta empresa.",
    },
  },
  en: {
    brandTagline: "Omnichannel routing desk",
    nav: {
      inbox: "Inbox",
      pipeline: "Pipeline",
      contacts: "Contacts",
      tasks: "Tasks",
      reports: "Reports",
      team: "Team",
      channels: "Channels",
      integrations: "Integrations",
      settings: "Settings",
      more: "More",
      collapseRail: "Collapse rail",
      expandRail: "Expand rail",
      logout: "Sign out",
    },
    landing: {
      login: "Sign in",
      createAccount: "Create workspace",
      eyebrow: "OPERATIONAL OMNICHANNEL CRM",
      headline: "Every channel enters one queue. Every department responds on time.",
      subheadline:
        "WhatsApp, Instagram, Messenger and web chat converge into a unified inbox, route by agent capacity and link every thread to pipeline deals.",
      primaryCta: "Create company workspace",
      secondaryCta: "Sign in",
      routingLabel: "LIVE ROUTING ENGINE",
      channelsTitle: "Inbound channels",
      nodeTitle: "Ostiva Core",
      nodeSubtitle: "Signed webhook + contact unification",
      departmentsTitle: "Departments and agents",
      pipelineTitle: "Pipeline tied to real conversations",
      pipelineSubtitle:
        "Each deal card opens the underlying thread, with value, probability and win/loss tracking.",
      reportsTitle: "SLA and conversion without spreadsheets",
      reportsSubtitle:
        "First response time, SLA compliance by channel and conversion rate by department.",
      sampleBadge: "Sample data",
      metricSla: "SLA met",
      metricFirstResp: "Avg 1st response",
      metricConversion: "Pipeline conversion",
      metricDeals: "Closed won deals",
      footerNote: "Ostiva Omnichannel CRM — isolated multi-tenant workspace.",
      marquee: {
        items: [
          "Department routing",
          "Round-robin and least load",
          "First response SLA",
          "Pipeline tied to the conversation",
          "Linked tasks",
          "CSV and JSON reports",
          "Signed webhooks",
        ],
      },
      how: {
        kicker: "HOW IT WORKS",
        title: "From first contact to closed deal",
        subtitle:
          "Three steps without switching tools: the path of every conversation inside Ostiva.",
        steps: [
          {
            title: "It arrives through the channel",
            body: "WhatsApp, Instagram, Messenger and web chat enter the unified inbox with a signed webhook and a unified contact.",
          },
          {
            title: "Routed by department and capacity",
            body: "Round-robin or least load distributes among agents, respecting individual capacity and the first response SLA.",
          },
          {
            title: "It becomes a pipeline deal with measured SLA",
            body: "The conversation becomes a deal with value and probability, and reports show SLA compliance and conversion rate.",
          },
        ],
      },
      bento: {
        kicker: "FEATURES",
        title: "Everything the operation needs in one place",
        subtitle: "Features that already run in the product, from inbox to report.",
        items: [
          {
            title: "Unified inbox",
            body: "WhatsApp, Instagram, Messenger and web chat in a single queue, with full history per contact.",
          },
          {
            title: "Department routing",
            body: "Every conversation reaches the right team, with transfers and reasons on record.",
          },
          {
            title: "Capacity-based assignment",
            body: "Round-robin or least load, with a simultaneous conversation limit per agent.",
          },
          {
            title: "First response SLA",
            body: "Deadlines set per department with compliance tracking.",
          },
          {
            title: "Pipeline tied to the conversation",
            body: "Deals with value, probability and the thread that started each stage.",
          },
          {
            title: "Linked tasks",
            body: "Follow-ups with due date, assignee and a direct return to the source conversation.",
          },
          {
            title: "CSV and JSON reports",
            body: "SLA per channel, conversion per department and one-click export.",
          },
          {
            title: "Signed webhooks",
            body: "Meta verification, callbacks with whsec_ secret and controlled resend.",
          },
        ],
      },
      finalCta: {
        kicker: "GET STARTED",
        title: "Open the company workspace and watch routing work",
        body: "First channel connected, first department set up and the first conversation arriving with the SLA clock running.",
        cta: "Create company workspace",
      },
      sample: {
        assigned: "Assigned",
        won: "Won",
        webchat: "Web chat",
        departments: { commercial: "Commercial", sales: "Sales", support: "Support" },
        strategies: { roundRobin: "Round-robin", leastLoad: "Least load" },
        previews: [
          "Quote for 3 sales queues",
          "Question about 2 sales teams",
          "Monthly CSV and JSON export",
          "SLA schedule adjustment",
        ],
        stages: { qualification: "Qualification", proposal: "Proposal", closing: "Closing" },
        deals: { atlas: "Atlas — 3 queues", expansion: "Expansion — 2 teams" },
      },
    },
    auth: {
      loginTitle: "Access workspace",
      loginSubtitle: "Enter the company email and password.",
      registerTitle: "Create company on Ostiva",
      registerSubtitle: "The initial account is created as administrator with default stages.",
      companyName: "Company name",
      fullName: "Full name",
      email: "Work email",
      password: "Password (min 6 characters)",
      signIn: "Sign in",
      signUp: "Create company",
      switchToRegister: "No account yet? Create company",
      switchToLogin: "Already registered? Sign in",
      backToHome: "Back to home",
      errorInvalid: "Invalid credentials or inactive user.",
      errorGeneric: "Unable to complete the request.",
    },
    common: {
      searchGlobal: "Search conversations, contacts or deals...",
      save: "Save",
      cancel: "Cancel",
      create: "Create",
      edit: "Edit",
      delete: "Delete",
      confirm: "Confirm",
      close: "Close",
      back: "Back",
      loading: "Loading data...",
      empty: "No records found.",
      noResults: "No results match the current filter.",
      all: "All",
      active: "Active",
      inactive: "Inactive",
      status: "Status",
      actions: "Actions",
      open: "Open",
      pending: "Pending",
      resolved: "Resolved",
      won: "Won",
      lost: "Lost",
      done: "Done",
      canceled: "Canceled",
      copy: "Copy",
      copied: "Copied",
      uploadPhoto: "Upload photo",
      clearFilters: "Clear filters",
    },
    inbox: {
      title: "Unified inbox",
      searchPlaceholder: "Filter by contact, tag or message...",
      channelFilter: "Channel",
      departmentFilter: "Department",
      statusFilter: "Status",
      agentFilter: "Agent",
      emptyTitle: "No conversations in queue",
      emptyBody: "Connect a channel or send a web chat message to start routing.",
      emptyCta: "Configure channels",
      selectConversation: "Select a conversation from the list to view the thread.",
      replyPlaceholder: "Write a reply to the customer...",
      notePlaceholder: "Write an internal note (use @name to mention)...",
      sendReply: "Send reply",
      saveNote: "Add note",
      modeReply: "Reply",
      modeNote: "Internal note",
      transfer: "Transfer",
      claim: "Claim",
      returnQueue: "Return to queue",
      resolve: "Resolve",
      reopen: "Reopen",
      contextToggle: "Context",
      cannedResponses: "Canned responses",
      aiSuggest: "AI suggest",
      aiNotConfigured: "AI provider is not configured in environment variables.",
      deliveryFailed: "External delivery failed",
      deliverySent: "Sent",
      identities: "Channel identities",
      linkedDeals: "Linked pipeline deals",
      linkedTasks: "Linked tasks",
      newDeal: "Create deal",
      newTask: "Schedule task",
      transferTitle: "Transfer conversation",
      transferReason: "Reason (optional)",
      department: "Department",
      assignee: "Agent",
      unassigned: "Unassigned",
      slaOnTrack: "SLA on track",
    },
    onboarding: {
      title: "Workspace checklist",
      stepChannel: "Connect at least one channel",
      stepTeam: "Set up a department with agents",
      stepConversation: "Receive the first conversation",
      goToChannels: "Go to Channels",
      goToTeam: "Go to Team",
      openWebchat: "Open web chat",
    },
    pipeline: {
      title: "Sales pipeline",
      newDeal: "New deal",
      newStage: "New stage",
      stageName: "Stage name",
      dealTitle: "Deal title",
      value: "Value",
      probability: "Probability (%)",
      contact: "Contact",
      openConversation: "Open conversation",
      moveTo: "Move stage",
      markWon: "Mark won",
      markLost: "Mark lost",
      lossReason: "Loss reason",
      emptyDeals: "No deals in this stage.",
      integrationThread: "Integration feed",
      integrationPublished: "Published",
      integrationFailed: "Failed",
      integrationPaused: "Paused",
      integrationQueued: "Queued",
      integrationNone: "No integration",
      integrationToastPublished: "Deal won. lead.ganho event published to Nuncia.",
      integrationToastFailed:
        "Deal won, but publishing to Nuncia failed. Open Integrations or the deal feed to resend.",
      integrationToastPaused:
        "Deal won. Publication recorded as paused; it will be sent once the integration resumes.",
      integrationEmptyThread: "No publications or callbacks recorded for this deal.",
      summaryOpenDeals: "Open deals",
      summaryOpenValue: "Open value",
      summaryWonValue: "Won value",
    },
    contacts: {
      title: "Unified contacts",
      newContact: "New contact",
      mergeContacts: "Merge contacts",
      mergeSource: "Source contact (will be merged)",
      mergeTarget: "Target contact (kept)",
      phone: "Phone",
      email: "Email",
      tags: "Tags (comma separated)",
      notes: "Notes",
      identities: "Linked channels",
      emptyContacts: "No contacts yet.",
    },
    tasks: {
      title: "Tasks and follow-up",
      newTask: "New task",
      bucketAll: "All",
      bucketToday: "Today",
      bucketOverdue: "Overdue",
      bucketUpcoming: "Upcoming",
      dueDate: "Due date",
      assignee: "Assignee",
      complete: "Complete",
      reschedule: "Reschedule",
      cancelTask: "Cancel",
      emptyTasks: "No tasks in this view.",
    },
    reports: {
      title: "Operations reports",
      exportCsv: "Export CSV",
      exportBackup: "JSON Backup",
      conversionRate: "Conversion rate",
      wonValue: "Won value",
      avgFirstResponse: "Avg 1st response",
      slaCompliance: "SLA compliance",
      byChannel: "By channel",
      byDepartment: "By department",
      byAgent: "By agent",
      conversations: "Conversations",
      slaMet: "SLA met",
      slaBreached: "SLA breached",
      minutes: "min",
      resolvedCount: "Resolved",
      noPermission: "Reports are available to supervisor and administrator roles.",
    },
    team: {
      title: "Team and departments",
      usersTab: "Users",
      departmentsTab: "Departments",
      cannedTab: "Canned responses",
      newUser: "Add user",
      newDepartment: "New department",
      newCanned: "New canned response",
      roleAdmin: "Administrator",
      roleSupervisor: "Supervisor",
      roleAgent: "Agent",
      strategyRoundRobin: "Round-robin",
      strategyLeastLoad: "Least load",
      maxCapacity: "Max capacity per agent",
      slaMinutes: "1st response SLA (min)",
      businessHours: "Business hours",
      members: "Members",
      shortcut: "Shortcut (e.g. proposal)",
      responseBody: "Response body",
    },
    channels: {
      title: "Channels and webhooks",
      newChannel: "Connect channel",
      type: "Channel type",
      externalId: "External ID (Phone Number ID / Page ID / slug)",
      defaultDepartment: "Default department",
      verifyToken: "Verify token (optional)",
      webhookEndpoint: "Meta Webhook Endpoint",
      webchatLink: "Public web chat link",
      embedSnippet: "Embed snippet",
      metaWarning:
        "META_ACCESS_TOKEN is not set: outbound sends on WhatsApp/Instagram/Messenger will record an explicit failure.",
      emptyChannels: "No channels connected.",
    },
    settings: {
      title: "Company settings",
      companyTab: "Company",
      planTab: "Plan & limits",
      aiTab: "AI Assistant",
      companyName: "Company name",
      companySlug: "Public slug",
      planLimitsTitle: "Operational plan limits",
      planNoPriceNote: "Configurable operational quotas without hardcoded pricing.",
      usersUsage: "Active users",
      channelsUsage: "Active channels",
      conversationsUsage: "Monthly conversations",
      aiStatusConfigured: "AI provider configured via environment.",
      aiStatusMissing: "AI disabled: set AI_API_URL, AI_API_KEY and AI_MODEL to enable.",
      aiEnabledLabel: "Enable AI-assisted replies on conversations",
      aiKeywordsLabel: "Human handoff keywords (comma separated)",
    },
    integrations: {
      title: "Ecosystem integrations",
      subtitle:
        "Publish closed-won deals (lead.ganho) to Nuncia and receive signed status callbacks.",
      connectCta: "Connect Nuncia",
      editCta: "Edit",
      noPermission: "Integrations are available to supervisor and administrator roles.",
      supervisorReadOnly:
        "Read-only mode: only administrators can update credentials, pause or resend.",
      encryptionWarning:
        "INTEGRATIONS_ENCRYPTION_KEY is not configured on the server: credentials cannot be saved until a valid AES-256-GCM key is set.",
      publicBaseUrlNote:
        "PUBLIC_BASE_URL is not set: callback URL uses the request origin. Production requires a public HTTPS URL.",
      envSandbox: "Sandbox",
      envProduction: "Production",
      statusNotConfigured: "Not configured",
      statusActive: "Active",
      statusPaused: "Paused",
      baseUrlLabel: "Nuncia base URL",
      baseUrlPlaceholderSandbox: "http://127.0.0.1:4100",
      baseUrlPlaceholderProd: "https://nuncia.company.example",
      environmentLabel: "Environment",
      apiKeyLabel: "API key (events:publish scope)",
      apiKeyWriteOnlyHint: "Write-only field. Leave blank when editing to keep the current key.",
      apiKeyConfiguredMask: "Configured",
      scopeLabel: "Scope",
      callbackUrlLabel: "Status callback URL",
      callbackSecretLabel: "Callback signing secret (optional)",
      callbackSecretHint:
        "Leave blank on create to auto-generate whsec_. Leave blank on edit to keep the current secret.",
      callbackSecretModalTitle: "Callback secret generated",
      callbackSecretModalWarning:
        "Store this secret now. It will not be shown again in any screen, log or export.",
      testConnection: "Test discovery",
      testDisclaimer:
        "The test queries /.well-known/ecossistema.json to verify reachability; API key validity is only confirmed on publication.",
      lastTestOk: "Discovery reached",
      lastTestFailed: "Test failed",
      lastTestNever: "Not tested yet",
      pause: "Pause",
      pauseConfirm: "Confirm pause",
      resume: "Resume",
      resumeConfirm: "Confirm resume",
      logTitle: "Publications and callbacks",
      publicationsTab: "Publications",
      callbacksTab: "Callbacks",
      emptyIntegrationsTitle: "No Nuncia integration connected",
      emptyIntegrationsBody:
        "Connect a sandbox or production environment to publish lead.ganho events when deals close as won.",
      emptyPublications:
        "No publications yet. Mark a deal as won in the Pipeline to emit lead.ganho.",
      emptyCallbacks:
        "No signed callbacks received yet. Configure the callback URL and whsec_ secret on the target.",
      colEvent: "Event",
      colDeal: "Deal",
      colEnvironment: "Environment",
      colStatus: "Status",
      colAttempts: "Attempts",
      colDetail: "Detail",
      colTime: "Time",
      statusPublished: "Published",
      statusFailed: "Failed",
      statusPausedPub: "Paused",
      statusQueued: "Queued",
      resend: "Resend",
      orphanDeal: "Unlinked",
      toastSaved: "Integration saved. Test discovery or close a won deal to validate delivery.",
      toastTestOk: "Nuncia discovery endpoint reached successfully.",
      toastTestFailed: "Nuncia discovery failed. Verify the base URL and connectivity.",
      toastPaused: "Integration paused. New won deals will stay paused until resumed.",
      toastResumed: "Integration resumed.",
      toastResentOk: "Event republished with the same idempotency_key.",
      toastResentFailed: "Resend failed. Review the error in the log and try again.",
      toastAlreadyPublished: "Event was already published; no duplicate request was sent.",
      moduleKeysTitle: "Module keys (shell API)",
      moduleKeysSubtitle:
        "Read-only credentials (module:read) for the external unified shell to query won deals, leads and integration status. Stored only as SHA-256 hash.",
      moduleKeysCreateCta: "New module key",
      moduleKeysEmpty:
        "No module keys created. Generate a key to allow the external shell to read via Authorization: Bearer.",
      moduleKeyNameLabel: "Key name",
      moduleKeyNamePlaceholder: "e.g. Unified shell — production",
      moduleKeyColName: "Name",
      moduleKeyColKey: "Key",
      moduleKeyColScope: "Scope",
      moduleKeyColLastUsed: "Last used",
      moduleKeyStatusActive: "Active",
      moduleKeyStatusRevoked: "Revoked",
      moduleKeyNeverUsed: "Never used",
      moduleKeyRevoke: "Revoke",
      moduleKeyRevokeConfirm: "Confirm revoke",
      moduleKeyModalTitle: "Create module key",
      moduleKeyOnceModalTitle: "Module key generated",
      moduleKeyOnceModalWarning:
        "Copy and store this key now. The full value is displayed once and stored only as a SHA-256 hash.",
      moduleKeyToastCreated: "Module key created. Copy the value before closing the modal.",
      moduleKeyToastRevoked: "Module key revoked. Requests using it will receive 401.",
    },
    webchat: {
      title: "Live support",
      subtitle: "Send a message to start a conversation with the team.",
      nameLabel: "Name",
      emailLabel: "Email (optional)",
      messagePlaceholder: "Type a message...",
      send: "Send",
      startChat: "Start chat",
      unavailable: "Web chat is unavailable for this company.",
    },
  },
  es: {
    brandTagline: "Central de enrutamiento omnicanal",
    nav: {
      inbox: "Bandeja",
      pipeline: "Embudo",
      contacts: "Contactos",
      tasks: "Tareas",
      reports: "Informes",
      team: "Equipo",
      channels: "Canales",
      integrations: "Integraciones",
      settings: "Ajustes",
      more: "Más",
      collapseRail: "Contraer barra",
      expandRail: "Expandir barra",
      logout: "Salir",
    },
    landing: {
      login: "Entrar",
      createAccount: "Crear cuenta",
      eyebrow: "CRM OMNICANAL DE OPERACIÓN",
      headline: "Todos los canales entran en una cola. Cada departamento responde a tiempo.",
      subheadline:
        "WhatsApp, Instagram, Messenger y chat web convergen en una bandeja única, enrutan por capacidad y vinculan cada conversación al negocio.",
      primaryCta: "Crear espacio de empresa",
      secondaryCta: "Acceder a la cuenta",
      routingLabel: "ENRUTAMIENTO EN TIEMPO REAL",
      channelsTitle: "Canales de entrada",
      nodeTitle: "Núcleo Ostiva",
      nodeSubtitle: "Webhook firmado + unificación de contacto",
      departmentsTitle: "Departamentos y agentes",
      pipelineTitle: "Embudo vinculado a la conversación real",
      pipelineSubtitle:
        "Cada tarjeta abre el historial completo de la atención, con valor, probabilidad y cierre ganado o perdido.",
      reportsTitle: "SLA y conversión sin hojas de cálculo",
      reportsSubtitle:
        "Tiempo de primera respuesta, cumplimiento de SLA por canal y tasa de cierre por departamento.",
      sampleBadge: "Datos de ejemplo",
      metricSla: "SLA cumplido",
      metricFirstResp: "1a respuesta media",
      metricConversion: "Conversión del embudo",
      metricDeals: "Negocios ganados",
      footerNote: "Ostiva CRM Omnicanal — operación multiempresa con datos aislados.",
      marquee: {
        items: [
          "Enrutamiento por departamento",
          "Round-robin y menor carga",
          "SLA de primera respuesta",
          "Embudo vinculado a la conversación",
          "Tareas vinculadas",
          "Informes en CSV y JSON",
          "Webhooks firmados",
        ],
      },
      how: {
        kicker: "CÓMO FUNCIONA",
        title: "Del primer contacto al negocio cerrado",
        subtitle:
          "Tres pasos sin cambiar de herramienta: el camino de cada conversación dentro de Ostiva.",
        steps: [
          {
            title: "Llega por el canal",
            body: "WhatsApp, Instagram, Messenger y chat web entran en la bandeja única con webhook firmado y contacto unificado.",
          },
          {
            title: "Se enruta por departamento y capacidad",
            body: "Round-robin o menor carga distribuye entre agentes, respetando la capacidad individual y el SLA de primera respuesta.",
          },
          {
            title: "Se convierte en negocio en el embudo con SLA medido",
            body: "La conversación se convierte en negocio con valor y probabilidad, y los informes muestran SLA cumplido y tasa de conversión.",
          },
        ],
      },
      bento: {
        kicker: "FUNCIONES",
        title: "Todo lo que la operación necesita en un solo lugar",
        subtitle: "Funciones que ya funcionan en el producto, de la bandeja al informe.",
        items: [
          {
            title: "Bandeja única",
            body: "WhatsApp, Instagram, Messenger y chat web en una sola cola, con historial completo por contacto.",
          },
          {
            title: "Enrutamiento por departamento",
            body: "Cada conversación llega al equipo correcto, con transferencias y motivos registrados.",
          },
          {
            title: "Distribución por capacidad",
            body: "Round-robin o menor carga, con límite de conversaciones simultáneas por agente.",
          },
          {
            title: "SLA de primera respuesta",
            body: "Plazos configurados por departamento con seguimiento de cumplimiento.",
          },
          {
            title: "Embudo vinculado a la conversación",
            body: "Negocios con valor, probabilidad y el hilo que originó cada etapa.",
          },
          {
            title: "Tareas vinculadas",
            body: "Seguimiento con plazo, responsable y regreso directo a la conversación de origen.",
          },
          {
            title: "Informes CSV y JSON",
            body: "SLA por canal, conversión por departamento y exportación en un clic.",
          },
          {
            title: "Webhooks firmados",
            body: "Verificación Meta, callbacks con secreto whsec_ y reenvío controlado.",
          },
        ],
      },
      finalCta: {
        kicker: "EMPIECE AHORA",
        title: "Abra el espacio de la empresa y vea el enrutamiento funcionar",
        body: "Primer canal conectado, primer departamento armado y la primera conversación llegando con el reloj de SLA en marcha.",
        cta: "Crear espacio de empresa",
      },
      sample: {
        assigned: "Asignado",
        won: "Ganado",
        webchat: "Chat web",
        departments: { commercial: "Comercial", sales: "Ventas", support: "Soporte" },
        strategies: { roundRobin: "Round-robin", leastLoad: "Menor carga" },
        previews: [
          "Cotización para 3 colas comerciales",
          "Duda sobre 2 equipos de ventas",
          "Exportación mensual CSV y JSON",
          "Ajuste del horario de SLA",
        ],
        stages: { qualification: "Calificación", proposal: "Propuesta", closing: "Cierre" },
        deals: { atlas: "Atlas — 3 colas", expansion: "Expansión — 2 equipos" },
      },
    },
    auth: {
      loginTitle: "Acceder a la operación",
      loginSubtitle: "Ingrese correo y contraseña registrados en la empresa.",
      registerTitle: "Crear empresa en Ostiva",
      registerSubtitle: "La cuenta inicial nace como administradora con embudo listo.",
      companyName: "Nombre de la empresa",
      fullName: "Nombre completo",
      email: "Correo corporativo",
      password: "Contraseña (mínimo 6 caracteres)",
      signIn: "Entrar",
      signUp: "Crear empresa",
      switchToRegister: "¿Sin cuenta registrada? Crear empresa",
      switchToLogin: "Ya existe una cuenta activa? Entrar",
      backToHome: "Volver al inicio",
      errorInvalid: "Credenciales inválidas o usuario inactivo.",
      errorGeneric: "No fue posible completar la operación.",
    },
    common: {
      searchGlobal: "Buscar conversaciones, contactos o negocios...",
      save: "Guardar",
      cancel: "Cancelar",
      create: "Crear",
      edit: "Editar",
      delete: "Eliminar",
      confirm: "Confirmar",
      close: "Cerrar",
      back: "Volver",
      loading: "Cargando datos...",
      empty: "No se encontraron registros.",
      noResults: "Sin resultados para el filtro aplicado.",
      all: "Todos",
      active: "Activo",
      inactive: "Inactivo",
      status: "Estado",
      actions: "Acciones",
      open: "Abierta",
      pending: "Pendiente",
      resolved: "Resuelta",
      won: "Ganado",
      lost: "Perdido",
      done: "Completada",
      canceled: "Cancelada",
      copy: "Copiar",
      copied: "Copiado",
      uploadPhoto: "Subir foto",
      clearFilters: "Limpiar filtros",
    },
    inbox: {
      title: "Bandeja unificada",
      searchPlaceholder: "Filtrar por contacto, etiqueta o mensaje...",
      channelFilter: "Canal",
      departmentFilter: "Departamento",
      statusFilter: "Estado",
      agentFilter: "Agente",
      emptyTitle: "Sin conversaciones en cola",
      emptyBody: "Conecte un canal o envíe un mensaje por chat web para iniciar el enrutamiento.",
      emptyCta: "Configurar canales",
      selectConversation: "Seleccione una conversación de la lista para ver el historial.",
      replyPlaceholder: "Escriba la respuesta para el cliente...",
      notePlaceholder: "Escriba una nota interna (use @nombre para mencionar)...",
      sendReply: "Enviar respuesta",
      saveNote: "Guardar nota",
      modeReply: "Respuesta",
      modeNote: "Nota interna",
      transfer: "Transferir",
      claim: "Tomar",
      returnQueue: "Devolver a cola",
      resolve: "Resolver",
      reopen: "Reabrir",
      contextToggle: "Contexto",
      cannedResponses: "Respuestas rápidas",
      aiSuggest: "Sugerir con IA",
      aiNotConfigured: "Proveedor de IA no configurado en las variables de entorno.",
      deliveryFailed: "Fallo en envío externo",
      deliverySent: "Enviada",
      identities: "Identidades por canal",
      linkedDeals: "Negocios en el embudo",
      linkedTasks: "Tareas vinculadas",
      newDeal: "Crear negocio",
      newTask: "Programar tarea",
      transferTitle: "Transferir conversación",
      transferReason: "Motivo (opcional)",
      department: "Departamento",
      assignee: "Agente",
      unassigned: "Sin agente",
      slaOnTrack: "SLA en plazo",
    },
    onboarding: {
      title: "Primeros pasos de la operación",
      stepChannel: "Conectar al menos un canal",
      stepTeam: "Armar departamento con agentes",
      stepConversation: "Recibir la primera conversación",
      goToChannels: "Ir a Canales",
      goToTeam: "Ir a Equipo",
      openWebchat: "Abrir chat web",
    },
    pipeline: {
      title: "Embudo comercial",
      newDeal: "Nuevo negocio",
      newStage: "Nueva etapa",
      stageName: "Nombre de la etapa",
      dealTitle: "Título del negocio",
      value: "Valor",
      probability: "Probabilidad (%)",
      contact: "Contacto",
      openConversation: "Abrir conversación",
      moveTo: "Mover etapa",
      markWon: "Marcar ganado",
      markLost: "Marcar perdido",
      lossReason: "Motivo de pérdida",
      emptyDeals: "Sin negocios en esta etapa.",
      integrationThread: "Hilo de integración",
      integrationPublished: "Publicado",
      integrationFailed: "Falló",
      integrationPaused: "Pausado",
      integrationQueued: "En cola",
      integrationNone: "Sin integración",
      integrationToastPublished: "Negocio ganado. Evento lead.ganho publicado en Nuncia.",
      integrationToastFailed:
        "Negocio ganado, pero la publicación en Nuncia falló. Abra Integraciones o el hilo del negocio para reenviar.",
      integrationToastPaused:
        "Negocio ganado. Publicación registrada como pausada; se enviará al reanudar la integración.",
      integrationEmptyThread: "Sin publicaciones ni retornos registrados para este negocio.",
      summaryOpenDeals: "Negocios abiertos",
      summaryOpenValue: "Valor en abierto",
      summaryWonValue: "Valor ganado",
    },
    contacts: {
      title: "Contactos unificados",
      newContact: "Nuevo contacto",
      mergeContacts: "Unificar contactos",
      mergeSource: "Contacto origen (se incorpora)",
      mergeTarget: "Contacto destino (permanece)",
      phone: "Teléfono",
      email: "Correo",
      tags: "Etiquetas (separadas por coma)",
      notes: "Notas",
      identities: "Canales vinculados",
      emptyContacts: "Sin contactos registrados.",
    },
    tasks: {
      title: "Tareas y seguimiento",
      newTask: "Nueva tarea",
      bucketAll: "Todas",
      bucketToday: "Hoy",
      bucketOverdue: "Atrasadas",
      bucketUpcoming: "Próximas",
      dueDate: "Plazo",
      assignee: "Responsable",
      complete: "Completar",
      reschedule: "Reprogramar",
      cancelTask: "Cancelar",
      emptyTasks: "Sin tareas en esta vista.",
    },
    reports: {
      title: "Informes de operación",
      exportCsv: "Exportar CSV",
      exportBackup: "Respaldo JSON",
      conversionRate: "Tasa de conversión",
      wonValue: "Valor ganado",
      avgFirstResponse: "Media 1a respuesta",
      slaCompliance: "Cumplimiento SLA",
      byChannel: "Por canal",
      byDepartment: "Por departamento",
      byAgent: "Por agente",
      conversations: "Conversaciones",
      slaMet: "SLA cumplido",
      slaBreached: "SLA vencido",
      minutes: "min",
      resolvedCount: "Resueltas",
      noPermission: "Informes disponibles para perfiles supervisor y administrador.",
    },
    team: {
      title: "Equipo y departamentos",
      usersTab: "Usuarios",
      departmentsTab: "Departamentos",
      cannedTab: "Respuestas rápidas",
      newUser: "Agregar usuario",
      newDepartment: "Nuevo departamento",
      newCanned: "Nueva respuesta rapida",
      roleAdmin: "Administrador",
      roleSupervisor: "Supervisor",
      roleAgent: "Agente",
      strategyRoundRobin: "Turno rotativo",
      strategyLeastLoad: "Menor carga",
      maxCapacity: "Capacidad por agente",
      slaMinutes: "SLA 1a respuesta (min)",
      businessHours: "Horario operativo",
      members: "Miembros",
      shortcut: "Atajo (ej: propuesta)",
      responseBody: "Texto de la respuesta",
    },
    channels: {
      title: "Canales y webhooks",
      newChannel: "Conectar canal",
      type: "Tipo de canal",
      externalId: "ID externo (Phone Number ID / Page ID / slug)",
      defaultDepartment: "Departamento predeterminado",
      verifyToken: "Token de verificación (opcional)",
      webhookEndpoint: "Endpoint Webhook Meta",
      webchatLink: "Enlace público de chat web",
      embedSnippet: "Código de inserción",
      metaWarning:
        "META_ACCESS_TOKEN no configurado: los envíos en WhatsApp/Instagram/Messenger registrarán fallo explícito.",
      emptyChannels: "Sin canales conectados.",
    },
    settings: {
      title: "Ajustes de la empresa",
      companyTab: "Empresa",
      planTab: "Plan y límites",
      aiTab: "Asistente de IA",
      companyName: "Nombre de la empresa",
      companySlug: "Identificador público (slug)",
      planLimitsTitle: "Límites operativos del plan",
      planNoPriceNote: "Cuotas configurables por operación, sin precios fijos integrados.",
      usersUsage: "Usuarios activos",
      channelsUsage: "Canales activos",
      conversationsUsage: "Conversaciones del mes",
      aiStatusConfigured: "Proveedor de IA configurado por entorno.",
      aiStatusMissing: "IA desactivada: defina AI_API_URL, AI_API_KEY y AI_MODEL para habilitar.",
      aiEnabledLabel: "Activar respuesta asistida por IA en conversaciones",
      aiKeywordsLabel: "Palabras clave de traspaso humano (separadas por coma)",
    },
    integrations: {
      title: "Integraciones del ecosistema",
      subtitle:
        "Publicación de negocios ganados (lead.ganho) en Nuncia y recepción de retornos firmados.",
      connectCta: "Conectar Nuncia",
      editCta: "Editar",
      noPermission: "Integraciones disponibles solo para supervisores y administradores.",
      supervisorReadOnly:
        "Modo lectura: solo administradores pueden cambiar credenciales, pausar o reenviar.",
      encryptionWarning:
        "INTEGRATIONS_ENCRYPTION_KEY no configurada en el servidor: no es posible guardar credenciales hasta definir una clave AES-256-GCM válida.",
      publicBaseUrlNote:
        "PUBLIC_BASE_URL no definida: la dirección de callback usa el origen de la solicitud. Producción exige URL pública HTTPS.",
      envSandbox: "Sandbox",
      envProduction: "Producción",
      statusNotConfigured: "No configurada",
      statusActive: "Activa",
      statusPaused: "Pausada",
      baseUrlLabel: "URL base de Nuncia",
      baseUrlPlaceholderSandbox: "http://127.0.0.1:4100",
      baseUrlPlaceholderProd: "https://nuncia.empresa.example",
      environmentLabel: "Entorno",
      apiKeyLabel: "API key (alcance events:publish)",
      apiKeyWriteOnlyHint:
        "Campo de solo escritura. Deje vacío al editar para mantener la clave actual.",
      apiKeyConfiguredMask: "Configurada",
      scopeLabel: "Alcance",
      callbackUrlLabel: "URL de retorno (callback)",
      callbackSecretLabel: "Secreto de firma del callback (opcional)",
      callbackSecretHint:
        "Deje vacío al crear para generar whsec_ automáticamente. Al editar, deje vacío para mantener el actual.",
      callbackSecretModalTitle: "Secreto de callback generado",
      callbackSecretModalWarning:
        "Guarde este secreto ahora. No volverá a mostrarse en ninguna pantalla, registro o exportación.",
      testConnection: "Probar descubrimiento",
      testDisclaimer:
        "La prueba consulta /.well-known/ecossistema.json para validar alcance; la validez de la API key solo se confirma al publicar.",
      lastTestOk: "Descubrimiento alcanzado",
      lastTestFailed: "Fallo en la prueba",
      lastTestNever: "Sin prueba registrada",
      pause: "Pausar",
      pauseConfirm: "Confirmar pausa",
      resume: "Reanudar",
      resumeConfirm: "Confirmar reanudación",
      logTitle: "Publicaciones y retornos",
      publicationsTab: "Publicaciones",
      callbacksTab: "Retornos (callbacks)",
      emptyIntegrationsTitle: "Sin integración Nuncia conectada",
      emptyIntegrationsBody:
        "Conecte un entorno sandbox o producción para publicar eventos lead.ganho al cerrar negocios ganados.",
      emptyPublications:
        "Sin publicaciones registradas. Marque un negocio como ganado en el Embudo para emitir lead.ganho.",
      emptyCallbacks:
        "Sin retornos firmados recibidos. Configure la URL de callback y el secreto whsec_ en el destino.",
      colEvent: "Evento",
      colDeal: "Negocio",
      colEnvironment: "Entorno",
      colStatus: "Estado",
      colAttempts: "Intentos",
      colDetail: "Detalle",
      colTime: "Horario",
      statusPublished: "Publicado",
      statusFailed: "Falló",
      statusPausedPub: "Pausado",
      statusQueued: "En cola",
      resend: "Reenviar",
      orphanDeal: "Sin vínculo",
      toastSaved:
        "Integración guardada. Pruebe el descubrimiento o cierre un negocio ganado para validar el envío.",
      toastTestOk: "Descubrimiento de Nuncia alcanzado con éxito.",
      toastTestFailed:
        "Fallo en el descubrimiento de Nuncia. Verifique la URL base y la conectividad.",
      toastPaused:
        "Integración pausada. Los nuevos negocios ganados quedarán en pausa hasta reanudar.",
      toastResumed: "Integración reanudada.",
      toastResentOk: "Evento republicado con el mismo idempotency_key.",
      toastResentFailed: "El reenvío falló. Revise el motivo en el registro e intente nuevamente.",
      toastAlreadyPublished: "El evento ya había sido publicado; no se realizó un envío duplicado.",
      moduleKeysTitle: "Claves de módulo (API de la carcasa)",
      moduleKeysSubtitle:
        "Credenciales de solo lectura (module:read) para que la carcasa externa consulte negocios ganados, leads y estado de integraciones. Guardadas solo con hash SHA-256.",
      moduleKeysCreateCta: "Nueva clave de módulo",
      moduleKeysEmpty:
        "Sin claves de módulo creadas. Genere una clave para permitir lectura desde la carcasa externa vía Authorization: Bearer.",
      moduleKeyNameLabel: "Nombre de la clave",
      moduleKeyNamePlaceholder: "Ej.: Carcasa unificada — producción",
      moduleKeyColName: "Nombre",
      moduleKeyColKey: "Clave",
      moduleKeyColScope: "Alcance",
      moduleKeyColLastUsed: "Último uso",
      moduleKeyStatusActive: "Activa",
      moduleKeyStatusRevoked: "Revocada",
      moduleKeyNeverUsed: "Nunca usada",
      moduleKeyRevoke: "Revocar",
      moduleKeyRevokeConfirm: "Confirmar revocación",
      moduleKeyModalTitle: "Crear clave de módulo",
      moduleKeyOnceModalTitle: "Clave de módulo generada",
      moduleKeyOnceModalWarning:
        "Copie y guarde esta clave ahora. El valor completo se muestra una sola vez y se almacena únicamente como hash SHA-256.",
      moduleKeyToastCreated: "Clave de módulo creada. Copie el valor antes de cerrar el modal.",
      moduleKeyToastRevoked: "Clave de módulo revocada. Las solicitudes con ella recibirán 401.",
    },
    webchat: {
      title: "Atención en línea",
      subtitle: "Envíe un mensaje para iniciar la conversación con el equipo.",
      nameLabel: "Nombre",
      emailLabel: "Correo (opcional)",
      messagePlaceholder: "Escriba un mensaje...",
      send: "Enviar",
      startChat: "Iniciar chat",
      unavailable: "Chat web no disponible para esta empresa.",
    },
  },
};

export function formatCurrency(cents: number, locale: Locale): string {
  const currency = locale === "en" ? "USD" : locale === "es" ? "EUR" : "BRL";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatDateTime(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDateOnly(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatPercent(value: number, locale: Locale, fractionDigits = 0): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value / 100);
}

export function formatMinutes(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "minute",
    unitDisplay: "short",
    maximumFractionDigits: 1,
  }).format(value);
}

/** Valores de exemplo da landing: empresa fictícia brasileira, sempre em BRL, formatado pelo idioma. */
export function formatSampleBrl(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(value);
}
