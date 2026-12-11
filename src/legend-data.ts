// Names, card numbers and artwork from Riot’s English Riftbound card gallery.
// https://playriftbound.com/en-us/card-gallery/
// A reprint uses the original legend’s portrait even when the collector number differs.
export type Legend = { code: string; champion: string; title: string }

const legends = new Map<string, Legend>()

function add(code: string, champion: string, title: string, alternate?: string) {
  const legend = { code, champion, title }
  legends.set(code, legend)
  if (alternate) legends.set(alternate, legend)
}

add('ogn-247', "Kai'Sa", 'Daughter of the Void', 'ogn-299')
add('ogn-249', 'Volibear', 'Relentless Storm', 'ogn-300')
add('ogn-251', 'Jinx', 'Loose Cannon', 'ogn-301')
add('ogn-253', 'Darius', 'Hand of Noxus', 'ogn-302')
add('ogn-255', 'Ahri', 'Nine-Tailed Fox', 'ogn-303')
add('ogn-257', 'Lee Sin', 'Blind Monk', 'ogn-304')
add('ogn-259', 'Yasuo', 'Unforgiven', 'ogn-305')
add('ogn-261', 'Leona', 'Radiant Dawn', 'ogn-306')
add('ogn-263', 'Teemo', 'Swift Scout', 'ogn-307')
add('ogn-265', 'Viktor', 'Herald of the Arcane', 'ogn-308')
add('ogn-267', 'Miss Fortune', 'Bounty Hunter', 'ogn-309')
add('ogn-269', 'Sett', 'The Boss', 'ogn-310')
add('ogs-017', 'Annie', 'Dark Child')
add('ogs-019', 'Master Yi', 'Wuju Bladesman')
add('ogs-021', 'Lux', 'Lady of Luminosity')
add('ogs-023', 'Garen', 'Might of Demacia')
add('rad-139', 'Ekko', 'Boy Who Shattered Time', 'rad-168')
add('rad-141', 'Ziggs', 'Hexplosives Expert', 'rad-169')
add('rad-143', 'Mordekaiser', 'Iron Revenant', 'rad-170')
add('rad-145', 'Orianna', 'Lady of Clockwork', 'rad-171')
add('rad-147', "K'Sante", 'Pride of Nazumah', 'rad-172')
add('rad-149', 'Riven', 'The Exile', 'rad-173')
add('rad-151', 'Seraphine', 'Starry-Eyed Songstress', 'rad-174')
add('rad-153', 'Evelynn', "Agony's Embrace", 'rad-175')
add('rad-155', 'Jarvan IV', 'Exemplar of Demacia', 'rad-176')
add('sfd-181', 'Rumble', 'Mechanized Menace', 'sfd-240')
add('sfd-183', 'Lucian', 'Purifier', 'sfd-241')
add('sfd-185', 'Draven', 'Glorious Executioner', 'sfd-242')
add('sfd-187', "Rek'Sai", 'Void Burrower', 'sfd-243')
add('sfd-189', 'Ornn', 'Fire Below the Mountain', 'sfd-244')
add('sfd-193', 'Jax', 'Grandmaster at Arms', 'sfd-245')
add('sfd-195', 'Irelia', 'Blade Dancer', 'sfd-246')
add('sfd-197', 'Azir', 'Emperor of the Sands', 'sfd-247')
add('sfd-199', 'Ezreal', 'Prodigal Explorer', 'sfd-248')
add('sfd-201', 'Renata Glasc', 'Chem-Baroness', 'sfd-249')
add('sfd-203', 'Sivir', 'Battle Mistress', 'sfd-250')
add('sfd-205', 'Fiora', 'Grand Duelist', 'sfd-251')
add('unl-181', 'Jhin', 'Virtuoso', 'unl-226')
add('unl-183', 'Rengar', 'Pridestalker', 'unl-227')
add('unl-185', 'Pyke', 'Bloodharbor Ripper', 'unl-228')
add('unl-187', 'Vi', 'Piltover Enforcer', 'unl-229')
add('unl-189', 'Lillia', 'Bashful Bloom', 'unl-230')
add('unl-191', 'Master Yi', 'Wuju Master', 'unl-231')
add('unl-193', 'Vex', 'Gloomist', 'unl-232')
add('unl-195', 'Ivern', 'Green Father', 'unl-233')
add('unl-197', 'Diana', 'Scorn of the Moon', 'unl-234')
add('unl-199', 'LeBlanc', 'Deceiver', 'unl-235')
add('unl-201', "Kha'Zix", 'Voidreaver', 'unl-236')
add('unl-203', 'Poppy', 'Keeper of the Hammer', 'unl-237')
add('ven-139', 'Akali', 'Rogue Assassin', 'ven-189')
add('ven-141', 'Renekton', 'Butcher of the Sands', 'ven-190')
add('ven-143', 'Zed', 'Master of Shadows', 'ven-191')
add('ven-145', 'Nasus', 'Curator of the Sands', 'ven-192')
add('ven-147', 'Shen', 'Eye of Twilight', 'ven-193')
add('ven-149', 'Jayce', 'Defender of Tomorrow', 'ven-194')
add('ven-151', 'Mel', "Soul's Reflection", 'ven-195')
add('ven-153', 'Ambessa', 'Matriarch of War', 'ven-196')
add('ven-155', 'Kennen', 'Heart of the Tempest', 'ven-197')

export function lookupLegend(code: string | null): Legend | undefined {
  // A tournament uses "rad-149", the gallery uses "rad-149-167",
  // and printed codes look like "RAD-149/167" or "OGN-299*/298".
  return code ? legends.get(code.trim().slice(0, 7).toLowerCase()) : undefined
}
