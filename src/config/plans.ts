/**
 * Configuração centralizada e editável dos planos comerciais do SilverMaker (`src/config/plans.ts`).
 * Edite nomes, preços (`priceBrl`), badges, notas, benefícios e perguntas frequentes apenas aqui.
 */

export type CommercialPlanId = 'monthly' | 'courses' | 'courses_plus';

export interface CommercialPlanConfig {
  id: CommercialPlanId;
  name: string;
  priceBrl: number;
  periodLabel: string | null;
  badge: string | null;
  featured: boolean;
  subtitle: string;
  note: string | null;
  ctaLabel: string;
  benefits: readonly string[];
}

export interface FreePlanSummaryConfig {
  name: string;
  priceBrl: number;
  label: string;
  description: string;
  highlights: readonly string[];
}

export interface PlanFaqItem {
  id: string;
  question: string;
  answer: string;
}

/** Textos institucionais da rota `/planos` (banner exclusivo do Dono e cabeçalho). */
export const PLANS_PAGE_COPY = {
  ownerBanner:
    'Modo Prévia (Conta Dono) — Apenas você consegue ver esta página por enquanto. Para editar textos e valores, altere src/config/plans.ts.',
  eyebrow: 'Planos SilverMaker • Servidor Americas',
  title: 'Escolha o plano ideal para dominar o mercado',
  subtitle:
    'Compare os níveis de acesso à ferramenta de arbitragem, ao filtro Anti-Outlier, à janela flutuante e ao futuro módulo de aulas.',
  faqTitle: 'Dúvidas rápidas',
  previewNotice: 'Modo Prévia — Nenhuma cobrança real será processada',
} as const;

/** Os 3 planos pagos exibidos no grid desktop (R$ 60, R$ 100 e R$ 200). */
export const COMMERCIAL_PLANS: readonly CommercialPlanConfig[] = [
  {
    id: 'monthly',
    name: 'Plano Mensal',
    priceBrl: 60,
    periodLabel: '/mês',
    badge: null,
    featured: false,
    subtitle: 'Acesso completo à plataforma SilverMaker.',
    note: null,
    ctaLabel: 'Assinar Plano',
    benefits: [
      'Todas as ofertas sem limite de margem',
      'Paginação completa em todas as rotas',
      'Filtros avançados (Anti-Outlier, Margem Máx, Qualidade e Encantamento)',
      'Gerenciamento de itens ativos do catálogo',
      'Janela flutuante (Overlay) completa com configuração ao vivo',
    ],
  },
  {
    id: 'courses',
    name: 'Acesso às Aulas',
    priceBrl: 100,
    periodLabel: null,
    badge: 'Mais Popular',
    featured: true,
    subtitle: 'Plataforma completa + acesso ao módulo de aulas.',
    note: 'Área de aulas em preparação',
    ctaLabel: 'Assinar Plano',
    benefits: [
      'Tudo incluído no Plano Mensal',
      'Acesso às aulas gravadas sobre Market Flip',
      'Estratégias práticas de mercado no Albion Online (Americas)',
      'Boas práticas para leitura de liquidez e risco',
    ],
  },
  {
    id: 'courses_plus',
    name: 'Aulas Plus',
    priceBrl: 200,
    periodLabel: null,
    badge: 'Completo',
    featured: false,
    subtitle: 'Experiência completa para máxima performance no mercado.',
    note: 'Área de aulas em preparação',
    ctaLabel: 'Assinar Plano',
    benefits: [
      'Tudo incluído no plano Acesso às Aulas',
      'Conteúdos avançados de arbitragem e gestão de banca',
      'Atualizações prioritárias de recursos e análises',
      'Suporte e acompanhamento exclusivo',
    ],
  },
] as const;

/** Resumo comparativo do plano gratuito exibido abaixo dos 3 cards pagos. */
export const FREE_PLAN_SUMMARY: FreePlanSummaryConfig = {
  name: 'Plano Gratuito',
  priceBrl: 0,
  label: 'Para conhecer a plataforma',
  description: 'Acesso básico limitado para testar rotas entre as 7 Cidades Reais e o Black Market.',
  highlights: [
    'Até 5 ofertas por rota (margem entre 30% e 50%)',
    'Filtros básicos de Origem, Destino e Busca',
    'Overlay limitado sem painel de configuração',
  ],
};

/** Perguntas frequentes rápidas exibidas no rodapé da página `/planos`. */
export const PLANS_FAQ_ITEMS: readonly PlanFaqItem[] = [
  { id: 'activation', question: 'Quando o acesso será liberado após o pagamento?', answer: 'Assim que o gateway real for ativado, pagamentos via Pix liberarão o plano automaticamente em instantes.' },
  { id: 'server', question: 'Os planos cobrem qual servidor do Albion Online?', answer: 'Todos os recursos e preços desta versão operam exclusivamente no servidor Americas (West API).' },
  { id: 'courses', question: 'A área de aulas já está disponível?', answer: 'O módulo de aulas está em preparação. Esta página exibe a prévia comercial exclusiva para a conta Dono.' },
] as const;

/** Formata valor em Reais (`R$ 60`, ou com 2 casas caso o dono edite para centavos). */
export function formatPlanPriceBrl(priceBrl: number): string {
  const hasCents = !Number.isInteger(priceBrl);
  return priceBrl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: hasCents ? 2 : 0, maximumFractionDigits: 2 });
}
