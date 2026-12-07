import { channelFor, channels24, channels5 } from './model'
import type { Plan, Settings, networkResults } from './model'

type Props = { plan: Plan; settings: Settings; onPlan: (plan: Plan) => void; onSettings: (settings: Settings) => void }
export function RadioControls({ plan, settings, onPlan, onSettings }: Props) {
  const channels = settings.frequency === 2.4 ? channels24 : channels5
  return <section className="link-breakdown" aria-labelledby="radio-heading">
    <h2 id="radio-heading">Interference & rate scenario</h2>
    <p className="budget-note">Compare channel assignments at a fixed 20 MHz bandwidth. Same-channel APs are assumed to transmit simultaneously. Actual Wi-Fi also uses contention and scheduling.</p>
    <div className="radio-controls">
      <label className="field">Noise floor (dBm)<input type="number" min={-110} max={-60} value={settings.noiseFloor ?? -95} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))onSettings({...settings,noiseFloor:Math.max(-110,Math.min(-60,n))})}}/></label>
      <label className="field">Assumed efficiency (%)<input type="number" min={10} max={100} value={Math.round((settings.efficiency ?? .5)*100)} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))onSettings({...settings,efficiency:Math.max(10,Math.min(100,n))/100})}}/></label>
      {plan.devices.filter(d=>d.kind==='ap').map(ap=><label className="field" key={ap.id}>{ap.name} channel<select value={channelFor(ap,settings.frequency)} onChange={e=>onPlan({...plan,devices:plan.devices.map(d=>d.id===ap.id?{...d,[settings.frequency===2.4?'channel24':'channel5']:Number(e.target.value)}:d)})}>{channels.map(c=><option key={c} value={c}>{c} ({settings.frequency} GHz)</option>)}</select></label>)}
    </div>
    <label className="radio-toggle"><input type="checkbox" checked={settings.interferenceEnabled!==false} onChange={e=>onSettings({...settings,interferenceEnabled:e.target.checked})}/> Include same-channel interference</label>
    <p className="budget-note">Scenario rate = 20 × log₂(1 + SINR in linear units) × efficiency ÷ clients on the AP. All clients are assumed active with equal airtime. This is an illustrative estimate, not measured throughput or Internet speed. The heatmap and signal target measure received power only.</p>
  </section>
}

export function RadioDetails({result, enabled}: { result: ReturnType<typeof networkResults>[number] | undefined; enabled: boolean }) {
  const p=result?.performance
  return <section className="link-breakdown" aria-labelledby="rate-heading">
    <h2 id="rate-heading">Client interference & rate calculation</h2>
    {!p?<p className="budget-note">Select a client with an access point to inspect its rate estimate.</p>:<>
      <p className="link-name"><strong>{result.client.name}</strong> · {result.link.ap.name} · channel {p.channel} · 20 MHz</p>
      <dl className="budget-grid">
        <div><dt>Noise floor over 20 MHz</dt><dd>{p.noiseFloor} dBm</dd></div>
        <div><dt>Combined interfering power</dt><dd>{!enabled?'Ignored (toggle off)':p.interferenceDbm===null?'None':p.interferenceDbm.toFixed(2)+' dBm'}</dd></div>
        <div><dt>Signal-to-noise ratio (SNR)</dt><dd>{p.snr.toFixed(2)} dB</dd></div>
        <div><dt>Signal-to-interference-plus-noise ratio (SINR)</dt><dd>{p.sinr.toFixed(2)} dB</dd></div>
        <div><dt>Ideal capacity bound for this link</dt><dd>{p.capacityMbps.toFixed(2)} Mbps</dd></div>
        <div><dt>Clients sharing this AP</dt><dd>{p.clientCount}</dd></div>
        <div><dt>Assumed efficiency</dt><dd>{Math.round(p.efficiency*100)}%</dd></div>
        <div><dt>Illustrative per-client rate</dt><dd>{p.throughputMbps.toFixed(2)} Mbps</dd></div>
      </dl>
      <p className="budget-note">Other same-channel APs{!enabled?' (ignored)':''}: {p.interferers.length?p.interferers.map(i=>`${i.ap.name}: ${i.dbm.toFixed(2)} dBm`).join('; '):'none'}. Interfering powers are added in mW, not dBm. SINR = signal power ÷ (interference power + noise power).</p>
      <p className="budget-note">The signal target does not disconnect clients in this model. Changing channels can improve this rate estimate without changing the received-power heatmap. Channel choices are an illustrative subset; adjacent-channel leakage and regional restrictions are not modeled.</p>
    </>}
  </section>
}
