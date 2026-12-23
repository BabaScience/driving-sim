/** Kerb spaces where a drive can start: x, z, heading, in metres from the first street of the game */
const home = (() => { const a = [41.56, -86.48], b = [11.75, -56.87], L = Math.hypot(a[0] - b[0], a[1] - b[1]), d = [(a[0] - b[0]) / L, (a[1] - b[1]) / L], o = 9.6 / 2 - 1.05; return [b[0] + d[0] * 17 - d[1] * o, b[1] + d[1] * 17 + d[0] * o, Math.atan2(d[0], -d[1])] as [number, number, number] })()
export interface Place { id: string; name: string; about: string; at: [number, number, number] }
export const PLACES: Place[] = [{ id: 'rebibbia', name: 'Rebibbia', about: 'Via Rivisondoli: strade tranquille, ideali per cominciare.', at: home },
  { id: 'colosseo', name: 'Colosseo', about: 'Sampietrini, sensi unici e il traffico del centro.', at: [-6399.3,3683.37,1.9671] },
  { id: 'prati', name: 'Prati', about: 'Strade dritte e tanti incroci, vicino a San Pietro.', at: [-9052.11,1702.8,2.8678] },
  { id: 'trastevere', name: 'Trastevere', about: 'Lungo il Tevere, tra i ponti e le vie strette.', at: [-8379.86,4296.49,2.0032] },
  { id: 'parioli', name: 'Parioli', about: 'Viali alberati, salite e curve.', at: [-7107.86,-526.4,-1.9913] },
  { id: 'sanlorenzo', name: 'San Lorenzo', about: 'Il quartiere dell’università, vicino a Termini.', at: [-4756.54,2784.81,2.5248] },
  { id: 'garbatella', name: 'Garbatella', about: 'Tra Ostiense e i vecchi lotti, strade corte e curve.', at: [-7121.6,6727.12,-3.1355] },
  { id: 'eur', name: 'EUR', about: 'Strade larghe e spazio: ideale per prendere velocità.', at: [-8331.96,9974.66,-2.7715] },
  { id: 'montesacro', name: 'Monte Sacro', about: 'Salite, discese e piazze a nord dell’Aniene.', at: [-3324.48,-1845.85,3.0981] },
  { id: 'centocelle', name: 'Centocelle', about: 'Isolati fitti e tante precedenze a destra.', at: [-939.12,5183.37,-1.3695] },
  { id: 'cinecitta', name: 'Cinecittà', about: 'Palazzi alti e grandi viali, vicino alla Tuscolana.', at: [-115.03,7373.42,1.2922] },
  { id: 'monteverde', name: 'Monteverde', about: 'Strade in collina, accanto a Villa Pamphili.', at: [-9621.71,5103.75,0.5414] }]
export const STARTS = PLACES.map(p => p.at)
