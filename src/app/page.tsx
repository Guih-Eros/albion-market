import { Suspense } from 'react';
import { connection } from 'next/server';
import { formatMarginPercent, formatProfitSilver, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { fetchCatalogCountSummary } from '@/lib/supabase';
import { ALL_SELL_CITIES, REAL_CITIES } from '@/types/market';

function CatalogMetricsSkeleton() {
  return (
    <section aria-label="Carregando métricas do catálogo" className="grid grid-cols-3 gap-5">
      {[0, 1, 2].map((idx) => (
        <div key={idx} className="sm-surface-card animate-pulse p-6">
          <div className="h-3.5 w-36 rounded bg-[#1F2937]" />
          <div className="mt-4 h-9 w-28 rounded bg-[#1E293B]" />
          <div className="mt-4 h-3 w-48 rounded bg-[#1F2937]" />
        </div>
      ))}
    </section>
  );
}

async function CatalogMetricsPanel() {
  await connection();
  const summary = await fetchCatalogCountSummary();

  const activeRatio = summary.totalItems > 0 ? (summary.activeItems / summary.totalItems) * 100 : 0;
  const activeShareLabel = `${activeRatio.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  const statusColor = !summary.isConfigured ? '#F97316' : summary.errorMessage ? '#EF4444' : '#10B981';
  const statusText = !summary.isConfigured
    ? 'Credenciais pendentes (.env.local)'
    : summary.errorMessage
      ? 'Erro ao consultar Supabase'
      : 'Conectado ao Supabase';

  const cards = [
    {
      id: 'card-total-catalog',
      label: 'Total em items_catalog',
      badge: 'T1–T8',
      badgeClass: 'text-[#94A3B8]',
      value: formatSilver(summary.totalItems),
      valueClass: 'text-[#F8FAFC]',
      caption: 'Itens catalogados do dump oficial do Albion Online (.0 a .4).',
    },
    {
      id: 'card-active-catalog',
      label: 'Itens Ativos (is_active = true)',
      badge: activeShareLabel,
      badgeClass: 'text-[#F59E0B] tabular-nums',
      value: formatSilver(summary.activeItems),
      valueClass: 'text-[#10B981]',
      caption: 'Monitorados pelo coletor automático a cada 30 min na API Americas.',
    },
    {
      id: 'card-sync-status',
      label: 'Reserva Inativa & Conexão',
      badge: formatRelativeTime(summary.fetchedAtIso),
      badgeClass: 'text-[#F8FAFC]',
      dotColor: statusColor,
      value: formatSilver(summary.inactiveItems),
      valueClass: 'text-[#F8FAFC]',
      caption: statusText,
    },
  ];

  return (
    <div className="space-y-4">
      <section aria-label="Contagem do catálogo de itens" className="grid grid-cols-3 gap-5">
        {cards.map((card) => (
          <article key={card.id} id={card.id} className="sm-surface-card p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
                {card.label}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 font-mono text-[11px] ${card.badgeClass}`}
              >
                {card.dotColor && (
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: card.dotColor }} />
                )}
                {card.badge}
              </span>
            </div>
            <p className={`mt-3 text-3xl font-semibold tracking-tight tabular-nums ${card.valueClass}`}>
              {card.value}
            </p>
            <p className="mt-2 text-xs text-[#94A3B8]">{card.caption}</p>
          </article>
        ))}
      </section>

      {summary.errorMessage && (
        <div
          id="supabase-connection-notice"
          role="status"
          className="sm-surface-card flex items-center justify-between px-5 py-3 text-xs"
        >
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: statusColor }} />
            <span className="font-medium text-[#F8FAFC]">{summary.errorMessage}</span>
          </div>
          <span className="font-mono text-[#94A3B8]">Copie .env.local.example para .env.local</span>
        </div>
      )}
    </div>
  );
}

const FRESHNESS_TIERS = [
  { label: 'Cotação recente (fresh)', window: 'até 2 h', color: '#10B981', text: 'text-[#94A3B8]' },
  { label: 'Atenção de defasagem (warning)', window: '> 2 h', color: '#F97316', text: 'text-[#F97316]' },
  { label: 'Cotação antiga (stale)', window: '> 6 h', color: '#EF4444', text: 'text-[#EF4444]' },
] as const;

export default function HomePage() {
  const realCitySet = new Set<string>(REAL_CITIES);

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between border-b border-[#1F2937] pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
            Marco 3 • Infraestrutura Front-End &amp; Catálogo
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            Painel de Catálogo &amp; Malha de Mercado — Americas
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Leitura em tempo real do Supabase alimentado pelo coletor AODP West (v1.0 Desktop).
          </p>
        </div>
        <div className="text-right text-xs text-[#94A3B8] tabular-nums">
          <div>Compra habilitada: <strong className="text-[#F8FAFC]">{REAL_CITIES.length} cidades</strong></div>
          <div className="mt-0.5">Destinos de venda: <strong className="text-[#F59E0B]">{ALL_SELL_CITIES.length} locais</strong></div>
        </div>
      </header>

      <Suspense fallback={<CatalogMetricsSkeleton />}>
        <CatalogMetricsPanel />
      </Suspense>

      <section className="grid grid-cols-12 gap-5">
        <div className="sm-surface-card col-span-7 overflow-hidden">
          <div className="border-b border-[#1F2937] px-6 py-4">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">Topologia de Cidades (Servidor Americas)</h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">Black Market nunca aparece como origem de compra — apenas destino de venda.</p>
          </div>
          <div className="divide-y divide-[#1F2937]">
            {ALL_SELL_CITIES.map((city) => {
              const canBuy = realCitySet.has(city);
              return (
                <div key={city} className="sm-interactive-row flex items-center justify-between px-6 py-2.5 text-xs">
                  <span className="font-medium text-[#F8FAFC]">{city}</span>
                  <div className="flex items-center gap-2">
                    <span className={`rounded border border-[#1F2937] bg-[#0B0F19] px-2.5 py-0.5 text-[#94A3B8] ${canBuy ? '' : 'line-through opacity-60'}`}>
                      {canBuy ? 'Compra habilitada' : 'Compra bloqueada'}
                    </span>
                    <span className={`rounded border border-[#1F2937] bg-[#0B0F19] px-2.5 py-0.5 font-medium ${canBuy ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                      {canBuy ? 'Destino de venda' : 'Apenas venda (Black Market)'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="sm-surface-card col-span-5 p-6">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Padrão Numérico &amp; Frescor UTC</h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">Alinhamento <code className="font-mono text-[#F8FAFC]">tabular-nums</code> e alertas de idade.</p>
          <dl className="mt-5 space-y-3 text-xs">
            <div className="flex items-center justify-between rounded border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2.5">
              <dt className="text-[#94A3B8]">Prata • Lucro • Margem</dt>
              <dd className="font-mono font-medium text-[#F8FAFC] tabular-nums">
                {formatSilver(1250400)} • <span className="text-[#10B981]">{formatProfitSilver(306348)}</span> • <span className="text-[#10B981]">{formatMarginPercent(24.5)}</span>
              </dd>
            </div>
            {FRESHNESS_TIERS.map((tier) => (
              <div key={tier.label} className="flex items-center justify-between rounded border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2">
                <dt className="flex items-center gap-2 text-[#F8FAFC]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tier.color }} />
                  {tier.label}
                </dt>
                <dd className={`font-mono tabular-nums ${tier.text}`}>{tier.window}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}
