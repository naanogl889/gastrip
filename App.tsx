import React, { useEffect, useMemo, useState } from 'react';
import { AiInsight, HelperType, TripData } from './types';
import { getFuelInsights, getSmartHelper } from './services/geminiService';

const initialData: TripData = { distance: 0, consumption: 0, price: 0 };
const money = (value: number) => value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const App: React.FC = () => {
  const [data, setData] = useState<TripData>(() => {
    try { return { ...initialData, ...JSON.parse(localStorage.getItem('gastrip_data_v4') || '{}') }; }
    catch { return initialData; }
  });
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const [helper, setHelper] = useState<HelperType | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [insightBusy, setInsightBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [people, setPeople] = useState(2);
  const [route, setRoute] = useState({ origin: '', destination: '', type: 'one-way' });
  const [vehicle, setVehicle] = useState({ carModel: '', routeType: 'mixto' });
  const [fuel, setFuel] = useState({ city: '', fuelType: 'gasolina' });

  useEffect(() => {
    localStorage.setItem('gastrip_data_v4', JSON.stringify(data));
    localStorage.setItem('theme', dark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', dark);
  }, [data, dark]);

  const result = useMemo(() => {
    const liters = data.distance * data.consumption / 100;
    const cost = liters * data.price;
    return { liters, cost, perKm: data.distance ? cost / data.distance : 0 };
  }, [data]);

  const runHelper = async () => {
    setBusy(true); setError('');
    try {
      let value: number | null = null;
      if (helper === 'distance') {
        value = await getSmartHelper('distance', route);
        if (value !== null && route.type === 'round-trip') value *= 2;
        if (value !== null) setData(current => ({ ...current, distance: Math.round(value! * 10) / 10 }));
      } else if (helper === 'consumption') {
        value = await getSmartHelper('consumption', vehicle);
        if (value !== null) setData(current => ({ ...current, consumption: value! }));
      } else if (helper === 'price') {
        value = await getSmartHelper('price', fuel);
        if (value !== null) setData(current => ({ ...current, price: value! }));
      }
      if (value === null) setError('No pudimos obtener el dato. Comprueba los campos e inténtalo otra vez.');
      else setHelper(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la consulta. Inténtalo de nuevo.');
    } finally { setBusy(false); }
  };

  const getInsights = async () => {
    setInsightBusy(true);
    try { setInsights(await getFuelInsights(data)); }
    finally { setInsightBusy(false); }
  };

  const share = async () => {
    const each = result.cost / people;
    const text = ['🚗 Resumen de viaje · GasTrip', '', 'Trayecto: ' + data.distance + ' km', 'Consumo: ' + data.consumption + ' L/100 km', 'Coste total: ' + money(result.cost) + ' €', 'Por persona (' + people + '): ' + money(each) + ' €'].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Viaje con GasTrip', text });
      else { await navigator.clipboard.writeText(text); alert('Resumen copiado. Ya puedes pegarlo donde quieras.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') alert('No se pudo compartir el resumen.'); }
    setShareOpen(false);
  };

  const reset = () => { setData(initialData); setInsights([]); };
  const fields = [
    { key: 'distance' as const, label: 'Distancia', unit: 'km', icon: '↗', action: '¿No sabes los km?', type: 'distance' as HelperType, hint: 'Calcula la ruta entre dos lugares.' },
    { key: 'consumption' as const, label: 'Consumo del vehículo', unit: 'L/100 km', icon: 'ϟ', action: '¿Cuánto consume?', type: 'consumption' as HelperType, hint: 'Estimación orientativa según el coche.' },
    { key: 'price' as const, label: 'Precio del combustible', unit: '€/L', icon: '€', action: 'Buscar precio', type: 'price' as HelperType, hint: 'Precio medio publicado en tu localidad.' },
  ];

  return <div className={dark ? 'dark' : ''}>
    <div className="min-h-screen bg-[#f7f8f5] text-slate-900 transition-colors dark:bg-[#101512] dark:text-slate-100">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <a href="#inicio" className="flex items-center gap-3 no-underline text-inherit"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500 text-white text-xl font-black">G</span><span className="text-lg font-extrabold tracking-tight">GasTrip</span></a>
          <div className="flex items-center gap-2"><button aria-label="Cambiar tema" onClick={() => setDark(!dark)} className="rounded-full px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">{dark ? '☀️' : '🌙'}</button><button onClick={reset} className="rounded-full px-3 py-2 text-sm font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Limpiar</button></div>
        </div>
      </header>
      <main id="inicio" className="mx-auto max-w-6xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <section className="mb-10 max-w-4xl sm:mb-14">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[.22em] text-emerald-700 dark:text-emerald-400">Tu viaje, claro desde el principio</p>
          <h1 className="max-w-3xl text-4xl font-black leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">Calcula rápidamente cuánto gastarás en gasolina</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg">Indica la distancia, el consumo y el precio del litro. GasTrip hace las cuentas al instante y te ayuda a completar los datos que te falten.</p>
        </section>
        <div className="grid gap-6 lg:grid-cols-[1.02fr_.98fr]">
          <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="mb-7"><p className="text-xs font-bold uppercase tracking-[.18em] text-slate-400">01 / Datos del trayecto</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight">¿Qué viaje vas a hacer?</h2></div>
            <div className="space-y-6">{fields.map(field => <div key={field.key}>
              <div className="mb-2 flex items-center justify-between gap-3"><label htmlFor={field.key} className="font-bold">{field.icon} {field.label}</label><button onClick={() => { setError(''); setHelper(field.type); }} className="text-right text-xs font-bold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900 dark:text-emerald-400">{field.action}</button></div>
              <div className="relative"><input id={field.key} type="number" min="0" step={field.key === 'distance' ? '1' : '0.01'} inputMode="decimal" value={data[field.key] || ''} onChange={e => setData(current => ({ ...current, [field.key]: Math.max(0, Number(e.target.value) || 0) }))} placeholder="0" className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 pr-28 text-xl font-bold outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-800"/><span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">{field.unit}</span></div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{field.hint}</p>
            </div>)}</div>
            <div className="mt-8 rounded-2xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100"><strong>Se calcula solo:</strong> coste total, litros necesarios y precio por kilómetro.</div>
            <button disabled={!result.cost} onClick={() => setShareOpen(true)} className="mt-5 w-full rounded-2xl bg-slate-900 px-5 py-4 font-extrabold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400">Compartir gastos del viaje</button>
          </section>
          <section className="space-y-5">
            <div className="overflow-hidden rounded-[2rem] bg-emerald-600 p-6 text-white shadow-xl shadow-emerald-900/10 sm:p-9"><p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-100">02 / Presupuesto estimado</p><h2 className="mt-6 text-sm font-bold text-emerald-50">Coste total del viaje</h2><p className="mt-1 flex items-start gap-2"><span className="text-6xl font-black tracking-tight sm:text-7xl">{money(result.cost)}</span><span className="mt-2 text-2xl font-bold">€</span></p><div className="mt-6 h-px bg-white/25"/><p className="mt-4 text-sm text-emerald-50">{data.distance ? money(result.cost / data.distance * 100) + ' € por cada 100 km' : 'Completa los datos para calcular el coste.'}</p></div>
            <div className="grid grid-cols-2 gap-4"><div className="rounded-[1.5rem] border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Combustible</p><p className="mt-2 text-3xl font-black">{result.liters.toFixed(1)} <span className="text-base font-bold text-slate-400">L</span></p></div><div className="rounded-[1.5rem] border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Coste por km</p><p className="mt-2 text-3xl font-black">{result.perKm.toFixed(2)} <span className="text-base font-bold text-slate-400">€</span></p></div></div>
            <div className="rounded-[1.5rem] border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Consejos para ahorrar</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Ideas prácticas según los datos de tu viaje.</p></div><button disabled={insightBusy || !result.cost} onClick={getInsights} className="rounded-full bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-800 disabled:opacity-40 dark:bg-emerald-950 dark:text-emerald-300">{insightBusy ? 'Preparando…' : 'Ver consejos ✨'}</button></div>
              {insights.length > 0 && <div className="mt-4 space-y-3">{insights.map((item, index) => <div key={index} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><p className="font-bold">{item.title}</p><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{item.tip}</p></div>)}</div>}
              <p className="mt-4 text-[11px] leading-5 text-slate-400">Los precios oficiales pueden variar entre estaciones. El consumo estimado es orientativo.</p>
            </div>
          </section>
        </div>
      </main>
      <footer className="border-t border-slate-200 px-5 py-6 text-center text-xs text-slate-500 dark:border-slate-800">GasTrip · Calcula el viaje antes de salir</footer>

      {helper && <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setHelper(null); }}>
        <div className="w-full max-w-lg rounded-[2rem] bg-white p-6 shadow-2xl dark:bg-slate-900 sm:p-8">
          <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-extrabold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">Ayuda GasTrip</p><h2 className="mt-2 text-2xl font-black">{helper === 'distance' ? 'Calcula la distancia' : helper === 'consumption' ? 'Estima el consumo' : 'Busca el precio del combustible'}</h2></div><button aria-label="Cerrar" onClick={() => setHelper(null)} className="rounded-full p-2 text-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">×</button></div>
          <div className="mt-6 space-y-4">
            {helper === 'distance' && <><label className="block text-sm font-bold">Origen<input autoFocus value={route.origin} onChange={e => setRoute({ ...route, origin: e.target.value })} placeholder="Ej.: Madrid, España" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"/></label><label className="block text-sm font-bold">Destino<input value={route.destination} onChange={e => setRoute({ ...route, destination: e.target.value })} placeholder="Ej.: Valencia, España" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"/></label><div className="grid grid-cols-2 gap-2">{[['one-way', 'Solo ida'], ['round-trip', 'Ida y vuelta']].map(([value, label]) => <button key={value} onClick={() => setRoute({ ...route, type: value })} className={'rounded-xl px-4 py-3 text-sm font-bold ' + (route.type === value ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}>{label}</button>)}</div><p className="text-xs text-slate-500">Distancia aproximada por carretera. Revisa la ruta antes de viajar.</p></>}
            {helper === 'consumption' && <><label className="block text-sm font-bold">Marca y modelo<input autoFocus value={vehicle.carModel} onChange={e => setVehicle({ ...vehicle, carModel: e.target.value })} placeholder="Ej.: Seat Ibiza diésel" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"/></label><label className="block text-sm font-bold">Tipo de recorrido<select value={vehicle.routeType} onChange={e => setVehicle({ ...vehicle, routeType: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none dark:border-slate-700 dark:bg-slate-800"><option value="urbano">Ciudad</option><option value="mixto">Mixto</option><option value="carretera">Carretera</option></select></label><p className="text-xs text-slate-500">La IA ofrece una estimación si está disponible; si no, usamos una aproximación por tipo de vehículo.</p></>}
            {helper === 'price' && <><label className="block text-sm font-bold">Localidad en España<input autoFocus value={fuel.city} onChange={e => setFuel({ ...fuel, city: e.target.value })} placeholder="Ej.: Sevilla" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"/></label><label className="block text-sm font-bold">Combustible<select value={fuel.fuelType} onChange={e => setFuel({ ...fuel, fuelType: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none dark:border-slate-700 dark:bg-slate-800"><option value="gasolina">Gasolina 95</option><option value="diésel">Diésel</option></select></label><p className="text-xs leading-5 text-slate-500">Precio medio de las estaciones que han comunicado el dato. Fuente: Geoportal de Gasolineras del Ministerio.</p></>}
            {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">{error}</p>}
            <button disabled={busy} onClick={runHelper} className="w-full rounded-xl bg-emerald-600 px-4 py-4 font-extrabold text-white transition hover:bg-emerald-500 disabled:opacity-50">{busy ? 'Buscando…' : helper === 'distance' ? 'Calcular ruta' : helper === 'consumption' ? 'Estimar consumo' : 'Buscar precio'}</button>
          </div>
        </div>
      </div>}

      {shareOpen && <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4"><div className="w-full max-w-sm rounded-[2rem] bg-white p-7 text-center shadow-2xl dark:bg-slate-900"><button aria-label="Cerrar" onClick={() => setShareOpen(false)} className="float-right text-xl text-slate-400">×</button><p className="text-xs font-extrabold uppercase tracking-widest text-emerald-700">Repartir el coste</p><h2 className="mt-2 text-2xl font-black">¿Cuántas personas?</h2><div className="my-5 flex items-center justify-center gap-5"><button onClick={() => setPeople(Math.max(1, people - 1))} className="h-11 w-11 rounded-full bg-slate-100 text-xl font-bold dark:bg-slate-800">−</button><span className="text-3xl font-black">{people}</span><button onClick={() => setPeople(people + 1)} className="h-11 w-11 rounded-full bg-slate-100 text-xl font-bold dark:bg-slate-800">+</button></div><p className="text-sm text-slate-500">Cada persona paga</p><p className="mb-5 text-4xl font-black text-emerald-700 dark:text-emerald-400">{money(result.cost / people)} €</p><button onClick={share} className="w-full rounded-xl bg-slate-900 px-4 py-4 font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">Compartir resumen</button></div></div>}
    </div>
  </div>;
};

export default App;
