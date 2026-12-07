export type Point = { x: number; y: number }
export type Device = Point & { id: string; kind: 'ap' | 'client'; name: string; channel24?: number; channel5?: number }
export type Wall = { id: string; a: Point; b: Point; loss: number }
export type Plan = { width: number; height: number; devices: Device[]; walls: Wall[] }
export type Settings = { frequency: number; power: number; exponent: number; threshold: number; noiseFloor?: number; efficiency?: number; interferenceEnabled?: boolean }
export const defaults: Settings = { frequency: 2.4, power: 20, exponent: 2.6, threshold: -67 }
export function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const rx = b.x-a.x, ry = b.y-a.y, sx = d.x-c.x, sy = d.y-c.y
  const den = rx*sy-ry*sx
  if (Math.abs(den) < 1e-9) return false
  const t = ((c.x-a.x)*sy-(c.y-a.y)*sx)/den, u = ((c.x-a.x)*ry-(c.y-a.y)*rx)/den
  return t > 1e-7 && t < 1-1e-7 && u >= 0 && u <= 1
}
export function signalBreakdown(ap: Point, client: Point, walls: Wall[], settings: Settings) {
  const referenceLoss = 20*Math.log10(4*Math.PI*settings.frequency*1e9/299792458)
  const distance = Math.hypot(client.x-ap.x,client.y-ap.y)
  const modeledDistance = Math.max(1, distance)
  const distanceLoss = 10*settings.exponent*Math.log10(modeledDistance)
  const crossedWalls = walls.filter(w=>crosses(ap,client,w.a,w.b))
  const wallLoss = crossedWalls.reduce((sum,w)=>sum+w.loss,0)
  const dbm = settings.power-referenceLoss-distanceLoss-wallLoss
  return { distance, modeledDistance, referenceLoss, distanceLoss, crossedWalls, wallLoss, dbm, margin: dbm-settings.threshold }
}
export function signal(ap: Point, client: Point, walls: Wall[], settings: Settings): number {
  return signalBreakdown(ap,client,walls,settings).dbm
}
export function bestLink(point: Point, plan: Plan, settings: Settings) {
  return plan.devices.filter(d=>d.kind==='ap').map(ap=>({ ap, dbm: signal(ap,point,plan.walls,settings) })).sort((a,b)=>b.dbm-a.dbm)[0]
}
export const channels24 = [1, 6, 11]
export const channels5 = [36, 40, 44, 48]
export const bandwidthMHz = 20
export function channelFor(ap: Device, frequency: number) {
  return frequency === 2.4 ? (ap.channel24 ?? 1) : (ap.channel5 ?? 36)
}
export const dbmToMw = (dbm: number) => 10 ** (dbm / 10)
export function rateEstimate(signalDbm: number, interferenceMw: number, noiseFloor: number, efficiency: number, clientCount: number) {
  const noiseMw = dbmToMw(noiseFloor)
  const ratio = dbmToMw(signalDbm) / (noiseMw + interferenceMw)
  const sinr = 10 * Math.log10(ratio)
  const capacityMbps = bandwidthMHz * Math.log2(1 + ratio)
  return { sinr, snr: signalDbm - noiseFloor, capacityMbps, throughputMbps: capacityMbps * efficiency / Math.max(1, clientCount) }
}
export function networkResults(plan: Plan, settings: Settings) {
  const clients = plan.devices.filter(d => d.kind === 'client')
  const aps = plan.devices.filter(d => d.kind === 'ap')
  const links = clients.map(client => ({ client, link: bestLink(client, plan, settings) }))
  return links.map(({ client, link }) => {
    if (!link) return { client, link, performance: undefined }
    const channel = channelFor(link.ap, settings.frequency)
    const interferers = aps.filter(ap => ap.id !== link.ap.id && channelFor(ap, settings.frequency) === channel)
      .map(ap => ({ ap, dbm: signal(ap, client, plan.walls, settings) }))
    const interferenceMw = settings.interferenceEnabled === false ? 0 : interferers.reduce((sum, other) => sum + dbmToMw(other.dbm), 0)
    const clientCount = links.filter(other => other.link?.ap.id === link.ap.id).length
    const noiseFloor = settings.noiseFloor ?? -95
    const efficiency = settings.efficiency ?? 0.5
    const rates = rateEstimate(link.dbm, interferenceMw, noiseFloor, efficiency, clientCount)
    return { client, link, performance: { ...rates, channel, interferers, interferenceMw, interferenceDbm: interferenceMw > 0 ? 10 * Math.log10(interferenceMw) : null, clientCount, noiseFloor, efficiency } }
  })
}
export function validRadioOptions(plan: Plan, settings: Settings) {
  return (settings.noiseFloor === undefined || (Number.isFinite(settings.noiseFloor) && settings.noiseFloor >= -110 && settings.noiseFloor <= -60))
    && (settings.efficiency === undefined || (Number.isFinite(settings.efficiency) && settings.efficiency >= 0.1 && settings.efficiency <= 1))
    && (settings.interferenceEnabled === undefined || typeof settings.interferenceEnabled === 'boolean')
    && plan.devices.every(d => (d.channel24 === undefined || channels24.includes(d.channel24)) && (d.channel5 === undefined || channels5.includes(d.channel5)))
}
export function preset(name: string): Plan {
  const devices: Device[] = [{id:'ap1',kind:'ap',name:'AP 1',x:5,y:5},{id:'ap2',kind:'ap',name:'AP 2',x:24,y:14},
    ...[[3,3],[12,4],[25,4],[6,15],[16,15],[27,17]].map(([x,y],i)=>({id:'c'+i,kind:'client' as const,name:'Client '+(i+1),x,y}))]
  const walls: Wall[] = name==='office' ? [
    {id:'w1',a:{x:10,y:0},b:{x:10,y:8},loss:5},{id:'w2',a:{x:10,y:10},b:{x:10,y:20},loss:5},
    {id:'w3',a:{x:20,y:0},b:{x:20,y:8},loss:5},{id:'w4',a:{x:20,y:10},b:{x:20,y:20},loss:5},
    {id:'w5',a:{x:0,y:10},b:{x:8,y:10},loss:5},{id:'w6',a:{x:22,y:10},b:{x:30,y:10},loss:5}] : []
  return {width:30,height:20,devices:name==='blank'?[]:devices,walls}
}
