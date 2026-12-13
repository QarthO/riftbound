export const draftSource = 'https://riftboundop.com/rceu-overnumbered-plated-legends-draft/'
export const draftTitle = 'European Regional Championship · Legend draft'

// Official prize picks in finishing order. Card IDs distinguish the two Master Yi Legends.
const picks: [string, string][] = [
  ['ogn-255', 'ASC Evansrhim'],
  ['ogs-021', 'Sonecon'],
  ['ven-139', 'DiamondHat'],
  ['ogn-247', 'BQO Caravaggio'],
  ['ogn-263', 'CTCG DZiden'],
  ['ogn-251', 'lets see lol'],
  ['ogn-267', 'HXN Gonkra'],
  ['sfd-195', 'On Curve Willy'],
  ['unl-197', 'darkchri99'],
  ['rad-151', 'FF Connor'],
  ['ogs-017', 'ASC nalkpas'],
  ['unl-199', 'WscieklyArbuz'],
  ['ogs-019', 'Shaßßat Shalom'],
  ['rad-153', 'VinzHS'],
  ['rad-149', 'Vendorty'],
  ['ogn-257', 'Bolun Zhang'],
  ['ven-143', 'Alex Shans'],
  ['ogn-265', 'MERC GYAT'],
  ['ven-149', 'CTCG Villionaire'],
  ['sfd-205', 'MICE TheManLand'],
  ['unl-187', 'Guukboii'],
  ['ogn-259', 'Rudi Prangija'],
  ['sfd-185', 'SpiriTx13'],
  ['sfd-199', 'NRW Rocklho'],
  ['unl-193', 'CTCG Relivia'],
  ['ogs-023', 'Pjax91'],
  ['ven-151', 'PoW kubakulp'],
  ['unl-185', 'Kxmzzy'],
  ['rad-139', 'Giovanni'],
  ['unl-189', 'SEBIQQQQQQQQQQQQ'],
  ['ogn-261', 'TTA'],
  ['sfd-197', 'DonCapucino'],
  ['ogn-269', 'TBB Mikulinek'],
  ['ven-155', 'ASH asiptofu'],
  ['rad-143', 'rotoreto'],
  ['ogn-249', 'Fatpoe'],
  ['rad-141', 'Genosect'],
  ['unl-201', 'CC Prymor'],
  ['unl-181', 'TSS Yuuto'],
  ['rad-145', 'jasoniltg'],
  ['ogn-253', 'StarWOrso'],
  ['unl-183', 'MICE Dr Mateo'],
  ['ven-153', 'Opettino'],
  ['unl-191', 'NLV Tomino'],
  ['ven-147', 'keyistyq'],
  ['ven-145', 'NRW Bezz'],
  ['sfd-183', 'Papelito'],
  ['sfd-193', 'GG Dhawally'],
  ['rad-155', 'loriwwa'],
  ['sfd-203', 'georgeg'],
  ['sfd-189', 'MICE xTacio'],
  ['unl-195', 'YBE cziker'],
  ['unl-203', 'Nrw Eric'],
  ['sfd-201', 'MISTIK'],
  ['sfd-181', 'Szychu'],
  ['sfd-187', 'Mco'],
  ['ven-141', 'HRX Jey'],
  ['rad-147', 'ECL Prime'],
]

export const draftPicks = picks.map(([code, player], i) => ({ code, player, rank: i + 1 }))
export const draftGroups = ['#ffcd71', '#ffa38d', '#d4acff', '#94bcff', '#72d9cf', '#b0bed3'].map(
  (color, index) => {
    const start = index * 10
    const items = draftPicks.slice(start, start + 10)
    return { color, items, range: start + 1 + '–' + (start + items.length) }
  },
)
