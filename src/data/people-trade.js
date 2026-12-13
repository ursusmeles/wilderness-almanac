// Pick a trade first and a local speciality second. Lists of goods never
// increase the chance of rolling their profession.
const trades = [];
function goods(role, places, names, tag = '') {
  for (const [key, subject] of Object.entries(names))
    trades.push({ key, role, places: places.split(' '), subject, tag });
}
const everyday = 'village town city farmlands road encampment ferry';
const markets = 'village town city road ferry';
const wealthy = 'town city road stronghold';
goods('seller', everyday, {
  bread: 'A bread seller',
  cheese: 'A cheese seller',
  honey: 'A honey seller',
  apple: 'An apple seller',
  meat: 'A dried meat seller',
  pie: 'A pie seller',
  egg: 'An egg seller',
  mushroom: 'A mushroom seller',
  ale: 'An ale seller',
  cider: 'A cider seller',
  milk: 'A milk seller',
  mead: 'A mead seller',
});
goods('seller', 'town city ferry', { fish: 'A fish seller', reed: 'A reed mat seller' });
goods('seller', 'town city road abbey altar village', {
  candle: 'A candle seller',
  soap: 'A soap seller',
  pottery: 'A pottery seller',
  basket: 'A basket seller',
});
goods('seller', 'mine road ferry encampment town city', {
  rope: 'A rope seller',
  blanket: 'A blanket seller',
  lamp: 'A lamp seller',
  food: 'A food seller',
});
goods('seller', 'city town altar abbey', {
  flowers: 'A flower seller',
  incense: 'An incense seller',
});
goods('merchant', markets, {
  wool: 'A wool merchant',
  linen: 'A linen merchant',
  fur: 'A fur merchant',
  leather: 'A leather merchant',
  wine: 'A wine merchant',
  salt: 'A salt merchant',
});
goods('merchant', wealthy, {
  silk: 'A silk merchant',
  velvet: 'A velvet merchant',
  spice: 'A spice merchant',
  perfume: 'A perfume merchant',
  incense: 'An incense merchant',
  gold: 'A jewellery merchant',
  glass: 'A merchant of fine glass',
});
goods('merchant', 'mine watchtower encampment stronghold village road town city', {
  iron: 'An iron merchant',
  copper: 'A copper merchant',
  timber: 'A timber merchant',
  coal: 'A charcoal merchant',
  tar: 'A tar merchant',
});
goods('merchant', 'lighthouse watchtower ferry encampment mine town city stronghold', {
  oil: 'A lamp oil merchant',
});
goods(
  'merchant',
  'village town city road encampment ferry',
  {
    horse: 'A horse dealer',
    cattle: 'A cattle trader',
    sheep: 'A sheep trader',
    goat: 'A goat trader',
    mule: 'A mule trader',
    dog: 'A dealer in hunting dogs',
  },
  'livestock',
);
goods('specialist', wealthy, { falcon: 'A falcon trader' }, 'livestock');
goods('specialist', 'town city road ferry stronghold mine', {
  gems: 'A gem merchant',
  silver: 'A silver merchant',
});
goods('specialist', 'town city road ferry encampment stronghold', {
  book: 'A book dealer',
  map: 'A map seller',
  music: 'A dealer in musical instruments',
  clock: 'A clock merchant',
  art: 'A dealer in paintings',
  relic: 'A dealer in sacred relics',
});
goods('herbalist', 'village town city road abbey encampment stones altar portal', {
  herb: 'A seller of medicinal herbs',
  flowers: 'A dried flower seller',
  root: 'A root seller',
  mushroom: 'A mushroom gatherer',
  oil: 'A dealer in healing oils',
});
goods('curious', 'town city road portal altar stones encampment', {
  bone: 'A dealer in monster bones',
  coin: 'A dealer in ancient coins',
  egg: 'A seller of strange eggs',
  charm: 'A charm seller',
  dream: 'A merchant of bottled dreams',
  book: 'A dealer in forgotten books',
});
export default trades;
